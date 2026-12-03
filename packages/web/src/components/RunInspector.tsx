import { Badge } from "@astryxdesign/core/Badge";
import { Button } from "@astryxdesign/core/Button";
import { HStack } from "@astryxdesign/core/HStack";
import { Text } from "@astryxdesign/core/Text";
import { VStack } from "@astryxdesign/core/VStack";
import type { FactoryStageId, OrcaRun, StageRunStatus } from "@orca-software-factory/core";
import * as stylex from "@stylexjs/stylex";
import {
  CheckCircle2,
  CircleDashed,
  CircleDot,
  ClipboardCheck,
  Copy,
  ExternalLink,
  FolderOpen,
  GitBranch,
  GitPullRequest,
  Globe,
  Layers,
  Link2,
  Monitor,
  RefreshCw,
  ScrollText,
  Search,
  Terminal,
  Timer,
  XCircle,
} from "lucide-react";
import { useState } from "react";
import { resolveClientUrl } from "../previewUrl.ts";
import { useOpenRunWorktree, useRunTerminal, useRunWorktree } from "../queries.ts";
import { RUN_STAGE_ICONS, STAGE_RUN_STATUS_ICONS } from "./icons.tsx";

const STAGE_META: Array<{ id: FactoryStageId; num: string; label: string }> = [
  { id: "intake", num: "01", label: "Intake" },
  { id: "guardrails", num: "02", label: "Guardrails" },
  { id: "workspace", num: "03", label: "Sandbox" },
  { id: "triage", num: "04", label: "Triage" },
  { id: "implement", num: "05", label: "Implement" },
  { id: "verify", num: "06", label: "Verify" },
  { id: "review", num: "07", label: "Review" },
  { id: "publish", num: "08", label: "Publish" },
  { id: "watch_pr", num: "09", label: "CI Watch" },
];

const s = stylex.create({
  inspector: {
    marginTop: 8,
    padding: 14,
    borderRadius: 10,
    borderWidth: 1,
    borderStyle: "solid",
    borderColor: "var(--factory-border)",
    backgroundColor: "var(--factory-surface)",
  },
  stageGrid: {
    display: "grid",
    gridTemplateColumns: {
      default: "repeat(auto-fit, minmax(110px, 1fr))",
      "@media (min-width: 1024px)": "repeat(9, minmax(0, 1fr))",
    },
    gap: 6,
  },
  stageCard: {
    padding: "6px 8px",
    borderRadius: 8,
    borderWidth: 1,
    borderStyle: "solid",
    borderColor: "var(--factory-border)",
    backgroundColor: "rgba(255, 255, 255, 0.02)",
    minWidth: 0,
  },
  stageCardRunning: {
    borderColor: "var(--factory-accent)",
    backgroundColor: "var(--factory-accent-soft)",
  },
  monoBox: {
    fontFamily: "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace",
    fontSize: 12,
    lineHeight: 1.5,
    padding: 12,
    borderRadius: 8,
    borderWidth: 1,
    borderStyle: "solid",
    borderColor: "var(--factory-border)",
    backgroundColor: "#0c0c0c",
    color: "#e4e4e7",
    overflowX: "auto",
    overflowY: "auto",
    maxHeight: 380,
    whiteSpace: "pre-wrap",
    wordBreak: "break-word",
    margin: 0,
  },
  compactPre: {
    fontFamily: "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace",
    fontSize: 12,
    lineHeight: 1.45,
    padding: 10,
    borderRadius: 8,
    borderWidth: 1,
    borderStyle: "solid",
    borderColor: "var(--factory-border)",
    backgroundColor: "#0c0c0c",
    color: "#d4d4d8",
    overflowX: "auto",
    whiteSpace: "pre-wrap",
    wordBreak: "break-word",
    margin: 0,
  },
  link: {
    color: "var(--factory-accent)",
    textDecoration: "none",
    display: "inline-flex",
    alignItems: "center",
    gap: 4,
    fontSize: 13,
    fontWeight: 500,
  },
  stageNum: {
    fontSize: 11,
    fontWeight: 600,
    color: "var(--factory-muted)",
    flexShrink: 0,
  },
  stageLabel: {
    whiteSpace: "nowrap",
    overflow: "hidden",
    textOverflow: "ellipsis",
    minWidth: 0,
  },
  stageIcon: {
    color: "var(--factory-muted)",
    display: "inline-flex",
    alignItems: "center",
    flexShrink: 0,
  },
  stageIconRunning: {
    color: "var(--factory-accent)",
  },
});

