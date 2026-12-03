import { Badge } from "@astryxdesign/core/Badge";
import { Button } from "@astryxdesign/core/Button";
import { Card } from "@astryxdesign/core/Card";
import { EmptyState } from "@astryxdesign/core/EmptyState";
import { HStack } from "@astryxdesign/core/HStack";
import { Heading } from "@astryxdesign/core/Heading";
import { Switch } from "@astryxdesign/core/Switch";
import { Text } from "@astryxdesign/core/Text";
import { VStack } from "@astryxdesign/core/VStack";
import type { OrcaRun } from "@orca-software-factory/core";
import * as stylex from "@stylexjs/stylex";
import {
  Activity,
  Bot,
  ChevronDown,
  ChevronRight,
  Clock,
  ExternalLink,
  Factory,
  FolderOpen,
  Globe,
  RefreshCw,
  SkipForward,
  Square,
  Timer,
  Zap,
} from "lucide-react";
import { useState } from "react";
import type { RunGroup } from "../api.ts";
import { resolveClientUrl } from "../previewUrl.ts";
import { useCancelRun, useOpenRunWorktree } from "../queries.ts";
import { RunInspector } from "./RunInspector.tsx";
import { IconBadge, RUN_STAGE_ICONS, getRunStatusIcon } from "./icons.tsx";

const s = stylex.create({
  runItem: {
    padding: "10px 12px",
    borderRadius: 10,
    borderWidth: 1,
    borderStyle: "solid",
    borderColor: "var(--factory-border)",
    backgroundColor: "rgba(255, 255, 255, 0.015)",
  },
  summaryLine: {
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
    maxWidth: 560,
  },
  previewLink: {
    color: "var(--factory-accent)",
    textDecoration: "none",
    display: "inline-flex",
    alignItems: "center",
    gap: 4,
    fontSize: 13,
    fontWeight: 500,
    padding: "4px 8px",
    borderRadius: 6,
    backgroundColor: "var(--factory-accent-soft)",
  },
});

function runBadgeVariant(status: string): "success" | "warning" | "error" | "info" | "neutral" {
  const lower = status.toLowerCase();
  if (lower.includes("success") || lower.includes("done") || lower.includes("completed")) {
    return "success";
  }
  if (lower.includes("running") || lower.includes("pending") || lower.includes("dispatched")) {
    return "info";
  }
  if (lower.includes("skip")) return "neutral";
  if (lower.includes("fail") || lower.includes("error")) return "error";
  return "warning";
}

function isSkippedPrecheck(run: OrcaRun): boolean {
  return run.status.toLowerCase().includes("skipped_precheck");
}

function formatDuration(startedAt?: string, finishedAt?: string): string | null {
  if (!startedAt || !finishedAt) return null;
  const ms = new Date(finishedAt).getTime() - new Date(startedAt).getTime();
  if (!Number.isFinite(ms) || ms < 0) return null;
  if (ms < 1000) return `${ms}ms`;
  const secs = Math.round(ms / 1000);
  if (secs < 60) return `${secs}s`;
  const mins = Math.floor(secs / 60);
  const rem = secs % 60;
  return `${mins}m ${rem}s`;
}

