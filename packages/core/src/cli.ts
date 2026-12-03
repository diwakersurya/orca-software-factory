#!/usr/bin/env bun
import { OrcaAdapter } from "./adapters.ts";
import { compileFactory } from "./compiler.ts";
import { runDoctor } from "./doctor.ts";
import { publishStaticPreview } from "./preview.ts";
import { FactoryStore } from "./store.ts";

const [command, arg, ...restArgs] = process.argv.slice(2);
const store = new FactoryStore();
const orca = new OrcaAdapter();

async function main() {
  switch (command) {
    case "doctor": {
      const checks = await runDoctor();
      for (const c of checks) {
        const icon = c.status === "ok" ? "OK  " : c.status === "warn" ? "WARN" : "FAIL";
        console.log(`[${icon}] ${c.label}: ${c.detail}`);
        if (c.fixCommand) console.log(`       Fix: ${c.fixCommand}`);
      }
      break;
    }
    case "list": {
      const factories = await store.listFactories();
      if (factories.length === 0) {
        console.log("No factories configured yet. Start the UI with: bun run serve");
        return;
      }
      for (const f of factories) {
        console.log(
          `- ${f.config.id} (${f.config.name}) [${f.status}] source=${f.config.intake.source} tier=${f.config.workspace.isolationTier}`,
        );
      }
      break;
    }
    case "preview": {
      if (!arg) {
        console.error("Usage: bun run cli preview <factory-id>");
        process.exit(1);
      }
      const record = await store.getFactory(arg);
      if (!record) {
        console.error(`Factory '${arg}' not found`);
        process.exit(1);
      }
      const compiled = compileFactory(record.config);
      console.log(compiled.shellPreview);
      if (compiled.warnings.length > 0) {
        console.log("\nWarnings:");
        for (const w of compiled.warnings) console.log(`- ${w}`);
      }
      break;
    }
    case "apply": {
      if (!arg) {
        console.error("Usage: bun run cli apply <factory-id>");
        process.exit(1);
      }
      const record = await store.getFactory(arg);
      if (!record) {
        console.error(`Factory '${arg}' not found`);
        process.exit(1);
      }
      const res = await orca.applyFactory(record.config, record.sync.orcaAutomationId);
      if (!res.ok) {
        console.error(`Failed: ${res.error}`);
        process.exit(1);
      }
      await store.recordSync(record.config.id, record.config, res.automationId);
      console.log(`Applied factory '${arg}' -> Orca automation ${res.automationId}`);
      break;
    }
    case "publish-preview": {
      const idIdx = restArgs.indexOf("--id");
      const baseUrlIdx = restArgs.indexOf("--base-url");
      const previewId = idIdx !== -1 ? restArgs[idIdx + 1] : undefined;
      const baseUrl = baseUrlIdx !== -1 ? restArgs[baseUrlIdx + 1] : undefined;
      if (!arg || !previewId) {
        console.error(
          "Usage: bun run cli publish-preview <output-dir> --id <preview-id> [--base-url http://127.0.0.1:4820]",
        );
        process.exit(1);
      }
      const published = await publishStaticPreview({
        sourceDir: arg,
        previewId,
        baseUrl,
      });
      console.log(published.url);
      break;
    }
    default: {
      console.log(
        [
          "orca-software-factory CLI",
          "",
          "Commands:",
          "  doctor               Check Orca, installed agents, gh, Jira, and Docker",
          "  list                 List configured repo factories",
          "  preview <id>         Show compiled Orca automation command",
          "  apply <id>           Deploy/update factory in Orca",
          "  publish-preview <dir> --id <run-id>  Publish a local static preview snapshot",
        ].join("\n"),
      );
    }
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
});
