import { Badge } from "@astryxdesign/core/Badge";
import { Button } from "@astryxdesign/core/Button";
import { Card } from "@astryxdesign/core/Card";
import { HStack } from "@astryxdesign/core/HStack";
import { Heading } from "@astryxdesign/core/Heading";
import { Text } from "@astryxdesign/core/Text";
import { VStack } from "@astryxdesign/core/VStack";
import type { DoctorCheck } from "@orca-software-factory/core";
import { RefreshCw } from "lucide-react";

const CHECK_VARIANT: Record<DoctorCheck["status"], "success" | "warning" | "error"> = {
  ok: "success",
  warn: "warning",
  fail: "error",
};

export function DoctorView({
  checks,
  isFetching,
  onRefresh,
}: {
  checks: DoctorCheck[];
  isFetching: boolean;
  onRefresh: () => void;
}) {
  return (
    <VStack gap={4}>
      <HStack justify="between" align="center">
        <VStack gap={1}>
          <Heading level={2}>Prerequisite Doctor</Heading>
          <Text size="sm" color="secondary">
            Verifies Orca runtime, installed coding agents, GitHub CLI, Jira connections, and Tier 2
            Docker sandboxing.
          </Text>
        </VStack>
        <Button
          label="Re-check"
          icon={<RefreshCw size={15} />}
          variant="secondary"
          isLoading={isFetching}
          onClick={onRefresh}
        />
      </HStack>

      <VStack gap={3}>
        {checks.map((c) => (
          <Card key={c.id} padding={4}>
            <VStack gap={2}>
              <HStack justify="between" align="center" wrap="wrap" gap={2}>
                <Text weight="semibold">{c.label}</Text>
                <Badge label={c.status.toUpperCase()} variant={CHECK_VARIANT[c.status]} />
              </HStack>
              <Text size="sm" color="secondary">
                {c.detail}
              </Text>
              {c.fixCommand && <pre className="factory-code">{c.fixCommand}</pre>}
            </VStack>
          </Card>
        ))}
      </VStack>
    </VStack>
  );
}