function stageBadgeVariant(status: StageRunStatus): "success" | "warning" | "error" | "info" | "neutral" {
  if (status === "done") return "success";
  if (status === "running") return "info";
  if (status === "failed") return "error";
  if (status === "skipped") return "warning";
  return "neutral";
}

function isRunActive(status: string): boolean {
  const s = status.toLowerCase();
  return s.includes("running") || s.includes("dispatched") || s.includes("pending");
}

export function RunInspector({
  run,
  onNotify,
}: {
  run: OrcaRun;
  onNotify: (msg: string, isError?: boolean) => void;
}) {
  const [screenMode, setScreenMode] = useState(false);
  const active = isRunActive(run.status);

  const terminalQuery = useRunTerminal(run.terminalPtyId, {
    screen: screenMode,
    enabled: Boolean(run.terminalPtyId),
    live: active,
  });

  const worktreeQuery = useRunWorktree(run.workspacePath, Boolean(run.workspacePath));
  const openWorktreeMutation = useOpenRunWorktree();

  const terminalText = terminalQuery.data?.lines.join("\n") ?? "";
  const openWorktreeUrl = run.workspaceId
    ? `${window.location.origin}/open-worktree?id=${encodeURIComponent(run.workspaceId)}`
    : null;
  const prHref = resolveClientUrl(run.telemetry?.prUrl);
  const previewHref = resolveClientUrl(run.previewUrl ?? run.telemetry?.previewUrl);

  const copyPreviewUrl = async () => {
    if (!previewHref) return;
    try {
      await navigator.clipboard.writeText(previewHref);
      onNotify("Copied preview URL to clipboard.");
    } catch {
      onNotify("Could not copy preview URL to clipboard.", true);
    }
  };

  const copyWorktreeUrl = async () => {
    if (!openWorktreeUrl) return;
    try {
      await navigator.clipboard.writeText(openWorktreeUrl);
      onNotify("Copied Open-in-Orca worktree URL.");
    } catch {
      onNotify("Could not copy URL to clipboard.", true);
    }
  };

  const copyLogs = async () => {
    if (!terminalText) return;
    try {
      await navigator.clipboard.writeText(terminalText);
      onNotify("Copied terminal logs to clipboard.");
    } catch {
      onNotify("Could not copy logs to clipboard.", true);
    }
  };

  return (
    <div {...stylex.props(s.inspector)}>
      <VStack gap={4}>
        {/* Stage Progress Strip */}
        <VStack gap={2}>
          <HStack justify="between" align="center" wrap="wrap" gap={2}>
            <HStack gap={2} align="center">
              <Layers size={14} />
              <Text size="sm" weight="semibold">
                Pipeline Stages
              </Text>
              {run.telemetry?.issueRef && (
                <Badge
                  label={`Issue ${run.telemetry.issueRef}`}
                  icon={<CircleDot size={12} />}
                  variant="info"
                />
              )}
              {prHref && (
                <a
                  href={prHref}
                  target="_blank"
                  rel="noreferrer"
                  {...stylex.props(s.link)}
                >
                  <GitPullRequest size={13} /> Open PR <ExternalLink size={12} />
                </a>
              )}
              {previewHref && (
                <HStack gap={1} align="center">
                  <a
                    href={previewHref}
                    target="_blank"
                    rel="noreferrer"
                    {...stylex.props(s.link)}
                  >
                    <Globe size={13} /> Open Preview <ExternalLink size={12} />
                  </a>
                  <Button
                    label="Copy Preview"
                    icon={<Copy size={12} />}
                    size="sm"
                    variant="ghost"
                    onClick={copyPreviewUrl}
                  />
                </HStack>
              )}
            </HStack>
            {!run.telemetry && (
              <Text size="sm" color="secondary">
                No per-stage checkpoints recorded for this run (re-apply factory to enable live stage checkpoints).
              </Text>
            )}
          </HStack>

          <div {...stylex.props(s.stageGrid)}>
            {STAGE_META.map((stage) => {
              const state = run.telemetry?.stages[stage.id];
              const status: StageRunStatus = state?.status ?? "pending";
              const StageIcon = RUN_STAGE_ICONS[stage.id];
              const StatusIcon = STAGE_RUN_STATUS_ICONS[status];
              return (
                <div
                  key={stage.id}
                  {...stylex.props(
                    s.stageCard,
                    status === "running" && s.stageCardRunning,
                  )}
                  title={state?.message || stage.label}
                >
                  <VStack gap={1}>
                    <HStack justify="between" align="center" gap={1}>
                      <span
                        {...stylex.props(
                          s.stageIcon,
                          status === "running" && s.stageIconRunning,
                        )}
                      >
                        <StageIcon size={13} />
                      </span>
                      <span {...stylex.props(s.stageNum)}>{stage.num}</span>
                    </HStack>
                    <Text size="sm" weight="semibold" xstyle={s.stageLabel}>
                      {stage.label}
                    </Text>
                    <Badge
                      label={status}
                      icon={<StatusIcon size={11} />}
                      variant={stageBadgeVariant(status)}
                    />
                  </VStack>
                </div>
              );
            })}
          </div>
        </VStack>

        {/* Summary & Errors */}
        {(run.summary || run.error) && (
          <VStack gap={1}>
            <HStack gap={1} align="center">
              <ClipboardCheck size={14} />
              <Text size="sm" weight="semibold">
                Run Outcome
              </Text>
            </HStack>
            {run.summary && <Text size="sm">{run.summary}</Text>}
            {run.error && (
              <HStack gap={2} align="center">
                <Badge label="Error" icon={<XCircle size={12} />} variant="error" />
                <Text size="sm" color="primary">
                  {run.error}
                </Text>
              </HStack>
            )}
          </VStack>
        )}

        {/* Precheck Diagnostics */}
        {run.precheckResult && (
          <VStack gap={2}>
            <HStack gap={2} align="center" wrap="wrap">
              <Search size={14} />
              <Text size="sm" weight="semibold">
                Precheck Result
              </Text>
              <Badge
                label={`exit ${run.precheckResult.exitCode ?? "?"}`}
                icon={
                  run.precheckResult.exitCode === 0 ? (
                    <CheckCircle2 size={12} />
                  ) : (
                    <CircleDashed size={12} />
                  )
                }
                variant={run.precheckResult.exitCode === 0 ? "success" : "neutral"}
              />
              <HStack gap={1} align="center">
                <Timer size={12} />
                <Text size="sm" color="secondary">
                  {run.precheckResult.durationMs}ms
                </Text>
              </HStack>
            </HStack>
            <pre {...stylex.props(s.compactPre)}>{run.precheckResult.command}</pre>
            {(run.precheckResult.stdout || run.precheckResult.stderr) && (
              <pre {...stylex.props(s.compactPre)}>
                {[run.precheckResult.stdout, run.precheckResult.stderr].filter(Boolean).join("\n")}
              </pre>
            )}
          </VStack>
        )}

        {/* Worktree & Git Context */}
        {(run.workspacePath || run.workspaceId) && (
          <VStack gap={2}>
            <HStack justify="between" align="center" wrap="wrap" gap={2}>
              <HStack gap={2} align="center" wrap="wrap">
                <GitBranch size={14} />
                <Text size="sm" weight="semibold">
                  Worktree & Git State
                </Text>
                {worktreeQuery.data?.branch && (
                  <Badge label={worktreeQuery.data.branch} variant="info" />
                )}
                {worktreeQuery.data?.headCommit && (
                  <Badge label={worktreeQuery.data.headCommit} variant="neutral" />
                )}
                {worktreeQuery.data && !worktreeQuery.data.exists && (
                  <Badge label="Cleaned up" variant="neutral" />
                )}
              </HStack>
              {run.workspaceId && (
                <HStack gap={2} align="center">
                  <Button
                    label="Copy Worktree URL"
                    icon={<Link2 size={13} />}
                    size="sm"
                    variant="ghost"
                    onClick={copyWorktreeUrl}
                  />
                  <Button
                    label="Open in Orca"
                    icon={<FolderOpen size={13} />}
                    size="sm"
                    variant="secondary"
                    isDisabled={worktreeQuery.data?.exists === false}
                    isLoading={openWorktreeMutation.isPending}
                    onClick={() =>
                      openWorktreeMutation.mutate(run.workspaceId!, {
                        onSuccess: () => onNotify("Opened worktree in Orca."),
                        onError: (e) => onNotify(e.message, true),
                      })
                    }
                  />
                </HStack>
              )}
            </HStack>
            {run.workspacePath && (
              <Text size="sm" color="secondary">
                {run.workspacePath}
              </Text>
            )}
            {worktreeQuery.data?.headMessage && (
              <Text size="sm" color="secondary">
                HEAD: {worktreeQuery.data.headMessage}
              </Text>
            )}
            {worktreeQuery.data?.diffStat && (
              <pre {...stylex.props(s.compactPre)}>{worktreeQuery.data.diffStat}</pre>
            )}
          </VStack>
        )}

        {/* Live Terminal Logs */}
        {run.terminalPtyId && (
          <VStack gap={2}>
            <HStack justify="between" align="center" wrap="wrap" gap={2}>
              <HStack gap={2} align="center">
                <Terminal size={14} />
                <Text size="sm" weight="semibold">
                  Orca Terminal Output
                </Text>
                {terminalQuery.data?.status && (
                  <Badge
                    label={terminalQuery.data.status}
                    variant={terminalQuery.data.status === "running" ? "info" : "neutral"}
                  />
                )}
                {active && (
                  <Text size="sm" color="secondary">
                    Auto-refreshing every 2.5s
                  </Text>
                )}
              </HStack>
              <HStack gap={2} align="center">
                <Button
                  label={screenMode ? "Stream Log" : "Rendered Screen"}
                  icon={screenMode ? <ScrollText size={13} /> : <Monitor size={13} />}
                  size="sm"
                  variant="ghost"
                  onClick={() => setScreenMode((v) => !v)}
                />
                <Button
                  label="Copy"
                  icon={<Copy size={13} />}
                  size="sm"
                  variant="ghost"
                  isDisabled={!terminalText}
                  onClick={copyLogs}
                />
                <Button
                  label="Refresh"
                  icon={<RefreshCw size={13} />}
                  size="sm"
                  variant="secondary"
                  isLoading={terminalQuery.isFetching}
                  onClick={() => terminalQuery.refetch()}
                />
              </HStack>
            </HStack>

            {terminalQuery.isLoading ? (
              <Text size="sm" color="secondary">
                Loading terminal output from Orca…
              </Text>
            ) : terminalQuery.isError ? (
              <HStack gap={2} align="center">
                <Badge label="Error" variant="error" />
                <Text size="sm" color="secondary">
                  {terminalQuery.error instanceof Error
                    ? terminalQuery.error.message
                    : "Unable to read Orca terminal"}
                </Text>
              </HStack>
            ) : terminalText ? (
              <pre {...stylex.props(s.monoBox)}>{terminalText}</pre>
            ) : (
              <Text size="sm" color="secondary">
                No terminal output captured yet.
              </Text>
            )}
          </VStack>
        )}
      </VStack>
    </div>
  );
}
