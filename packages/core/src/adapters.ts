import { compileFactory } from "./compiler.ts";
import { type CliRunner, defaultCliRunner, resolveOrcaBinary, safeJsonParse } from "./runner.ts";
import type { FactoryConfig } from "./schema.ts";

export interface OrcaRepo {
  id: string;
  name: string;
  path: string;
  github?: string;
}

export interface OrcaAgent {
  id: string;
  name: string;
  installed: boolean;
  path?: string;
}

export interface OrcaAutomation {
  id: string;
  name: string;
  enabled: boolean;
  trigger?: string;
  provider?: string;
  repoId?: string;
  raw?: unknown;
}

export interface OrcaRun {
  id: string;
  automationId: string;
  status: string;
  startedAt?: string;
  finishedAt?: string;
  summary?: string;
  error?: string;
}

export interface JiraConnection {
  id: string;
  name: string;
  baseUrl?: string;
}

export interface GhLabel {
  name: string;
  color: string;
  description?: string;
}

function extractArray(parsed: unknown, keys: string[]): unknown[] {
  if (Array.isArray(parsed)) return parsed;
  if (parsed && typeof parsed === "object") {
    const obj = parsed as Record<string, unknown>;
    if (obj.result && Array.isArray(obj.result)) return obj.result;
    if (obj.result && typeof obj.result === "object") {
      const res = obj.result as Record<string, unknown>;
      for (const k of keys) {
        if (Array.isArray(res[k])) return res[k] as unknown[];
      }
    }
    for (const k of keys) {
      if (Array.isArray(obj[k])) return obj[k] as unknown[];
    }
  }
  return [];
}

export function parseGitHubRemote(remoteUrl: string): string | null {
  const trimmed = remoteUrl.trim();
  const sshMatch = trimmed.match(/github\.com[:/]([^/]+\/[^/.]+?)(?:\.git)?$/i);
  if (sshMatch) return sshMatch[1] ?? null;
  return null;
}

export class OrcaAdapter {
  private readonly bin: string;
  private readonly run: CliRunner;

  constructor(runner: CliRunner = defaultCliRunner, bin: string = resolveOrcaBinary()) {
    this.run = runner;
    this.bin = bin;
  }

  async status(): Promise<{ ok: boolean; running: boolean; message: string; raw?: unknown }> {
    const res = await this.run(this.bin, ["status", "--json"]);
    const parsed = safeJsonParse<Record<string, unknown>>(res.stdout);
    if (res.code === 0 && parsed) {
      const result = (parsed.result as Record<string, unknown> | undefined) ?? parsed;
      const app = (result.app as Record<string, unknown> | undefined) ?? {};
      const running = app.running !== false && parsed.ok !== false;
      return {
        ok: running,
        running,
        message: running ? "Orca runtime is reachable" : "Orca app is not running",
        raw: parsed,
      };
    }
    const errObj = (parsed?.error as Record<string, unknown> | undefined) ?? null;
    const msg =
      (typeof errObj?.message === "string" ? errObj.message : null) ||
      res.stderr.trim() ||
      "Unable to reach Orca runtime";
    return { ok: false, running: false, message: msg, raw: parsed ?? undefined };
  }

  async listRepos(): Promise<{ repos: OrcaRepo[]; error?: string }> {
    const res = await this.run(this.bin, ["repo", "list", "--json"]);
    const parsed = safeJsonParse<unknown>(res.stdout);
    if (res.code !== 0 || !parsed) {
      return { repos: [], error: res.stderr.trim() || "Failed to list Orca repos" };
    }
    const items = extractArray(parsed, ["repos", "items", "repositories"]);
    const repos: OrcaRepo[] = [];
    for (const item of items) {
      if (!item || typeof item !== "object") continue;
      const r = item as Record<string, unknown>;
      const id = String(r.id ?? r.repoId ?? r.name ?? "");
      const path = String(r.path ?? r.rootPath ?? r.repoPath ?? "");
      const name = String(r.name ?? r.displayName ?? (path ? path.split("/").pop() : id));
      if (!name && !path) continue;
      const github = path ? await this.detectGithubForPath(path) : undefined;
      repos.push({ id: id || name, name, path, github });
    }
    return { repos };
  }

  async detectGithubForPath(repoPath: string): Promise<string | undefined> {
    const res = await this.run("git", ["-C", repoPath, "remote", "get-url", "origin"], {
      timeoutMs: 3000,
    });
    if (res.code !== 0) return undefined;
    return parseGitHubRemote(res.stdout) ?? undefined;
  }

