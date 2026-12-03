import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import YAML from "yaml";
import { BUILTIN_BLUEPRINTS, type FactoryBlueprint } from "./blueprints.ts";
import {
  type FactoryConfig,
  type FactoryRecord,
  type FactorySyncState,
  type SyncStatus,
  factoryConfigSchema,
} from "./schema.ts";

export const REPO_CONFIG_FILENAME = ".orca-factory.yaml";

export function computeConfigHash(config: FactoryConfig): string {
  return createHash("sha256").update(JSON.stringify(config)).digest("hex").slice(0, 16);
}

export function resolveSyncStatus(config: FactoryConfig, sync: FactorySyncState): SyncStatus {
  if (!sync.orcaAutomationId) return "not_deployed";
  if (!config.enabled) return "paused";
  const currentHash = computeConfigHash(config);
  if (sync.lastAppliedHash !== currentHash) return "drifted";
  return "in_sync";
}

interface StateFile {
  sync: Record<string, FactorySyncState>;
}

export class FactoryStore {
  readonly rootDir: string;
  readonly reposDir: string;
  readonly blueprintsDir: string;
  readonly statePath: string;

  constructor(rootDir: string = join(homedir(), ".orca-factory")) {
    this.rootDir = rootDir;
    this.reposDir = join(rootDir, "repos");
    this.blueprintsDir = join(rootDir, "blueprints");
    this.statePath = join(rootDir, "state.json");
  }

  async ensureDirs(): Promise<void> {
    await mkdir(this.reposDir, { recursive: true });
    await mkdir(this.blueprintsDir, { recursive: true });
  }

  private async readState(): Promise<StateFile> {
    if (!existsSync(this.statePath)) return { sync: {} };
    try {
      const text = await readFile(this.statePath, "utf8");
      const parsed = JSON.parse(text) as StateFile;
      return { sync: parsed.sync ?? {} };
    } catch {
      return { sync: {} };
    }
  }

  private async writeState(state: StateFile): Promise<void> {
    await this.ensureDirs();
    await writeFile(this.statePath, JSON.stringify(state, null, 2), "utf8");
  }

  private factoryFilePath(id: string): string {
    return join(this.reposDir, `${id}.yaml`);
  }

  async listFactories(): Promise<FactoryRecord[]> {
    await this.ensureDirs();
    const state = await this.readState();
    const entries = await readdir(this.reposDir);
    const records: FactoryRecord[] = [];

    for (const file of entries.sort()) {
      if (!file.endsWith(".yaml") && !file.endsWith(".yml")) continue;
      try {
        const text = await readFile(join(this.reposDir, file), "utf8");
        const parsed = factoryConfigSchema.parse(YAML.parse(text));
        const sync = state.sync[parsed.id] ?? {
          orcaAutomationId: null,
          lastAppliedHash: null,
          lastAppliedAt: null,
        };
        const hasRepoFile = Boolean(
          parsed.repo.localPath &&
            existsSync(join(parsed.repo.localPath, REPO_CONFIG_FILENAME)),
        );
        records.push({
          config: parsed,
          sync,
          status: resolveSyncStatus(parsed, sync),
          hasRepoFile,
        });
      } catch {
        // Skip malformed files gracefully instead of crashing the fleet list
      }
    }
    return records;
  }

  async getFactory(id: string): Promise<FactoryRecord | null> {
    const filePath = this.factoryFilePath(id);
    if (!existsSync(filePath)) return null;
    const text = await readFile(filePath, "utf8");
    const parsed = factoryConfigSchema.parse(YAML.parse(text));
    const state = await this.readState();
    const sync = state.sync[parsed.id] ?? {
      orcaAutomationId: null,
      lastAppliedHash: null,
      lastAppliedAt: null,
    };
    const hasRepoFile = Boolean(
      parsed.repo.localPath && existsSync(join(parsed.repo.localPath, REPO_CONFIG_FILENAME)),
    );
    return {
      config: parsed,
      sync,
      status: resolveSyncStatus(parsed, sync),
      hasRepoFile,
    };
  }

  async saveFactory(input: unknown): Promise<FactoryRecord> {
    await this.ensureDirs();
    const config = factoryConfigSchema.parse(input);
    const yamlText = YAML.stringify(config, { lineWidth: 100 });
    await writeFile(this.factoryFilePath(config.id), yamlText, "utf8");
    return (await this.getFactory(config.id))!;
  }

  async deleteFactory(id: string): Promise<void> {
    const filePath = this.factoryFilePath(id);
    if (existsSync(filePath)) {
      await rm(filePath);
    }
    const state = await this.readState();
    delete state.sync[id];
    await this.writeState(state);
  }

  async recordSync(
    id: string,
    config: FactoryConfig,
    orcaAutomationId: string | null,
  ): Promise<FactorySyncState> {
    const state = await this.readState();
    const next: FactorySyncState = {
      orcaAutomationId,
      lastAppliedHash: orcaAutomationId ? computeConfigHash(config) : null,
      lastAppliedAt: orcaAutomationId ? new Date().toISOString() : null,
    };
    state.sync[id] = next;
    await this.writeState(state);
    return next;
  }

  async exportToRepo(id: string, targetRepoPath?: string): Promise<{ path: string }> {
    const record = await this.getFactory(id);
    if (!record) throw new Error(`Factory '${id}' not found`);
    const dir = targetRepoPath || record.config.repo.localPath;
    if (!dir) throw new Error("Repository local path is not configured on this factory");
    const outPath = join(dir, REPO_CONFIG_FILENAME);
    const yamlText = YAML.stringify(record.config, { lineWidth: 100 });
    await writeFile(outPath, yamlText, "utf8");
    return { path: outPath };
  }

  async importFromRepo(repoPath: string): Promise<FactoryRecord> {
    const inPath = join(repoPath, REPO_CONFIG_FILENAME);
    if (!existsSync(inPath)) {
      throw new Error(`No ${REPO_CONFIG_FILENAME} found in ${repoPath}`);
    }
    const text = await readFile(inPath, "utf8");
    const raw = YAML.parse(text) as Record<string, unknown>;
    const config = factoryConfigSchema.parse({
      ...raw,
      repo: {
        ...(typeof raw.repo === "object" && raw.repo ? (raw.repo as Record<string, unknown>) : {}),
        localPath: repoPath,
      },
    });
    return this.saveFactory(config);
  }

  async listBlueprints(): Promise<FactoryBlueprint[]> {
    await this.ensureDirs();
    const custom: FactoryBlueprint[] = [];
    const entries = await readdir(this.blueprintsDir);
    for (const file of entries.sort()) {
      if (!file.endsWith(".yaml") && !file.endsWith(".yml")) continue;
      try {
        const text = await readFile(join(this.blueprintsDir, file), "utf8");
        const parsed = YAML.parse(text) as FactoryBlueprint;
        if (parsed?.id && parsed?.name && parsed?.config) {
          custom.push(parsed);
        }
      } catch {
        // Ignore malformed custom blueprints
      }
    }
    return [...BUILTIN_BLUEPRINTS, ...custom];
  }

  async saveCustomBlueprint(blueprint: FactoryBlueprint): Promise<FactoryBlueprint> {
    await this.ensureDirs();
    const outPath = join(this.blueprintsDir, `${blueprint.id}.yaml`);
    await writeFile(outPath, YAML.stringify(blueprint, { lineWidth: 100 }), "utf8");
    return blueprint;
  }
}
