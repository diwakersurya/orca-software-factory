#!/usr/bin/env bun
import { existsSync } from "node:fs";
import {
  FactoryStore,
  GhAdapter,
  OrcaAdapter,
  compileFactory,
  deletePreview,
  factoryConfigSchema,
  hasLocalPreview,
  isSafePreviewId,
  listPreviews,
  readRunTelemetry,
  resolvePreviewFile,
  runDoctor,
  sanitizePreviewId,
} from "@orca-software-factory/core";
import app from "../../web/src/index.html";

const store = new FactoryStore();
const orca = new OrcaAdapter();
const gh = new GhAdapter();

const portArgIdx = process.argv.indexOf("--port");
const port = portArgIdx !== -1 ? Number(process.argv[portArgIdx + 1]) || 4820 : 4820;
const host = "127.0.0.1";

function json(data: unknown, status = 200): Response {
  return Response.json(data, { status });
}

function errorResponse(err: unknown, fallbackStatus = 400): Response {
  const message = err instanceof Error ? err.message : String(err);
  return json({ error: message }, fallbackStatus);
}

async function readJsonBody(req: Request): Promise<unknown> {
  try {
    return await req.json();
  } catch {
    throw new Error("Invalid JSON request body");
  }
}

async function detectTailnet(): Promise<{ name: string; bin: string } | { problem: string }> {
  const inApp = "/Applications/Tailscale.app/Contents/MacOS/Tailscale";
  const bin = Bun.which("tailscale") ? "tailscale" : existsSync(inApp) ? inApp : null;
  if (!bin) {
    return {
      problem:
        "Tailscale is not installed on this computer. Install it from https://tailscale.com/download and sign in.",
    };
  }
  const res = await Bun.$`${bin} status --json`.quiet().nothrow();
  try {
    const status = JSON.parse(res.stdout.toString());
    const name = (status.Self?.DNSName as string | undefined)?.replace(/\.$/, "");
    if (status.BackendState !== "Running") {
      return { problem: "Tailscale is switched off. Turn it on and sign in, then retry." };
    }
    if (name) return { name, bin };
  } catch {}
  return { problem: "Tailscale is not signed in. Open Tailscale and sign in, then retry." };
}

let tailnetBanner = "";
if (process.argv.includes("--tailnet")) {
  const ts = await detectTailnet();
  if ("problem" in ts) {
    console.error(ts.problem);
    process.exit(1);
  }
  tailnetBanner = `\nTailnet URL: https://${ts.name}/\n  Enable once: ${ts.bin} serve --bg ${port}\n  Disable:     ${ts.bin} serve reset`;
}

const manifestJson = JSON.stringify({
  name: "Orca Software Factory",
  short_name: "Orca Factory",
  start_url: "/",
  display: "standalone",
  background_color: "#121212",
  theme_color: "#121212",
});