  async listInstalledAgents(): Promise<{ agents: OrcaAgent[]; error?: string }> {
    const res = await this.run(this.bin, ["agent", "installed", "--json"]);
    const parsed = safeJsonParse<unknown>(res.stdout);
    if (res.code !== 0 || !parsed) {
      return {
        agents: [
          { id: "claude", name: "Claude Code", installed: false },
          { id: "codex", name: "Codex", installed: false },
          { id: "antigravity", name: "Antigravity", installed: false },
        ],
        error: res.stderr.trim() || "Could not query installed Orca agents",
      };
    }
    const items = extractArray(parsed, ["agents", "installed", "items"]);
    const agents: OrcaAgent[] = items
      .filter((x): x is Record<string, unknown> => Boolean(x && typeof x === "object"))
      .map((a) => ({
        id: String(a.id ?? a.agent ?? a.name ?? ""),
        name: String(a.displayName ?? a.name ?? a.id ?? ""),
        installed: a.installed !== false,
        path: typeof a.path === "string" ? a.path : undefined,
      }))
      .filter((a) => Boolean(a.id));

    return { agents };
  }

  async listAutomations(): Promise<{ automations: OrcaAutomation[]; error?: string }> {
    const res = await this.run(this.bin, ["automations", "list", "--json"]);
    const parsed = safeJsonParse<unknown>(res.stdout);
    if (res.code !== 0 || !parsed) {
      return { automations: [], error: res.stderr.trim() || "Failed to list Orca automations" };
    }
    const items = extractArray(parsed, ["automations", "items"]);
    const automations: OrcaAutomation[] = items
      .filter((x): x is Record<string, unknown> => Boolean(x && typeof x === "object"))
      .map((a) => ({
        id: String(a.id ?? ""),
        name: String(a.name ?? ""),
        enabled: a.enabled !== false,
        trigger: typeof a.trigger === "string" ? a.trigger : undefined,
        provider: typeof a.provider === "string" ? a.provider : undefined,
        repoId: typeof a.repoId === "string" ? a.repoId : undefined,
        raw: a,
      }))
      .filter((a) => Boolean(a.id));
    return { automations };
  }

  async listRuns(automationId: string): Promise<{ runs: OrcaRun[]; error?: string }> {
    const res = await this.run(this.bin, ["automations", "runs", "--id", automationId, "--json"]);
    const parsed = safeJsonParse<unknown>(res.stdout);
    if (res.code !== 0 || !parsed) {
      return { runs: [], error: res.stderr.trim() || "Failed to load automation runs" };
    }
    const items = extractArray(parsed, ["runs", "items"]);
    const runs: OrcaRun[] = items
      .filter((x): x is Record<string, unknown> => Boolean(x && typeof x === "object"))
      .map((r) => ({
        id: String(r.id ?? r.runId ?? ""),
        automationId,
        status: String(r.status ?? "unknown"),
        startedAt: typeof r.startedAt === "string" ? r.startedAt : undefined,
        finishedAt: typeof r.finishedAt === "string" ? r.finishedAt : undefined,
        summary: typeof r.summary === "string" ? r.summary : undefined,
        error: typeof r.error === "string" ? r.error : undefined,
      }));
    return { runs };
  }

  async applyFactory(
    config: FactoryConfig,
    existingAutomationId: string | null,
  ): Promise<{ ok: boolean; automationId: string | null; output: string; error?: string }> {
    const compiled = compileFactory(config);
    const args = existingAutomationId ? compiled.editArgs(existingAutomationId) : compiled.createArgs;
    const res = await this.run(this.bin, args, { timeoutMs: 30_000 });
    const parsed = safeJsonParse<Record<string, unknown>>(res.stdout);
    if (res.code !== 0) {
      const errObj = (parsed?.error as Record<string, unknown> | undefined) ?? null;
      return {
        ok: false,
        automationId: existingAutomationId,
        output: res.stdout,
        error:
          (typeof errObj?.message === "string" ? errObj.message : null) ||
          res.stderr.trim() ||
          "Orca rejected the automation command",
      };
    }

    const resultObj = (parsed?.result as Record<string, unknown> | undefined) ?? parsed ?? {};
    const automationObj = (resultObj.automation as Record<string, unknown> | undefined) ?? resultObj;
    const id =
      typeof automationObj.id === "string"
        ? automationObj.id
        : existingAutomationId;

    return { ok: true, automationId: id, output: res.stdout };
  }

