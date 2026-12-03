import { Badge } from "@astryxdesign/core/Badge";
import { Button } from "@astryxdesign/core/Button";
import { Card } from "@astryxdesign/core/Card";
import { HStack } from "@astryxdesign/core/HStack";
import { Heading } from "@astryxdesign/core/Heading";
import { Text } from "@astryxdesign/core/Text";
import { VStack } from "@astryxdesign/core/VStack";
import type { DoctorCheck } from "@orca-software-factory/core";
import { RefreshCw, Stethoscope, Terminal } from "lucide-react";
import {
  DOCTOR_STATUS_ICONS,
  IconBadge,
  type IconBadgeTone,
  getDoctorCheckIcon,
} from "./icons.tsx";

const CHECK_VARIANT: Record<DoctorCheck["status"], "success" | "warning" | "error"> = {
  ok: "success",
  warn: "warning",
  fail: "error",
};

const CHECK_TONE: Record<DoctorCheck["status"], IconBadgeTone> = {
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
      <HStack justify="between" align="center" wrap="wrap" gap={3}>
        <HStack gap={3} align="center">
          <IconBadge icon={Stethoscope} />
          <VStack gap={0}>
            <Heading level={2}>Prerequisite Doctor</Heading>
            <Text size="sm" color="secondary">
              Verifies Orca runtime, installed coding agents, GitHub CLI, Jira connections, and Tier
              2 Docker sandboxing.
            </Text>
          </VStack>
        </HStack>
        <Button
          label="Re-check"
          icon={<RefreshCw size={15} />}
          variant="secondary"
          isLoading={isFetching}
          onClick={onRefresh}
        />
      </HStack>

      <VStack gap={3}>
        {checks.map((c) => {
          const CheckIcon = getDoctorCheckIcon(c.id);
          const StatusIcon = DOCTOR_STATUS_ICONS[c.status];
          return (
            <Card key={c.id} padding={4}>
              <VStack gap={2}>
                <HStack justify="between" align="center" wrap="wrap" gap={2}>
                  <HStack gap={2} align="center">
                    <IconBadge icon={CheckIcon} size="sm" tone={CHECK_TONE[c.status]} />
                    <Text weight="semibold">{c.label}</Text>
                  </HStack>
                  <Badge
                    label={c.status.toUpperCase()}
                    icon={<StatusIcon size={12} />}
                    variant={CHECK_VARIANT[c.status]}
                  />
                </HStack>
                <Text size="sm" color="secondary">
                  {c.detail}
                </Text>
                {c.fixCommand && (
                  <VStack gap={1}>
                    <HStack gap={1} align="center">
                      <Terminal size={12} />
                      <Text size="sm" color="secondary">
                        Suggested fix
                      </Text>
                    </HStack>
                    <pre className="factory-code">{c.fixCommand}</pre>
                  </VStack>
                )}
              </VStack>
            </Card>
          );
        })}
      </VStack>
    </VStack>
  );
}
