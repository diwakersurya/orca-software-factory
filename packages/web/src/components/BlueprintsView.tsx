import { Badge } from "@astryxdesign/core/Badge";
import { Card } from "@astryxdesign/core/Card";
import { HStack } from "@astryxdesign/core/HStack";
import { Heading } from "@astryxdesign/core/Heading";
import { Text } from "@astryxdesign/core/Text";
import { VStack } from "@astryxdesign/core/VStack";
import type { FactoryBlueprint } from "@orca-software-factory/core";
import { Code2, LayoutTemplate, Lock, Monitor, Radar, ScanEye } from "lucide-react";
import {
  INTAKE_SOURCE_ICONS,
  ISOLATION_TIER_ICONS,
  IconBadge,
  TRIGGER_MODE_ICONS,
  getBlueprintIcon,
} from "./icons.tsx";

export function BlueprintsView({ blueprints }: { blueprints: FactoryBlueprint[] }) {
  return (
    <VStack gap={4}>
      <HStack gap={3} align="center">
        <IconBadge icon={LayoutTemplate} />
        <VStack gap={0}>
          <Heading level={2}>Factory Blueprints</Heading>
          <Text size="sm" color="secondary">
            Reusable 9-stage software factory templates. Pick any blueprint when creating a factory
            in the Fleet tab.
          </Text>
        </VStack>
      </HStack>

      <VStack gap={3}>
        {blueprints.map((bp) => {
          const BlueprintIcon = getBlueprintIcon(bp.id);
          const SourceIcon = INTAKE_SOURCE_ICONS[bp.config.intake.source];
          const TierIcon = ISOLATION_TIER_ICONS[bp.recommendedTier];
          const TriggerIcon = TRIGGER_MODE_ICONS[bp.config.intake.triggerMode];
          return (
            <Card key={bp.id} padding={4}>
              <VStack gap={2}>
                <HStack justify="between" align="center" wrap="wrap" gap={2}>
                  <HStack gap={2} align="center">
                    <IconBadge icon={BlueprintIcon} size="sm" />
                    <Heading level={3}>{bp.name}</Heading>
                  </HStack>
                  <HStack gap={2} wrap="wrap">
                    <Badge
                      label={bp.config.intake.source.toUpperCase()}
                      icon={<SourceIcon size={12} />}
                      variant="neutral"
                    />
                    <Badge
                      label={bp.recommendedTier}
                      icon={<TierIcon size={12} />}
                      variant="info"
                    />
                    {bp.config.verification.holdouts.enabled && (
                      <Badge label="Holdouts" icon={<Lock size={12} />} variant="success" />
                    )}
                    {bp.config.verification.browserQa.enabled && (
                      <Badge label="Browser QA" icon={<Monitor size={12} />} variant="success" />
                    )}
                    {bp.config.review.enabled && (
                      <Badge
                        label="Independent Review"
                        icon={<ScanEye size={12} />}
                        variant="success"
                      />
                    )}
                    {bp.config.prWatch.enabled && (
                      <Badge label="CI Watch" icon={<Radar size={12} />} variant="info" />
                    )}
                  </HStack>
                </HStack>
                <Text size="sm" color="secondary">
                  {bp.tagline}
                </Text>
                <HStack gap={3} align="center" wrap="wrap">
                  <HStack gap={1} align="center">
                    <Code2 size={13} />
                    <Text size="sm" color="secondary">
                      Implementer: {bp.config.implementer.agent}
                    </Text>
                  </HStack>
                  <HStack gap={1} align="center">
                    <ScanEye size={13} />
                    <Text size="sm" color="secondary">
                      Reviewer: {bp.config.review.enabled ? bp.config.review.agent : "Off"}
                    </Text>
                  </HStack>
                  <HStack gap={1} align="center">
                    <TriggerIcon size={13} />
                    <Text size="sm" color="secondary">
                      Trigger: {bp.config.intake.triggerMode}
                    </Text>
                  </HStack>
                </HStack>
              </VStack>
            </Card>
          );
        })}
      </VStack>
    </VStack>
  );
}
