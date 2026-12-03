import { Badge } from "@astryxdesign/core/Badge";
import { Button } from "@astryxdesign/core/Button";
import { Card } from "@astryxdesign/core/Card";
import { EmptyState } from "@astryxdesign/core/EmptyState";
import { HStack } from "@astryxdesign/core/HStack";
import { Heading } from "@astryxdesign/core/Heading";
import { Text } from "@astryxdesign/core/Text";
import { VStack } from "@astryxdesign/core/VStack";
import { RefreshCw, Square } from "lucide-react";
import type { RunGroup } from "../api.ts";
import { useCancelRun } from "../queries.ts";

function runBadgeVariant(status: string): "success" | "warning" | "error" | "info" | "neutral" {
  const s = status.toLowerCase();
  if (s.includes("success") || s.includes("done") || s.includes("completed")) return "success";
  if (s.includes("running") || s.includes("pending")) return "info";
  if (s.includes("skip")) return "neutral";
  if (s.includes("fail") || s.includes("error")) return "error";
  return "warning";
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

  return (
    <VStack gap={4}>
      <HStack justify="between" align="center">
        <VStack gap={1}>
          <Heading level={2}>Factory Runs</Heading>
          <Text size="sm" color="secondary">
            Live and recent automation runs pulled from Orca across all deployed factories.
          </Text>
        </VStack>
        <Button
          label="Refresh"
          icon={<RefreshCw size={15} />}
          variant="secondary"
          isLoading={isFetching}
          onClick={onRefresh}
        />
      </HStack>

      {groups.length === 0 ? (
        <Card padding={6}>
          <EmptyState
            title="No deployed factories yet"
            description="Apply a factory to Orca from the Fleet tab to see its live runs and skipped prechecks here."
          />
        </Card>
      ) : (
        <VStack gap={3}>
          {groups.map((g) => (
            <Card key={g.factoryId} padding={4}>
              <VStack gap={3}>
                <HStack justify="between" align="center">
                  <Heading level={3}>{g.factoryName}</Heading>
                  <Badge label={`Automation: ${g.automationId}`} variant="neutral" />
                </HStack>

                {g.error ? (
                  <Text size="sm" color="secondary">
                    {g.error}
                  </Text>
                ) : g.runs.length === 0 ? (
                  <Text size="sm" color="secondary">
                    No runs recorded yet.
                  </Text>
                ) : (
                  <VStack gap={2}>
                    {g.runs.map((run) => (
                      <HStack key={run.id} justify="between" align="center" wrap="wrap" gap={2}>
                        <HStack gap={2} align="center">
                          <Badge label={run.status} variant={runBadgeVariant(run.status)} />
                          <Text size="sm">{run.id}</Text>
                          {run.startedAt && (
                            <Text size="sm" color="secondary">
                              {new Date(run.startedAt).toLocaleString()}
                            </Text>
                          )}
                        </HStack>
                        {run.status.toLowerCase().includes("running") && (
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
                      </HStack>
                    ))}
                  </VStack>
                )}
              </VStack>
            </Card>
          ))}
        </VStack>
      )}
    </VStack>
  );
}
