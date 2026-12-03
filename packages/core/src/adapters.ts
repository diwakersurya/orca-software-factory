import { compileFactory } from "./compiler.ts";
import { type CliRunner, defaultCliRunner, resolveOrcaBinary, safeJsonParse } from "./runner.ts";
import type { FactoryConfig } from "./schema.ts";
import type { RunStageTelemetry } from "./telemetry.ts";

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

export interface OrcaRunPrecheckResult {
  command: string;
  exitCode: number | null;
  timedOut: boolean;
  durationMs: number;
  stdout: string;
  stderr: string;
  error: string | null;
}

export interface OrcaRunUsage {
  status: string;
  provider?: string | null;
  model?: string | null;
  inputTokens?: number | null;
  outputTokens?: number | null;
  totalTokens?: number | null;
  estimatedCostUsd?: number | null;
  unavailableMessage?: string | null;
}

export interface OrcaRun {
  id: string;
  automationId: string;
  runNumber?: number;
  title?: string;
  trigger?: string;
  status: string;
  startedAt?: string;
  finishedAt?: string;
  workspaceId?: string;
  workspaceDisplayName?: string;
  workspacePath?: string;
  terminalPtyId?: string;
  terminalSessionId?: string;
  summary?: string;
  error?: string;
  precheckResult?: OrcaRunPrecheckResult;
  usage?: OrcaRunUsage;
  telemetry?: RunStageTelemetry | null;
  previewUrl?: string;
}

export interface OrcaTerminalReadResult {
  ok: boolean;
  handle: string;
  status: "running" | "exited" | "unknown";
  lines: string[];
  source?: string;
  truncated: boolean;
  limited: boolean;
  oldestCursor: number | null;
  nextCursor: number | null;
  latestCursor: number | null;
  error?: string;
}

export interface WorktreeGitStatus {
  exists: boolean;
  path: string;
  branch?: string;
  headCommit?: string;
  headMessage?: string;
  changedFiles: string[];
  diffStat?: string;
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

function toIsoTimestamp(value: unknown): string | undefined {
  if (typeof value === "number" && Number.isFinite(value) && value > 0) {
    return new Date(value).toISOString();
  }
  if (typeof value === "string" && value.trim()) {
    return value;
  }
  return undefined;
}

function extractWorkspacePath(workspaceId: unknown): string | undefined {
  if (typeof workspaceId !== "string" || !workspaceId.includes("::")) return undefined;
  const idx = workspaceId.indexOf("::");
  const path = workspaceId.slice(idx + 2).trim();
  return path || undefined;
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
      .map((r) => {
        const outputSnapshot =
          r.outputSnapshot && typeof r.outputSnapshot === "object"
            ? (r.outputSnapshot as Record<string, unknown>)
            : null;
        const precheckRaw =
          r.precheckResult && typeof r.precheckResult === "object"
            ? (r.precheckResult as Record<string, unknown>)
            : null;
        const usageRaw =
          r.usage && typeof r.usage === "object" ? (r.usage as Record<string, unknown>) : null;

        const precheckResult: OrcaRunPrecheckResult | undefined = precheckRaw
          ? {
              command: String(precheckRaw.command ?? ""),
              exitCode: typeof precheckRaw.exitCode === "number" ? precheckRaw.exitCode : null,
              timedOut: Boolean(precheckRaw.timedOut),
              durationMs: typeof precheckRaw.durationMs === "number" ? precheckRaw.durationMs : 0,
              stdout: typeof precheckRaw.stdout === "string" ? precheckRaw.stdout : "",
              stderr: typeof precheckRaw.stderr === "string" ? precheckRaw.stderr : "",
              error: typeof precheckRaw.error === "string" ? precheckRaw.error : null,
            }
          : undefined;

        const usage: OrcaRunUsage | undefined = usageRaw
          ? {
              status: String(usageRaw.status ?? "unavailable"),
              provider: typeof usageRaw.provider === "string" ? usageRaw.provider : null,
              model: typeof usageRaw.model === "string" ? usageRaw.model : null,
              inputTokens:
                typeof usageRaw.inputTokens === "number" ? usageRaw.inputTokens : null,
              outputTokens:
                typeof usageRaw.outputTokens === "number" ? usageRaw.outputTokens : null,
              totalTokens:
                typeof usageRaw.totalTokens === "number" ? usageRaw.totalTokens : null,
              estimatedCostUsd:
                typeof usageRaw.estimatedCostUsd === "number" ? usageRaw.estimatedCostUsd : null,
              unavailableMessage:
                typeof usageRaw.unavailableMessage === "string"
                  ? usageRaw.unavailableMessage
                  : null,
            }
          : undefined;

        const workspaceId = typeof r.workspaceId === "string" ? r.workspaceId : undefined;
        const startedAt =
          toIsoTimestamp(r.startedAt) ??
          toIsoTimestamp(r.launchedAt) ??
          toIsoTimestamp(r.createdAt);
        const finishedAt =
          toIsoTimestamp(r.finishedAt) ??
          toIsoTimestamp(outputSnapshot?.capturedAt) ??
          toIsoTimestamp(precheckRaw?.completedAt);

        return {
          id: String(r.id ?? r.runId ?? ""),
          automationId,
          runNumber: typeof r.runNumber === "number" ? r.runNumber : undefined,
          title: typeof r.title === "string" ? r.title : undefined,
          trigger: typeof r.trigger === "string" ? r.trigger : undefined,
          status: String(r.status ?? "unknown"),
          startedAt,
          finishedAt,
          workspaceId,
          workspaceDisplayName:
            typeof r.workspaceDisplayName === "string" ? r.workspaceDisplayName : undefined,
          workspacePath: extractWorkspacePath(workspaceId),
          terminalPtyId: typeof r.terminalPtyId === "string" ? r.terminalPtyId : undefined,
          terminalSessionId:
            typeof r.terminalSessionId === "string" ? r.terminalSessionId : undefined,
          summary:
            (typeof outputSnapshot?.content === "string" ? outputSnapshot.content : undefined) ??
            (typeof r.summary === "string" ? r.summary : undefined),
          error: typeof r.error === "string" ? r.error : undefined,
          precheckResult,
          usage,
        };
      });
    return { runs };
  }