  async runNow(automationId: string): Promise<{ ok: boolean; error?: string }> {
    const res = await this.run(this.bin, ["automations", "run", automationId, "--json"]);
    if (res.code !== 0) {
      return { ok: false, error: res.stderr.trim() || "Failed to trigger automation run" };
    }
    return { ok: true };
  }

  async cancelRun(automationId: string, runId: string): Promise<{ ok: boolean; error?: string }> {
    const res = await this.run(this.bin, [
      "automations",
      "cancel-run",
      automationId,
      "--run",
      runId,
      "--json",
    ]);
    if (res.code !== 0) {
      return { ok: false, error: res.stderr.trim() || "Failed to cancel automation run" };
    }
    return { ok: true };
  }

  async setEnabled(automationId: string, enabled: boolean): Promise<{ ok: boolean; error?: string }> {
    const res = await this.run(this.bin, [
      "automations",
      "edit",
      automationId,
      enabled ? "--enabled" : "--disabled",
      "--json",
    ]);
    if (res.code !== 0) {
      return { ok: false, error: res.stderr.trim() || "Failed to update automation state" };
    }
    return { ok: true };
  }

  async removeAutomation(automationId: string): Promise<{ ok: boolean; error?: string }> {
    const res = await this.run(this.bin, ["automations", "remove", automationId, "--json"]);
    if (res.code !== 0) {
      return { ok: false, error: res.stderr.trim() || "Failed to remove Orca automation" };
    }
    return { ok: true };
  }

  async listJiraConnections(): Promise<{ connections: JiraConnection[]; error?: string }> {
    const res = await this.run(this.bin, ["jira", "connection", "--json"]);
    const parsed = safeJsonParse<unknown>(res.stdout);
    if (res.code !== 0 || !parsed) {
      return { connections: [], error: res.stderr.trim() || "No saved Jira connections found" };
    }
    const items = extractArray(parsed, ["connections", "items"]);
    const connections: JiraConnection[] = items
      .filter((x): x is Record<string, unknown> => Boolean(x && typeof x === "object"))
      .map((c) => ({
        id: String(c.id ?? c.name ?? c.baseUrl ?? ""),
        name: String(c.name ?? c.siteName ?? c.baseUrl ?? c.id ?? ""),
        baseUrl: typeof c.baseUrl === "string" ? c.baseUrl : undefined,
      }))
      .filter((c) => Boolean(c.id));
    return { connections };
  }

  async checkRecipeDoctor(
    recipeId: string,
    repoPath: string,
  ): Promise<{ ok: boolean; message: string }> {
    const res = await this.run(this.bin, [
      "vm",
      "recipe",
      "doctor",
      recipeId,
      "--repo-path",
      repoPath,
      "--json",
    ]);
    if (res.code === 0) {
      return { ok: true, message: `Recipe '${recipeId}' validated` };
    }
    return {
      ok: false,
      message: res.stderr.trim() || res.stdout.trim() || `Recipe '${recipeId}' failed doctor check`,
    };
  }
}

export class GhAdapter {
  private readonly run: CliRunner;

  constructor(runner: CliRunner = defaultCliRunner) {
    this.run = runner;
  }

  async authStatus(): Promise<{ ok: boolean; account?: string; message: string }> {
    const res = await this.run("gh", ["auth", "status"]);
    const combined = `${res.stdout}\n${res.stderr}`.trim();
    if (res.code === 0) {
      const match = combined.match(/account\s+([a-zA-Z0-9-]+)/i);
      return {
        ok: true,
        account: match?.[1],
        message: match?.[1] ? `Signed in as ${match[1]}` : "GitHub CLI authenticated",
      };
    }
    return {
      ok: false,
      message: combined || "GitHub CLI (gh) is not authenticated",
    };
  }

  async listLabels(githubRepo: string): Promise<{ labels: GhLabel[]; error?: string }> {
    if (!githubRepo.trim()) return { labels: [] };
    const res = await this.run("gh", [
      "label",
      "list",
      "-R",
      githubRepo,
      "--limit",
      "100",
      "--json",
      "name,color,description",
    ]);
    const parsed = safeJsonParse<GhLabel[]>(res.stdout);
    if (res.code !== 0 || !Array.isArray(parsed)) {
      return { labels: [], error: res.stderr.trim() || "Could not load GitHub labels" };
    }
    return { labels: parsed };
  }
}
