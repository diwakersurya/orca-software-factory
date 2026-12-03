import { describe, expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  BUILTIN_BLUEPRINTS,
  FactoryStore,
  OrcaAdapter,
  applyInstalledAgentDefaults,
  compileFactory,
  createDefaultFactory,
  parseGitHubRemote,
  parseTelemetryJsonl,
} from "./index.ts";

describe("orca-software-factory core", () => {
  test("compiles GitHub precheck factory with all 9 stages", () => {
    const cfg = createDefaultFactory({
      id: "demo-repo",
      name: "Demo Repo",
      orcaSelector: "name:demo-repo",
      github: "acme/demo-repo",
    });
    cfg.prWatch.enabled = true;
    cfg.prWatch.botName = "ranger";
    cfg.verification.holdouts.enabled = true;
    cfg.verification.holdouts.externalPath = "../holdouts";
    cfg.verification.holdouts.runCommand = "bun test";

    const compiled = compileFactory(cfg);
    expect(compiled.precheckCommand).toContain("gh issue list -R acme/demo-repo");
    expect(compiled.prompt).toContain("Guardrails (Mandatory)");
    expect(compiled.prompt).toContain("HOLDOUT — READ-ONLY");
    expect(compiled.prompt).toContain("Independent Review");
    expect(compiled.prompt).toContain("watch-pr acme/demo-repo");
    expect(compiled.createArgs).toContain("--precheck");
    expect(compiled.createArgs).toContain("--provider");
    expect(compiled.warnings).toHaveLength(0);
  });

  test("compiles Jira precheck factory using orca jira search", () => {
    const cfg = createDefaultFactory({
      id: "jira-demo",
      name: "Jira Demo",
      orcaSelector: "name:jira-demo",
    });
    cfg.intake.source = "jira";
    cfg.intake.jira.jql = 'project = ENG AND labels = "factory"';

    const compiled = compileFactory(cfg);
    expect(compiled.precheckCommand).toContain("orca jira search --jql");
    expect(compiled.prompt).toContain("Stage 1 — Intake (Jira)");
    expect(compiled.prompt).toContain("orca jira comment add");
  });

  test("warns when bot_event uses github.issue_opened", () => {
    const cfg = createDefaultFactory({
      id: "bot-demo",
      name: "Bot Demo",
      orcaSelector: "name:bot-demo",
    });
    cfg.intake.triggerMode = "bot_event";
    cfg.intake.eventRule = "github.issue_opened";

    const compiled = compileFactory(cfg);
    expect(compiled.warnings.some((w) => w.includes("ignores issues opened by your own"))).toBe(true);
  });

  test("parses SSH and HTTPS GitHub remotes", () => {
    expect(parseGitHubRemote("git@github.com:octo/my-app.git")).toBe("octo/my-app");
    expect(parseGitHubRemote("https://github.com/octo/my-app.git")).toBe("octo/my-app");
    expect(parseGitHubRemote("https://gitlab.com/octo/my-app.git")).toBeNull();
  });

  test("defaults blueprint stage agents to installed agents when default is missing", () => {
    for (const bp of BUILTIN_BLUEPRINTS) {
      const base = createDefaultFactory({
        id: "test-factory",
        name: "Test Factory",
        orcaSelector: "name:test-repo",
      });
      const merged = { ...base, ...bp.config, id: base.id, name: base.name, repo: base.repo };

      // Only antigravity installed -> all stage agents fall back to antigravity without mutating blueprint
      const single = applyInstalledAgentDefaults(merged, [
        { id: "codex", installed: false },
        { id: "antigravity", installed: true },
      ]);
      expect(single.triage.agent).toBe("antigravity");
      expect(single.implementer.agent).toBe("antigravity");
      expect(single.review.agent).toBe("antigravity");
      expect(single.prWatch.agent).toBe("antigravity");
      expect(bp.config.implementer.agent).toBe("codex");
    }

    // Keeps installed default agents and replaces only missing ones
    const base = createDefaultFactory({
      id: "partial-installed",
      name: "Partial Installed",
      orcaSelector: "name:test-repo",
    });
    const partial = applyInstalledAgentDefaults(base, [
      { id: "claude", installed: true },
      { id: "codex", installed: false },
    ]);
    expect(partial.triage.agent).toBe("claude");
    expect(partial.implementer.agent).toBe("claude");
    expect(partial.review.agent).toBe("claude");
    expect(partial.prWatch.agent).toBe("claude");

    // Prefers a separate installed agent for independent review when both defaults are missing
    const multi = applyInstalledAgentDefaults(base, [
      { id: "antigravity", installed: true },
      { id: "cursor", installed: true },
    ]);
    expect(multi.implementer.agent).toBe("antigravity");
    expect(multi.triage.agent).toBe("antigravity");
    expect(multi.review.agent).toBe("cursor");
    expect(multi.prWatch.agent).toBe("antigravity");

    // Keeps original defaults when no installed agents are detected
    const none = applyInstalledAgentDefaults(base, [{ id: "codex", installed: false }]);
    expect(none.triage.agent).toBe("claude");
    expect(none.implementer.agent).toBe("codex");
    expect(none.review.agent).toBe("claude");
    expect(none.prWatch.agent).toBe("codex");
  });

  test("persists, exports, imports, and detects drift in FactoryStore", async () => {
    const dir = await mkdtemp(join(tmpdir(), "orca-factory-test-"));
    const repoDir = await mkdtemp(join(tmpdir(), "orca-factory-repo-"));
    try {
      const store = new FactoryStore(dir);
      const cfg = createDefaultFactory({
        id: "store-test",
        name: "Store Test",
        orcaSelector: "name:store-test",
        localPath: repoDir,
      });

      const saved = await store.saveFactory(cfg);
      expect(saved.status).toBe("not_deployed");

      await store.recordSync(cfg.id, cfg, "auto_123");
      const synced = await store.getFactory(cfg.id);
      expect(synced?.status).toBe("in_sync");

      // Mutate config -> should become drifted
      cfg.implementer.maxRetries = 5;
      const drifted = await store.saveFactory(cfg);
      expect(drifted.status).toBe("drifted");

      // Export to repo and re-import
      const exported = await store.exportToRepo(cfg.id);
      expect(exported.path).toContain(".orca-factory.yaml");
      const imported = await store.importFromRepo(repoDir);
      expect(imported.config.implementer.maxRetries).toBe(5);
      expect(imported.hasRepoFile).toBe(true);

      const blueprints = await store.listBlueprints();
      expect(blueprints.length).toBeGreaterThanOrEqual(BUILTIN_BLUEPRINTS.length);
    } finally {
      await rm(dir, { recursive: true, force: true });
      await rm(repoDir, { recursive: true, force: true });
    }
  });

  test("parses stage telemetry JSONL into per-stage state", () => {
    const raw = [
      JSON.stringify({ stage: "intake", status: "done", issueRef: "#1", ts: "2026-12-03T06:00:00Z" }),
      JSON.stringify({ stage: "implement", status: "running", message: "Editing StageStrip.tsx", ts: "2026-12-03T06:01:00Z" }),
      "not-valid-json",
      JSON.stringify({ stage: "implement", status: "done", message: "Implemented", ts: "2026-12-03T06:03:00Z" }),
      JSON.stringify({ stage: "publish", status: "done", prUrl: "https://github.com/acme/repo/pull/2", ts: "2026-12-03T06:05:00Z" }),
    ].join("\n");

    const telemetry = parseTelemetryJsonl(raw);
    expect(telemetry).not.toBeNull();
    expect(telemetry?.issueRef).toBe("#1");
    expect(telemetry?.prUrl).toBe("https://github.com/acme/repo/pull/2");
    expect(telemetry?.currentStage).toBe("publish");
    expect(telemetry?.stages.implement.status).toBe("done");
    expect(telemetry?.stages.implement.startedAt).toBe("2026-12-03T06:01:00Z");
    expect(telemetry?.stages.implement.finishedAt).toBe("2026-12-03T06:03:00Z");
    expect(telemetry?.stages.verify.status).toBe("pending");
  });

  test("parses rich Orca automation runs and terminal reads", async () => {
    const mockRunner = async (_bin: string, args: string[]) => {
      if (args[0] === "automations" && args[1] === "runs") {
        return {
          code: 0,
          stderr: "",
          stdout: JSON.stringify({
            ok: true,
            result: {
              runs: [
                {
                  id: "run-1",
                  runNumber: 1,
                  title: "Factory run 1",
                  trigger: "manual",
                  status: "completed",
                  startedAt: 1796278342261,
                  workspaceId: "repo1::/tmp/wt-run-1",
                  workspaceDisplayName: "wt-run-1",
                  terminalPtyId: "repo1::/tmp/wt-run-1@@abc",
                  outputSnapshot: {
                    content: "Opened draft PR #2",
                    capturedAt: 1796279174823,
                  },
                },
              ],
            },
          }),
        };
      }
      if (args[0] === "terminal" && args[1] === "read") {
        return {
          code: 0,
          stderr: "",
          stdout: JSON.stringify({
            ok: true,
            result: {
              terminal: {
                handle: "repo1::/tmp/wt-run-1@@abc",
                status: "exited",
                tail: ["$ bun test", "5 pass"],
                source: "stream",
                truncated: false,
                limited: false,
                oldestCursor: 0,
                nextCursor: 2,
                latestCursor: 2,
              },
            },
          }),
        };
      }
      return { code: 1, stdout: "", stderr: "unexpected" };
    };

    const adapter = new OrcaAdapter(mockRunner, "orca");
    const runsRes = await adapter.listRuns("auto-1");
    expect(runsRes.runs).toHaveLength(1);
    expect(runsRes.runs[0]?.runNumber).toBe(1);
    expect(runsRes.runs[0]?.workspacePath).toBe("/tmp/wt-run-1");
    expect(runsRes.runs[0]?.terminalPtyId).toBe("repo1::/tmp/wt-run-1@@abc");
    expect(runsRes.runs[0]?.summary).toBe("Opened draft PR #2");
    expect(runsRes.runs[0]?.startedAt).toContain("2026-");

    const termRes = await adapter.readTerminal("repo1::/tmp/wt-run-1@@abc");
    expect(termRes.ok).toBe(true);
    expect(termRes.status).toBe("exited");
    expect(termRes.lines).toEqual(["$ bun test", "5 pass"]);
  });
});