  async readTerminal(
    handle: string,
    opts?: { cursor?: number; limit?: number; screen?: boolean },
  ): Promise<OrcaTerminalReadResult> {
    const args = ["terminal", "read", "--terminal", handle];
    if (opts?.screen) {
      args.push("--screen");
    } else if (typeof opts?.cursor === "number" && Number.isFinite(opts.cursor)) {
      args.push("--cursor", String(opts.cursor));
    }
    if (typeof opts?.limit === "number" && Number.isFinite(opts.limit)) {
      args.push("--limit", String(opts.limit));
    }
    args.push("--json");

    const res = await this.run(this.bin, args, { timeoutMs: 8000 });
    const parsed = safeJsonParse<Record<string, unknown>>(res.stdout);
    if (res.code !== 0 || !parsed || parsed.ok === false) {
      const errObj = (parsed?.error as Record<string, unknown> | undefined) ?? null;
      return {
        ok: false,
        handle,
        status: "unknown",
        lines: [],
        truncated: false,
        limited: false,
        oldestCursor: null,
        nextCursor: null,
        latestCursor: null,
        error:
          (typeof errObj?.message === "string" ? errObj.message : null) ||
          res.stderr.trim() ||
          "Unable to read Orca terminal output",
      };
    }

    const result = (parsed.result as Record<string, unknown> | undefined) ?? parsed;
    const term = (result.terminal as Record<string, unknown> | undefined) ?? result;
    const rawTail = Array.isArray(term.tail)
      ? term.tail.map((line) => String(line))
      : typeof term.tail === "string"
        ? term.tail.split("\n")
        : [];
    const statusRaw = String(term.status ?? "unknown");
    const status: OrcaTerminalReadResult["status"] =
      statusRaw === "running" || statusRaw === "exited" ? statusRaw : "unknown";

    return {
      ok: true,
      handle: typeof term.handle === "string" ? term.handle : handle,
      status,
      lines: rawTail,
      source: typeof term.source === "string" ? term.source : undefined,
      truncated: Boolean(term.truncated),
      limited: Boolean(term.limited),
      oldestCursor: typeof term.oldestCursor === "number" ? term.oldestCursor : null,
      nextCursor: typeof term.nextCursor === "number" ? term.nextCursor : null,
      latestCursor: typeof term.latestCursor === "number" ? term.latestCursor : null,
    };
  }

  async inspectWorktreeGit(worktreePath: string): Promise<WorktreeGitStatus> {
    if (!worktreePath.trim()) {
      return { exists: false, path: worktreePath, changedFiles: [], error: "No worktree path" };
    }
    const [branchRes, headRes, statusRes, diffRes] = await Promise.all([
      this.run("git", ["-C", worktreePath, "branch", "--show-current"], { timeoutMs: 4000 }),
      this.run("git", ["-C", worktreePath, "log", "-1", "--format=%h%x09%s"], { timeoutMs: 4000 }),
      this.run("git", ["-C", worktreePath, "status", "--short"], { timeoutMs: 4000 }),
      this.run("git", ["-C", worktreePath, "diff", "--stat", "HEAD~1..HEAD"], { timeoutMs: 4000 }),
    ]);

    if (branchRes.code !== 0 && headRes.code !== 0) {
      return {
        exists: false,
        path: worktreePath,
        changedFiles: [],
        error: branchRes.stderr.trim() || "Worktree no longer exists on disk",
      };
    }

    const [headCommit, headMessage] = headRes.stdout.trim().split("\t");
    const changedFiles = statusRes.stdout
      .split("\n")
      .map((l) => l.trimEnd())
      .filter(Boolean);

    return {
      exists: true,
      path: worktreePath,
      branch: branchRes.stdout.trim() || undefined,
      headCommit: headCommit || undefined,
      headMessage: headMessage || undefined,
      changedFiles,
      diffStat: diffRes.code === 0 ? diffRes.stdout.trim() || undefined : undefined,
    };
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

  async activateWorktree(workspaceId: string): Promise<{ ok: boolean; error?: string }> {
    if (!workspaceId.trim()) {
      return { ok: false, error: "Worktree ID is required" };
    }
    const selector = workspaceId.startsWith("id:") ? workspaceId : `id:${workspaceId}`;
    const res = await this.run(
      this.bin,
      ["worktree", "activate", "--worktree", selector, "--json"],
      { timeoutMs: 10_000 },
    );
    const parsed = safeJsonParse<Record<string, unknown>>(res.stdout);
    if (res.code !== 0 || parsed?.ok === false) {
      const errObj = (parsed?.error as Record<string, unknown> | undefined) ?? null;
      return {
        ok: false,
        error:
          (typeof errObj?.message === "string" ? errObj.message : null) ||
          res.stderr.trim() ||
          "Failed to open worktree in Orca",
      };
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
