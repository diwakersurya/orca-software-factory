import { describe, expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  BUILTIN_BLUEPRINTS,
  FactoryStore,
  compileFactory,
  createDefaultFactory,
  parseGitHubRemote,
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
});
