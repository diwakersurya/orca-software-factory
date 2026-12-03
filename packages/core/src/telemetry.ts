import { existsSync } from "node:fs";
import { mkdir, readFile, appendFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import { sanitizePreviewUrl } from "./preview.ts";

export const FACTORY_STAGE_IDS = [
  "intake",
  "guardrails",
  "workspace",
  "triage",
  "implement",
  "verify",
  "review",
  "publish",
  "watch_pr",
] as const;

export type FactoryStageId = (typeof FACTORY_STAGE_IDS)[number];

export type StageRunStatus = "pending" | "running" | "done" | "failed" | "skipped";

export interface RunStageEvent {
  stage: FactoryStageId;
  status: Exclude<StageRunStatus, "pending">;
  message?: string;
  issueRef?: string;
  prUrl?: string;
  previewUrl?: string;
  ts: string;
}

export interface StageState {
  status: StageRunStatus;
  message?: string;
  startedAt?: string;
  finishedAt?: string;
}

export interface RunStageTelemetry {
  updatedAt: string;
  currentStage: FactoryStageId | null;
  issueRef?: string;
  prUrl?: string;
  previewUrl?: string;
  stages: Record<FactoryStageId, StageState>;
  events: RunStageEvent[];
}

const VALID_STAGE_SET = new Set<string>(FACTORY_STAGE_IDS);
const VALID_STATUS_SET = new Set<string>(["running", "done", "failed", "skipped"]);

export function sanitizeTelemetryKey(key: string): string {
  return key.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 180);
}

export function getRunsTelemetryDir(rootDir: string = join(homedir(), ".orca-factory")): string {
  return join(rootDir, "runs");
}

export function parseTelemetryJsonl(raw: string): RunStageTelemetry | null {
  const events: RunStageEvent[] = [];
  for (const line of raw.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    try {
      const parsed = JSON.parse(trimmed) as Record<string, unknown>;
      const stage = typeof parsed.stage === "string" ? parsed.stage : "";
      const status = typeof parsed.status === "string" ? parsed.status : "";
      if (!VALID_STAGE_SET.has(stage) || !VALID_STATUS_SET.has(status)) continue;
      events.push({
        stage: stage as FactoryStageId,
        status: status as RunStageEvent["status"],
        message: typeof parsed.message === "string" ? parsed.message : undefined,
        issueRef: typeof parsed.issueRef === "string" ? parsed.issueRef : undefined,
        prUrl: typeof parsed.prUrl === "string" ? sanitizePreviewUrl(parsed.prUrl) : undefined,
        previewUrl:
          typeof parsed.previewUrl === "string" ? sanitizePreviewUrl(parsed.previewUrl) : undefined,
        ts: typeof parsed.ts === "string" ? parsed.ts : new Date().toISOString(),
      });
    } catch {
      // Ignore malformed telemetry lines so partial writes never break UI
    }
  }

  if (events.length === 0) return null;

  const stages = Object.fromEntries(
    FACTORY_STAGE_IDS.map((id) => [id, { status: "pending" as StageRunStatus }]),
  ) as Record<FactoryStageId, StageState>;

  let currentStage: FactoryStageId | null = null;
  let issueRef: string | undefined;
  let prUrl: string | undefined;
  let previewUrl: string | undefined;

  for (const ev of events) {
    const prev = stages[ev.stage];
    const next: StageState = {
      status: ev.status,
      message: ev.message ?? prev.message,
      startedAt: prev.startedAt ?? ev.ts,
      finishedAt: ev.status === "running" ? undefined : ev.ts,
    };
    stages[ev.stage] = next;
    currentStage = ev.stage;
    if (ev.issueRef) issueRef = ev.issueRef;
    if (ev.prUrl) prUrl = ev.prUrl;
    if (ev.previewUrl) previewUrl = ev.previewUrl;
  }

  return {
    updatedAt: events[events.length - 1]!.ts,
    currentStage,
    issueRef,
    prUrl,
    previewUrl,
    stages,
    events,
  };
}

export async function readRunTelemetry(
  key: string,
  rootDir: string = join(homedir(), ".orca-factory"),
): Promise<RunStageTelemetry | null> {
  if (!key.trim()) return null;
  const filePath = join(getRunsTelemetryDir(rootDir), `${sanitizeTelemetryKey(key)}.jsonl`);
  if (!existsSync(filePath)) return null;
  try {
    const raw = await readFile(filePath, "utf8");
    return parseTelemetryJsonl(raw);
  } catch {
    return null;
  }
}

export async function appendRunTelemetryEvent(
  key: string,
  event: RunStageEvent,
  rootDir: string = join(homedir(), ".orca-factory"),
): Promise<void> {
  const dir = getRunsTelemetryDir(rootDir);
  await mkdir(dir, { recursive: true });
  const filePath = join(dir, `${sanitizeTelemetryKey(key)}.jsonl`);
  await appendFile(filePath, `${JSON.stringify(event)}\n`, "utf8");
}