const server = Bun.serve({
  port,
  hostname: host,
  routes: {
    "/": app,
    "/manifest.webmanifest": () =>
      new Response(manifestJson, {
        headers: { "Content-Type": "application/manifest+json" },
      }),

    "/api/doctor": {
      GET: async () => {
        const checks = await runDoctor();
        return json({ checks });
      },
    },

    "/api/discovery": {
      GET: async () => {
        const [reposRes, agentsRes, jiraRes] = await Promise.all([
          orca.listRepos(),
          orca.listInstalledAgents(),
          orca.listJiraConnections(),
        ]);
        return json({
          repos: reposRes.repos,
          agents: agentsRes.agents,
          jiraConnections: jiraRes.connections,
          errors: {
            repos: reposRes.error ?? null,
            agents: agentsRes.error ?? null,
            jira: jiraRes.error ?? null,
          },
        });
      },
    },

    "/api/github/labels": {
      GET: async (req) => {
        const url = new URL(req.url);
        const repo = url.searchParams.get("repo") ?? "";
        const res = await gh.listLabels(repo);
        return json(res);
      },
    },

    "/api/blueprints": {
      GET: async () => {
        const blueprints = await store.listBlueprints();
        return json({ blueprints });
      },
      POST: async (req) => {
        try {
          const body = (await readJsonBody(req)) as Record<string, unknown>;
          if (!body.id || !body.name || !body.config) {
            return json({ error: "Blueprint requires id, name, and config" }, 400);
          }
          const saved = await store.saveCustomBlueprint(body as never);
          return json({ blueprint: saved }, 201);
        } catch (err) {
          return errorResponse(err);
        }
      },
    },

    "/api/factories": {
      GET: async () => {
        const factories = await store.listFactories();
        return json({ factories });
      },
      POST: async (req) => {
        try {
          const body = await readJsonBody(req);
          const record = await store.saveFactory(body);
          return json({ factory: record }, 201);
        } catch (err) {
          return errorResponse(err);
        }
      },
    },

    "/api/factories/import": {
      POST: async (req) => {
        try {
          const body = (await readJsonBody(req)) as { repoPath?: string };
          if (!body.repoPath) return json({ error: "repoPath is required" }, 400);
          const record = await store.importFromRepo(body.repoPath);
          return json({ factory: record }, 201);
        } catch (err) {
          return errorResponse(err);
        }
      },
    },

    "/api/preview": {
      POST: async (req) => {
        try {
          const body = await readJsonBody(req);
          const config = factoryConfigSchema.parse(body);
          const compiled = compileFactory(config);
          return json({
            automationName: compiled.automationName,
            precheckCommand: compiled.precheckCommand,
            prompt: compiled.prompt,
            shellPreview: compiled.shellPreview,
            warnings: compiled.warnings,
          });
        } catch (err) {
          return errorResponse(err);
        }
      },
    },

    "/api/factories/:id": {
      GET: async (req) => {
        const id = req.params.id;
        const record = await store.getFactory(id);
        if (!record) return json({ error: `Factory '${id}' not found` }, 404);
        const compiled = compileFactory(record.config);
        return json({
          factory: record,
          compiled: {
            automationName: compiled.automationName,
            precheckCommand: compiled.precheckCommand,
            prompt: compiled.prompt,
            shellPreview: compiled.shellPreview,
            warnings: compiled.warnings,
          },
        });
      },
      DELETE: async (req) => {
        const id = req.params.id;
        const record = await store.getFactory(id);
        if (!record) return json({ error: `Factory '${id}' not found` }, 404);
        const url = new URL(req.url);
        const removeFromOrca = url.searchParams.get("removeFromOrca") !== "false";
        if (removeFromOrca && record.sync.orcaAutomationId) {
          await orca.removeAutomation(record.sync.orcaAutomationId);
        }
        await store.deleteFactory(id);
        return json({ ok: true });
      },
    },

    "/api/factories/:id/apply": {
      POST: async (req) => {
        const id = req.params.id;
        const record = await store.getFactory(id);
        if (!record) return json({ error: `Factory '${id}' not found` }, 404);
        const res = await orca.applyFactory(record.config, record.sync.orcaAutomationId);
        if (!res.ok) {
          return json({ error: res.error || "Failed to apply factory to Orca" }, 502);
        }
        await store.recordSync(record.config.id, record.config, res.automationId);
        const updated = await store.getFactory(id);
        return json({ factory: updated, automationId: res.automationId });
      },
    },

    "/api/factories/:id/run": {
      POST: async (req) => {
        const id = req.params.id;
        const record = await store.getFactory(id);
        if (!record) return json({ error: `Factory '${id}' not found` }, 404);
        if (!record.sync.orcaAutomationId) {
          return json({ error: "Deploy this factory to Orca first before running it" }, 400);
        }
        const res = await orca.runNow(record.sync.orcaAutomationId);
        if (!res.ok) return json({ error: res.error }, 502);
        return json({ ok: true });
      },
    },

    "/api/factories/:id/toggle": {
      POST: async (req) => {
        try {
          const id = req.params.id;
          const record = await store.getFactory(id);
          if (!record) return json({ error: `Factory '${id}' not found` }, 404);
          const body = (await readJsonBody(req)) as { enabled?: boolean };
          const enabled = typeof body.enabled === "boolean" ? body.enabled : !record.config.enabled;
          const nextConfig = { ...record.config, enabled };
          await store.saveFactory(nextConfig);
          if (record.sync.orcaAutomationId) {
            const res = await orca.setEnabled(record.sync.orcaAutomationId, enabled);
            if (res.ok) {
              await store.recordSync(id, nextConfig, record.sync.orcaAutomationId);
            }
          }
          const updated = await store.getFactory(id);
          return json({ factory: updated });
        } catch (err) {
          return errorResponse(err);
        }
      },
    },

    "/api/factories/:id/export": {
      POST: async (req) => {
        try {
          const id = req.params.id;
          const exported = await store.exportToRepo(id);
          const updated = await store.getFactory(id);
          return json({ path: exported.path, factory: updated });
        } catch (err) {
          return errorResponse(err);
        }
      },
    },

    "/api/runs": {
      GET: async () => {
        const factories = await store.listFactories();
        const deployed = factories.filter((f) => Boolean(f.sync.orcaAutomationId));
        const results = await Promise.all(
          deployed.map(async (f) => {
            const res = await orca.listRuns(f.sync.orcaAutomationId!);
            const enrichedRuns = await Promise.all(
              res.runs.map(async (run) => {
                const telemetryKey = run.workspaceDisplayName || run.id;
                const telemetry = telemetryKey
                  ? await readRunTelemetry(telemetryKey, store.rootDir)
                  : null;
                const safePreviewId = telemetryKey ? sanitizePreviewId(telemetryKey) : "";
                const previewUrl =
                  telemetry?.previewUrl ??
                  (safePreviewId && hasLocalPreview(safePreviewId, store.rootDir)
                    ? `/previews/${safePreviewId}/`
                    : undefined);
                return { ...run, telemetry, previewUrl };
              }),
            );
            return {
              factoryId: f.config.id,
              factoryName: f.config.name,
              automationId: f.sync.orcaAutomationId!,
              runs: enrichedRuns,
              error: res.error ?? null,
            };
          }),
        );
        return json({ groups: results });
      },
    },

    "/api/runs/terminal": {
      GET: async (req) => {
        const url = new URL(req.url);
        const handle = url.searchParams.get("handle")?.trim() ?? "";
        if (!handle) return json({ error: "handle query param is required" }, 400);
        const screen = url.searchParams.get("screen") === "true";
        const cursorRaw = url.searchParams.get("cursor");
        const limitRaw = url.searchParams.get("limit");
        const cursor = cursorRaw !== null && cursorRaw !== "" ? Number(cursorRaw) : undefined;
        const limit = limitRaw !== null && limitRaw !== "" ? Number(limitRaw) : 200;
        const result = await orca.readTerminal(handle, {
          screen,
          cursor: typeof cursor === "number" && Number.isFinite(cursor) ? cursor : undefined,
          limit: Number.isFinite(limit) ? Math.min(Math.max(limit, 20), 1000) : 200,
        });
        return json(result, result.ok ? 200 : 502);
      },
    },

    "/api/runs/worktree": {
      GET: async (req) => {
        const url = new URL(req.url);
        const path = url.searchParams.get("path")?.trim() ?? "";
        if (!path) return json({ error: "path query param is required" }, 400);
        const status = await orca.inspectWorktreeGit(path);
        return json(status);
      },
    },

    "/api/runs/open-worktree": {
      POST: async (req) => {
        try {
          const body = (await readJsonBody(req)) as { workspaceId?: string };
          if (!body.workspaceId?.trim()) {
            return json({ error: "workspaceId is required" }, 400);
          }
          const res = await orca.activateWorktree(body.workspaceId.trim());
          if (!res.ok) return json({ error: res.error }, 502);
          return json({ ok: true });
        } catch (err) {
          return errorResponse(err);
        }
      },
    },

    "/open-worktree": {
      GET: async (req) => {
        const url = new URL(req.url);
        const id = url.searchParams.get("id")?.trim() ?? "";
        if (!id) {
          return new Response("Missing ?id=<workspaceId> parameter", { status: 400 });
        }
        const res = await orca.activateWorktree(id);
        if (!res.ok) {
          return new Response(`Could not open worktree in Orca: ${res.error ?? "unknown error"}`, {
            status: 502,
          });
        }
        return Response.redirect(new URL("/", req.url).toString(), 302);
      },
    },

    "/api/runs/cancel": {
      POST: async (req) => {
        try {
          const body = (await readJsonBody(req)) as { automationId?: string; runId?: string };
          if (!body.automationId || !body.runId) {
            return json({ error: "automationId and runId are required" }, 400);
          }
          const res = await orca.cancelRun(body.automationId, body.runId);
          if (!res.ok) return json({ error: res.error }, 502);
          return json({ ok: true });
        } catch (err) {
          return errorResponse(err);
        }
      },
    },

    "/api/previews": {
      GET: async () => {
        const previews = await listPreviews(store.rootDir);
        return json({
          previews: previews.map((p) => ({
            ...p,
            url: `/previews/${p.previewId}/`,
          })),
        });
      },
    },

    "/api/previews/:id": {
      DELETE: async (req) => {
        const id = req.params.id;
        if (!isSafePreviewId(id)) {
          return json({ error: "Invalid preview ID" }, 400);
        }
        const removed = await deletePreview(id, store.rootDir);
        if (!removed) return json({ error: `Preview '${id}' not found` }, 404);
        return json({ ok: true });
      },
    },
  },
  async fetch(req) {
    const url = new URL(req.url);
    if ((req.method === "GET" || req.method === "HEAD") && url.pathname.startsWith("/previews/")) {
      const rest = url.pathname.slice("/previews/".length);
      const slashIdx = rest.indexOf("/");
      if (slashIdx === -1) {
        const id = rest;
        if (!isSafePreviewId(id) || !hasLocalPreview(id, store.rootDir)) {
          return new Response("Preview not found", { status: 404 });
        }
        return new Response(null, {
          status: 302,
          headers: { Location: `/previews/${encodeURIComponent(id)}/` },
        });
      }
      const id = rest.slice(0, slashIdx);
      const subpath = rest.slice(slashIdx + 1);
      const filePath = await resolvePreviewFile(id, subpath, store.rootDir);
      if (!filePath) {
        return new Response("Preview file not found", { status: 404 });
      }
      return new Response(Bun.file(filePath), {
        headers: {
          "Cache-Control": "no-store",
          "X-Content-Type-Options": "nosniff",
        },
      });
    }
    return new Response("Not Found", { status: 404 });
  },
  development: process.argv.includes("--dev")
    ? { hmr: true, console: true }
    : false,
});

console.log(`Orca Software Factory running at http://${server.hostname}:${server.port}${tailnetBanner}`);
