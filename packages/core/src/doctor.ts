import { GhAdapter, OrcaAdapter } from "./adapters.ts";
import { type CliRunner, defaultCliRunner } from "./runner.ts";

export interface DoctorCheck {
  id: string;
  label: string;
  status: "ok" | "warn" | "fail";
  detail: string;
  fixCommand?: string;
}

export async function runDoctor(runner: CliRunner = defaultCliRunner): Promise<DoctorCheck[]> {
  const orca = new OrcaAdapter(runner);
  const gh = new GhAdapter(runner);

  const [orcaStatus, agentsRes, ghAuth, jiraRes, dockerRes] = await Promise.all([
    orca.status(),
    orca.listInstalledAgents(),
    gh.authStatus(),
    orca.listJiraConnections(),
    runner("docker", ["info", "--format", "{{.ServerVersion}}"], { timeoutMs: 4000 }),
  ]);

  const installedAgents = agentsRes.agents.filter((a) => a.installed);

  const checks: DoctorCheck[] = [
    {
      id: "orca-runtime",
      label: "Orca Runtime",
      status: orcaStatus.ok ? "ok" : "fail",
      detail: orcaStatus.message,
      fixCommand: orcaStatus.ok ? undefined : "orca open",
    },
    {
      id: "orca-agents",
      label: "Installed Coding Agents",
      status: installedAgents.length > 0 ? "ok" : "warn",
      detail:
        installedAgents.length > 0
          ? `Found ${installedAgents.length}: ${installedAgents.map((a) => a.id).join(", ")}`
          : agentsRes.error || "No installed agents detected via `orca agent installed`",
      fixCommand: installedAgents.length > 0 ? undefined : "orca agent installed",
    },
    {
      id: "github-cli",
      label: "GitHub CLI (gh)",
      status: ghAuth.ok ? "ok" : "fail",
      detail: ghAuth.message,
      fixCommand: ghAuth.ok ? undefined : "gh auth login",
    },
    {
      id: "jira-connections",
      label: "Orca Jira Connections (Optional)",
      status: jiraRes.connections.length > 0 ? "ok" : "warn",
      detail:
        jiraRes.connections.length > 0
          ? `${jiraRes.connections.length} Jira site(s) connected`
          : "No Jira connections saved in Orca (only needed for Jira intake)",
      fixCommand: jiraRes.connections.length > 0 ? undefined : "orca jira connection",
    },
    {
      id: "docker-sandbox",
      label: "Docker Engine (Tier 2 Sandbox)",
      status: dockerRes.code === 0 ? "ok" : "warn",
      detail:
        dockerRes.code === 0
          ? `Docker ${dockerRes.stdout.trim()} ready for Tier 2 container recipes`
          : "Docker is not running (Tier 1 Local Worktree still works; needed for Tier 2 Docker sandboxing)",
      fixCommand: dockerRes.code === 0 ? undefined : "open -a Docker",
    },
  ];

  return checks;
}