export function RunsView({
  groups,
  isFetching,
  onRefresh,
  onNotify,
}: {
  groups: RunGroup[];
  isFetching: boolean;
  onRefresh: () => void;
  onNotify: (msg: string, isError?: boolean) => void;
}) {
  const cancelMutation = useCancelRun();
  const openWorktreeMutation = useOpenRunWorktree();
  const [showSkipped, setShowSkipped] = useState(false);
  const [expandedRunId, setExpandedRunId] = useState<string | null>(null);

  return (
    <VStack gap={4}>
      <HStack justify="between" align="center" wrap="wrap" gap={3}>
        <HStack gap={3} align="center">
          <IconBadge icon={Activity} />
          <VStack gap={0}>
            <Heading level={2}>Factory Runs</Heading>
            <Text size="sm" color="secondary">
              Live stage progress, Orca terminal logs, and worktree state across deployed factories.
            </Text>
          </VStack>
        </HStack>
        <HStack gap={3} align="center">
          <Switch
            label="Show skipped prechecks"
            labelIcon={<SkipForward size={14} />}
            value={showSkipped}
            onChange={(checked) => setShowSkipped(checked)}
          />
          <Button
            label="Refresh"
            icon={<RefreshCw size={15} />}
            variant="secondary"
            isLoading={isFetching}
            onClick={onRefresh}
          />
        </HStack>
      </HStack>

      {groups.length === 0 ? (
        <Card padding={6}>
          <EmptyState
            icon={<Activity size={32} />}
            title="No deployed factories yet"
            description="Apply a factory to Orca from the Fleet tab to see its live runs, stage progress, and terminal logs here."
          />
        </Card>
      ) : (
        <VStack gap={3}>
          {groups.map((g) => {
            const skippedCount = g.runs.filter(isSkippedPrecheck).length;
            const visibleRuns = showSkipped ? g.runs : g.runs.filter((r) => !isSkippedPrecheck(r));

            return (
              <Card key={g.factoryId} padding={4}>
                <VStack gap={3}>
                  <HStack justify="between" align="center" wrap="wrap" gap={2}>
                    <HStack gap={2} align="center">
                      <IconBadge icon={Factory} size="sm" />
                      <Heading level={3}>{g.factoryName}</Heading>
                      {!showSkipped && skippedCount > 0 && (
                        <Badge
                          label={`${skippedCount} skipped hidden`}
                          icon={<SkipForward size={12} />}
                          variant="neutral"
                        />
                      )}
                    </HStack>
                    <Badge
                      label={`Automation: ${g.automationId}`}
                      icon={<Bot size={12} />}
                      variant="neutral"
                    />
                  </HStack>

                  {g.error ? (
                    <Text size="sm" color="secondary">
                      {g.error}
                    </Text>
                  ) : visibleRuns.length === 0 ? (
                    <Text size="sm" color="secondary">
                      {skippedCount > 0
                        ? `No active runs yet (${skippedCount} skipped precheck polls hidden).`
                        : "No runs recorded yet."}
                    </Text>
                  ) : (
                    <VStack gap={2}>
                      {visibleRuns.map((run) => {
                        const expanded = expandedRunId === run.id;
                        const duration = formatDuration(run.startedAt, run.finishedAt);
                        const canCancel =
                          run.status.toLowerCase().includes("running") ||
                          run.status.toLowerCase().includes("dispatched");
                        const RunStatusIcon = getRunStatusIcon(run.status);
                        const CurrentStageIcon = run.telemetry?.currentStage
                          ? RUN_STAGE_ICONS[run.telemetry.currentStage]
                          : null;
                        const previewHref = resolveClientUrl(
                          run.previewUrl ?? run.telemetry?.previewUrl,
                        );

                        return (
                          <div key={run.id} {...stylex.props(s.runItem)}>
                            <VStack gap={2}>
                              <HStack justify="between" align="center" wrap="wrap" gap={2}>
                                <HStack gap={2} align="center" wrap="wrap">
                                  <Badge
                                    label={run.status}
                                    icon={<RunStatusIcon size={12} />}
                                    variant={runBadgeVariant(run.status)}
                                  />
                                  <Text size="sm" weight="semibold">
                                    {run.runNumber ? `Run #${run.runNumber}` : run.id.slice(0, 8)}
                                  </Text>
                                  {run.trigger && (
                                    <Badge
                                      label={run.trigger}
                                      icon={<Zap size={11} />}
                                      variant="neutral"
                                    />
                                  )}
                                  {run.telemetry?.currentStage && CurrentStageIcon && (
                                    <Badge
                                      label={`Stage: ${run.telemetry.currentStage}`}
                                      icon={<CurrentStageIcon size={12} />}
                                      variant="info"
                                    />
                                  )}
                                  {run.startedAt && (
                                    <HStack gap={1} align="center">
                                      <Clock size={12} />
                                      <Text size="sm" color="secondary">
                                        {new Date(run.startedAt).toLocaleString()}
                                      </Text>
                                    </HStack>
                                  )}
                                  {duration && (
                                    <HStack gap={1} align="center">
                                      <Timer size={12} />
                                      <Text size="sm" color="secondary">
                                        {duration}
                                      </Text>
                                    </HStack>
                                  )}
                                </HStack>

                                <HStack gap={2} align="center">
                                  {previewHref && (
                                    <a
                                      href={previewHref}
                                      target="_blank"
                                      rel="noreferrer"
                                      {...stylex.props(s.previewLink)}
                                    >
                                      <Globe size={13} /> Preview <ExternalLink size={11} />
                                    </a>
                                  )}
                                  {run.workspaceId && (
                                    <Button
                                      label="Open in Orca"
                                      icon={<FolderOpen size={13} />}
                                      variant="ghost"
                                      size="sm"
                                      isLoading={openWorktreeMutation.isPending}
                                      onClick={() =>
                                        openWorktreeMutation.mutate(run.workspaceId!, {
                                          onSuccess: () => onNotify("Opened worktree in Orca."),
                                          onError: (e) => onNotify(e.message, true),
                                        })
                                      }
                                    />
                                  )}
                                  {canCancel && (
                                    <Button
                                      label="Cancel"
                                      icon={<Square size={13} />}
                                      variant="ghost"
                                      size="sm"
                                      isLoading={cancelMutation.isPending}
                                      onClick={() =>
                                        cancelMutation.mutate(
                                          { automationId: g.automationId, runId: run.id },
                                          {
                                            onSuccess: () => onNotify("Cancelled run."),
                                            onError: (e) => onNotify(e.message, true),
                                          },
                                        )
                                      }
                                    />
                                  )}
                                  <Button
                                    label={expanded ? "Hide Inspector" : "Inspect"}
                                    icon={
                                      expanded ? (
                                        <ChevronDown size={14} />
                                      ) : (
                                        <ChevronRight size={14} />
                                      )
                                    }
                                    variant={expanded ? "secondary" : "ghost"}
                                    size="sm"
                                    onClick={() =>
                                      setExpandedRunId((prev) => (prev === run.id ? null : run.id))
                                    }
                                  />
                                </HStack>
                              </HStack>

                              {!expanded && (run.summary || run.error) && (
                                <div {...stylex.props(s.summaryLine)}>
                                  <Text size="sm" color={run.error ? "primary" : "secondary"}>
                                    {run.error || run.summary}
                                  </Text>
                                </div>
                              )}

                              {expanded && <RunInspector run={run} onNotify={onNotify} />}
                            </VStack>
                          </div>
                        );
                      })}
                    </VStack>
                  )}
                </VStack>
              </Card>
            );
          })}
        </VStack>
      )}
    </VStack>
  );
}
