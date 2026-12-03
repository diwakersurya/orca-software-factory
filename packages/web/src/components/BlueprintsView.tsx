import { Badge } from "@astryxdesign/core/Badge";
import { Card } from "@astryxdesign/core/Card";
import { HStack } from "@astryxdesign/core/HStack";
import { Heading } from "@astryxdesign/core/Heading";
import { Text } from "@astryxdesign/core/Text";
import { VStack } from "@astryxdesign/core/VStack";
import type { FactoryBlueprint } from "@orca-software-factory/core";

export function BlueprintsView({ blueprints }: { blueprints: FactoryBlueprint[] }) {
  return (
    <VStack gap={4}>
      <VStack gap={1}>
        <Heading level={2}>Factory Blueprints</Heading>
        <Text size="sm" color="secondary">
          Reusable 9-stage software factory templates. Pick any blueprint when creating a factory in
          the Fleet tab.
        </Text>
      </VStack>

      <VStack gap={3}>
        {blueprints.map((bp) => (
          <Card key={bp.id} padding={4}>
            <VStack gap={2}>
              <HStack justify="between" align="center" wrap="wrap" gap={2}>
                <Heading level={3}>{bp.name}</Heading>
                <HStack gap={2}>
                  <Badge label={bp.config.intake.source.toUpperCase()} variant="neutral" />
                  <Badge label={bp.recommendedTier} variant="info" />
                  {bp.config.verification.holdouts.enabled && (
                    <Badge label="Holdouts" variant="success" />
                  )}
                  {bp.config.review.enabled && <Badge label="Independent Review" variant="success" />}
                </HStack>
              </HStack>
              <Text size="sm" color="secondary">
                {bp.tagline}
              </Text>
              <Text size="sm" color="secondary">
                Implementer: {bp.config.implementer.agent} · Reviewer:{" "}
                {bp.config.review.enabled ? bp.config.review.agent : "Off"} · Trigger:{" "}
                {bp.config.intake.triggerMode}
              </Text>
            </VStack>
          </Card>
        ))}
      </VStack>
    </VStack>
  );
}
