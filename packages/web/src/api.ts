import type {
  DoctorCheck,
  FactoryBlueprint,
  FactoryConfig,
  FactoryRecord,
  GhLabel,
  JiraConnection,
  OrcaAgent,
  OrcaRepo,
  OrcaRun,
  OrcaTerminalReadResult,
  WorktreeGitStatus,
} from "@orca-software-factory/core";

export interface DiscoveryData {
  repos: OrcaRepo[];
  agents: OrcaAgent[];
  jiraConnections: JiraConnection[];
  errors: {
    repos: string | null;
    agents: string | null;
    jira: string | null;
  };
}

export interface CompiledPreview {
  automationName: string;
  precheckCommand: string | null;
  prompt: string;
  shellPreview: string;
  warnings: string[];
}

export interface RunGroup {
  factoryId: string;
  factoryName: string;
  automationId: string;
  runs: OrcaRun[];
  error: string | null;
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
  });
  const body = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    throw new Error(typeof body.error === "string" ? body.error : `Request failed (${res.status})`);
  }
  return body as T;
}

export const api = {
  getDoctor: () => request<{ checks: DoctorCheck[] }>("/api/doctor"),
  getDiscovery: () => request<DiscoveryData>("/api/discovery"),
  getGithubLabels: (repo: string) =>
    request<{ labels: GhLabel[]; error?: string }>(
      `/api/github/labels?repo=${encodeURIComponent(repo)}`,
    ),
  getBlueprints: () => request<{ blueprints: FactoryBlueprint[] }>("/api/blueprints"),
  getFactories: () => request<{ factories: FactoryRecord[] }>("/api/factories"),
  getFactory: (id: string) =>
    request<{ factory: FactoryRecord; compiled: CompiledPreview }>(
      `/api/factories/${encodeURIComponent(id)}`,
    ),
  saveFactory: (config: FactoryConfig) =>
    request<{ factory: FactoryRecord }>("/api/factories", {
      method: "POST",
      body: JSON.stringify(config),
    }),
  deleteFactory: (id: string, removeFromOrca = true) =>
    request<{ ok: boolean }>(
      `/api/factories/${encodeURIComponent(id)}?removeFromOrca=${removeFromOrca ? "true" : "false"}`,
      { method: "DELETE" },
    ),
  previewFactory: (config: FactoryConfig) =>
    request<CompiledPreview>("/api/preview", {
      method: "POST",
      body: JSON.stringify(config),
    }),
  applyFactory: (id: string) =>
    request<{ factory: FactoryRecord; automationId: string | null }>(
      `/api/factories/${encodeURIComponent(id)}/apply`,
      { method: "POST" },
    ),
  runFactory: (id: string) =>
    request<{ ok: boolean }>(`/api/factories/${encodeURIComponent(id)}/run`, {
      method: "POST",
    }),
  toggleFactory: (id: string, enabled: boolean) =>
    request<{ factory: FactoryRecord }>(`/api/factories/${encodeURIComponent(id)}/toggle`, {
      method: "POST",
      body: JSON.stringify({ enabled }),
    }),
  exportFactory: (id: string) =>
    request<{ path: string; factory: FactoryRecord }>(
      `/api/factories/${encodeURIComponent(id)}/export`,
      { method: "POST" },
    ),
  importFactory: (repoPath: string) =>
    request<{ factory: FactoryRecord }>("/api/factories/import", {
      method: "POST",
      body: JSON.stringify({ repoPath }),
    }),
  getRuns: () => request<{ groups: RunGroup[] }>("/api/runs"),
  getRunTerminal: (handle: string, opts?: { screen?: boolean; cursor?: number; limit?: number }) => {
    const params = new URLSearchParams({ handle });
    if (opts?.screen) params.set("screen", "true");
    if (typeof opts?.cursor === "number") params.set("cursor", String(opts.cursor));
    if (typeof opts?.limit === "number") params.set("limit", String(opts.limit));
    return request<OrcaTerminalReadResult>(`/api/runs/terminal?${params.toString()}`);
  },
  getRunWorktree: (path: string) =>
    request<WorktreeGitStatus>(`/api/runs/worktree?path=${encodeURIComponent(path)}`),
  openRunWorktree: (workspaceId: string) =>
    request<{ ok: boolean }>("/api/runs/open-worktree", {
      method: "POST",
      body: JSON.stringify({ workspaceId }),
    }),
  cancelRun: (automationId: string, runId: string) =>
    request<{ ok: boolean }>("/api/runs/cancel", {
      method: "POST",
      body: JSON.stringify({ automationId, runId }),
    }),
};
