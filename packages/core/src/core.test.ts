import { describe, expect, test } from "bun:test";
import { mkdir, mkdtemp, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  BUILTIN_BLUEPRINTS,
  CLARIFICATION_MARKER,
  FactoryStore,
  OrcaAdapter,
  applyInstalledAgentDefaults,
  buildNeedsInfoPrecheckNodeScript,
  compileFactory,
  createDefaultFactory,
  deletePreview,
  factoryConfigSchema,
  findResumableIssues,
  hasClarificationReply,
  hasLocalPreview,
  listPreviews,
  parseGitHubRemote,
  parseTelemetryJsonl,
  publishStaticPreview,
  resolvePreviewFile,
  sanitizePreviewUrl,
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

  test("preserves backward compatibility for legacy configs missing preview and triage loop fields", () => {
    const legacy = {
      version: 1,
      id: "legacy-repo",
      name: "Legacy Repo",
      enabled: true,
      repo: { orcaSelector: "name:legacy", localPath: "", github: "acme/legacy", defaultBaseBranch: "main" },
      intake: { github: { labels: {} }, jira: { transitions: {} }, authors: {} },
      guardrails: {},
      workspace: {},
      triage: { enabled: true, agent: "claude", commentOnAmbiguous: true },
      implementer: {},
      verification: { holdouts: {}, browserQa: {} },
      review: {},
      publishing: { draftPr: true },
      prWatch: {},
    };
    const parsed = factoryConfigSchema.parse(legacy);
    expect(parsed.publishing.preview.enabled).toBe(false);
    expect(parsed.publishing.preview.mode).toBe("local-static");
    expect(parsed.publishing.preview.required).toBe(false);
    expect(parsed.triage.autoResumeOnReply).toBe(true);
    expect(parsed.triage.alwaysAskBeforeImplement).toBe(false);
  });

  test("compiles preview URL instructions for local-static, custom-command, and local-server modes", () => {
    const base = createDefaultFactory({
      id: "web-app",
      name: "Web App",
      orcaSelector: "name:web-app",
      github: "acme/web-app",
    });

    // Mode 1: local-static (optional, strips trailing slash from outputDir for BSD cp -R)
    base.publishing.preview.enabled = true;
    base.publishing.preview.mode = "local-static";
    base.publishing.preview.required = false;
    base.publishing.preview.buildCommand = "bun run build";
    base.publishing.preview.outputDir = "dist/";
    base.publishing.preview.baseUrl = "https://factory.tailnet.ts.net/";
    const staticCompiled = compileFactory(base);
    expect(staticCompiled.prompt).toContain("Preview URL (local-static, OPTIONAL)");
    expect(staticCompiled.prompt).toContain("bun run build");
    expect(staticCompiled.prompt).toContain("cp -R dist ");
    expect(staticCompiled.prompt).toContain("~/.orca-factory/previews");
    expect(staticCompiled.prompt).toContain("https://factory.tailnet.ts.net/previews/$(basename \"$PWD\")/");
    expect(staticCompiled.prompt).toContain("Preview is OPTIONAL (non-blocking)");
    expect(staticCompiled.prompt).toContain('"previewUrl":"<url>"');
    expect(staticCompiled.warnings).toHaveLength(0);

    // Mode 2: custom-command (required + warning when deployCommand empty)
    base.publishing.preview.mode = "custom-command";
    base.publishing.preview.required = true;
    base.publishing.preview.deployCommand = "";
    const missingCmd = compileFactory(base);
    expect(missingCmd.warnings.some((w) => w.includes("deploy/preview command"))).toBe(true);

    base.publishing.preview.deployCommand = "npx wrangler pages deploy dist";
    const customCompiled = compileFactory(base);
    expect(customCompiled.prompt).toContain("Preview URL (custom-command, REQUIRED)");
    expect(customCompiled.prompt).toContain("npx wrangler pages deploy dist");
    expect(customCompiled.prompt).toContain("Preview is REQUIRED");
    expect(customCompiled.warnings).toHaveLength(0);

    // Mode 3: local-server
    base.publishing.preview.mode = "local-server";
    base.publishing.preview.startCommand = "bun run serve";
    base.publishing.preview.serverUrl = "http://127.0.0.1:4173";
    base.publishing.preview.healthCheckPath = "/health";
    const serverCompiled = compileFactory(base);
    expect(serverCompiled.prompt).toContain("Preview URL (local-server, REQUIRED)");
    expect(serverCompiled.prompt).toContain("bun run serve");
    expect(serverCompiled.prompt).toContain("http://127.0.0.1:4173/health");
    expect(serverCompiled.warnings).toHaveLength(0);
  });

  test("publishes static previews safely and blocks traversal and symlink escape", async () => {
    const rootDir = await mkdtemp(join(tmpdir(), "orca-preview-root-"));
    const buildDir = await mkdtemp(join(tmpdir(), "orca-preview-dist-"));
    const outsideDir = await mkdtemp(join(tmpdir(), "orca-preview-outside-"));
    try {
      await writeFile(join(buildDir, "index.html"), "<h1>Preview</h1>", "utf8");
      await mkdir(join(buildDir, "assets"), { recursive: true });
      await writeFile(join(buildDir, "assets", "app.js"), "console.log('ok');", "utf8");
      await writeFile(join(outsideDir, "secret.txt"), "top-secret", "utf8");
      await symlink(join(outsideDir, "secret.txt"), join(buildDir, "escape.txt"));

      const published = await publishStaticPreview({
        sourceDir: buildDir,
        previewId: "run-42",
        rootDir,
        baseUrl: "http://127.0.0.1:4820",
        issueRef: "#5",
      });
      expect(published.url).toBe("http://127.0.0.1:4820/previews/run-42/");
      expect(hasLocalPreview("run-42", rootDir)).toBe(true);

      // Valid static files & SPA fallback
      expect(await resolvePreviewFile("run-42", "", rootDir)).toContain("index.html");
      expect(await resolvePreviewFile("run-42", "assets/app.js", rootDir)).toContain("app.js");
      expect(await resolvePreviewFile("run-42", "dashboard/settings", rootDir)).toContain("index.html");

      // Traversal & symlink escapes must be blocked
      expect(await resolvePreviewFile("run-42", "../secret.txt", rootDir)).toBeNull();
      expect(await resolvePreviewFile("run-42", "%2e%2e/secret.txt", rootDir)).toBeNull();
      expect(await resolvePreviewFile("../run-42", "index.html", rootDir)).toBeNull();
      expect(await resolvePreviewFile("run-42", "escape.txt", rootDir)).toBeNull();
      expect(await resolvePreviewFile("run-42", "missing.js", rootDir)).toBeNull();

      // Symlinked preview root directory must also be blocked
      await symlink(outsideDir, join(rootDir, "previews", "root-symlink"));
      expect(hasLocalPreview("root-symlink", rootDir)).toBe(false);
      expect(await resolvePreviewFile("root-symlink", "secret.txt", rootDir)).toBeNull();
      expect(await deletePreview("root-symlink", rootDir)).toBe(false);

      // Unsafe IDs and metadata sidecar files must not match hasLocalPreview or deletePreview
      expect(hasLocalPreview("../run-42", rootDir)).toBe(false);
      expect(hasLocalPreview("run-42.meta.json", rootDir)).toBe(false);
      expect(await deletePreview("run-42.meta.json", rootDir)).toBe(false);

      const listed = await listPreviews(rootDir);
      expect(listed).toHaveLength(1);
      expect(listed[0]?.previewId).toBe("run-42");
      expect(listed[0]?.issueRef).toBe("#5");

      expect(await deletePreview("run-42", rootDir)).toBe(true);
      expect(hasLocalPreview("run-42", rootDir)).toBe(false);
    } finally {
      await rm(rootDir, { recursive: true, force: true });
      await rm(buildDir, { recursive: true, force: true });
      await rm(outsideDir, { recursive: true, force: true });
    }
  });

  test("parses previewUrl in telemetry and rejects unsafe URL schemes", () => {
    const raw = [
      JSON.stringify({
        stage: "publish",
        status: "done",
        prUrl: "https://github.com/acme/repo/pull/9",
        previewUrl: "http://127.0.0.1:4820/previews/run-9/",
        ts: "2026-12-03T08:00:00Z",
      }),
      JSON.stringify({
        stage: "publish",
        status: "done",
        prUrl: "javascript:alert(1)",
        previewUrl: "javascript:alert(2)",
        ts: "2026-12-03T08:01:00Z",
      }),
    ].join("\n");

    const telemetry = parseTelemetryJsonl(raw);
    expect(telemetry?.prUrl).toBe("https://github.com/acme/repo/pull/9");
    expect(telemetry?.previewUrl).toBe("http://127.0.0.1:4820/previews/run-9/");
    expect(sanitizePreviewUrl("javascript:alert(1)")).toBeUndefined();
    expect(sanitizePreviewUrl("data:text/html,<h1>x</h1>")).toBeUndefined();
    expect(sanitizePreviewUrl("/previews/run-9/")).toBe("/previews/run-9/");
    expect(sanitizePreviewUrl("/previews/../etc/passwd")).toBeUndefined();
    expect(sanitizePreviewUrl("/previews/%2e%2e/etc/passwd")).toBeUndefined();
  });

  test("detects clarification replies and compiles auto-resume precheck and always-ask gate", () => {
    // Same-author clarification loop (common in personal repos)
    expect(hasClarificationReply([])).toBe(false);
    expect(
      hasClarificationReply([
        { body: `${CLARIFICATION_MARKER}\n1. Which hosting mode?`, author: { login: "owner" } },
      ]),
    ).toBe(false);
    expect(
      hasClarificationReply([
        { body: `${CLARIFICATION_MARKER}\n1. Which hosting mode?`, author: { login: "owner" } },
        { body: "1C please", author: { login: "owner" } },
      ]),
    ).toBe(true);
    // Second clarification round resets until user replies again
    expect(
      hasClarificationReply([
        { body: `${CLARIFICATION_MARKER}\nQ1`, author: { login: "owner" } },
        { body: "A1", author: { login: "owner" } },
        { body: `${CLARIFICATION_MARKER}\nQ2`, author: { login: "owner" } },
      ]),
    ).toBe(false);

    const resumable = findResumableIssues([
      {
        number: 12,
        createdAt: "2026-12-03T09:00:00Z",
        comments: [{ body: `${CLARIFICATION_MARKER}\nWaiting` }],
      },
      {
        number: 9,
        createdAt: "2026-12-03T08:00:00Z",
        comments: [
          { body: `${CLARIFICATION_MARKER}\nQuestion` },
          { body: "Use option C" },
        ],
      },
      {
        number: 5,
        createdAt: "2026-12-03T07:00:00Z",
        comments: [
          { body: `${CLARIFICATION_MARKER}\nQuestion` },
          { body: "Confirmed" },
        ],
      },
    ]);
    expect(resumable.map((i) => i.number)).toEqual([5, 9]);

    // Verify compiled precheck + prompt with autoResumeOnReply + alwaysAskBeforeImplement
    const cfg = createDefaultFactory({
      id: "clarify-demo",
      name: "Clarify Demo",
      orcaSelector: "name:clarify-demo",
      github: "acme/clarify-demo",
    });
    cfg.triage.autoResumeOnReply = true;
    cfg.triage.alwaysAskBeforeImplement = true;

    const compiled = compileFactory(cfg);
    expect(compiled.precheckCommand).toContain("--label factory:needs-info");
    expect(compiled.precheckCommand).toContain(CLARIFICATION_MARKER);
    expect(compiled.prompt).toContain("Always-ask confirmation gate is ENABLED");
    expect(compiled.prompt).toContain(CLARIFICATION_MARKER);
    expect(compiled.prompt).toContain("gh issue view");

    // Disable autoResumeOnReply -> precheck should only watch trigger label
    cfg.triage.autoResumeOnReply = false;
    const manualCompiled = compileFactory(cfg);
    expect(manualCompiled.precheckCommand).not.toContain("factory:needs-info");

    // Execute the actual inline node script against both waiting & replied JSON payloads
    const script = buildNeedsInfoPrecheckNodeScript();
    const waitingRes = Bun.spawnSync(["node", "-e", script], {
      stdin: Buffer.from(
        JSON.stringify([{ number: 5, comments: [{ body: `${CLARIFICATION_MARKER}\nQ?` }] }]),
      ),
    });
    expect(waitingRes.exitCode).toBe(1);

    const repliedRes = Bun.spawnSync(["node", "-e", script], {
      stdin: Buffer.from(
        JSON.stringify([
          {
            number: 5,
            comments: [
              { body: `${CLARIFICATION_MARKER}\nQ?` },
              { body: "1C, 2 both + optional" },
            ],
          },
        ]),
      ),
    });
    expect(repliedRes.exitCode).toBe(0);
  });
});
