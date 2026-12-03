import { Badge } from "@astryxdesign/core/Badge";
import { HStack } from "@astryxdesign/core/HStack";
import { Text } from "@astryxdesign/core/Text";
import { VStack } from "@astryxdesign/core/VStack";
import { FACTORY_STAGES, type FactoryConfig, type StageId } from "@orca-software-factory/core/schema";
import * as stylex from "@stylexjs/stylex";

const s = stylex.create({
  strip: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(128px, 1fr))",
    gap: 8,
  },
  stepBtn: {
    textAlign: "left",
    padding: "10px 12px",
    borderRadius: 10,
    borderWidth: 1,
    borderStyle: "solid",
    borderColor: "var(--factory-border)",
    backgroundColor: "var(--factory-surface)",
    cursor: "pointer",
    transition: "border-color 140ms ease, background-color 140ms ease",
  },
  stepBtnActive: {
    borderColor: "var(--factory-accent)",
    backgroundColor: "var(--factory-accent-soft)",
  },
  stepNum: {
    fontSize: 11,
    fontWeight: 600,
    color: "var(--factory-muted)",
  },
});

function stageSummary(stage: StageId, cfg: FactoryConfig): { label: string; enabled: boolean } {
  switch (stage) {
    case "intake":
      return { label: `${cfg.intake.source} · ${cfg.intake.triggerMode}`, enabled: true };
    case "guardrails":
      return { label: cfg.guardrails.fenceUntrustedInput ? "Fenced" : "Unfenced", enabled: true };
    case "workspace":
      return { label: cfg.workspace.isolationTier, enabled: true };
    case "triage":
      return { label: cfg.triage.enabled ? cfg.triage.agent : "Off", enabled: cfg.triage.enabled };
    case "implementer":
      return { label: cfg.implementer.agent, enabled: true };
    case "verification": {
      const count = cfg.verification.commands.length + (cfg.verification.holdouts.enabled ? 1 : 0);
      return { label: `${count} gate${count === 1 ? "" : "s"}`, enabled: count > 0 };
    }
    case "review":
      return { label: cfg.review.enabled ? cfg.review.agent : "Off", enabled: cfg.review.enabled };
    case "publishing":
      return { label: cfg.publishing.draftPr ? "Draft PR" : "Ready PR", enabled: true };
    case "prWatch":
      return { label: cfg.prWatch.enabled ? "watch-pr" : "Off", enabled: cfg.prWatch.enabled };
  }
}

export function StageStrip({
  config,
  activeStage,
  onSelect,
}: {
  config: FactoryConfig;
  activeStage: StageId;
  onSelect: (stage: StageId) => void;
}) {
  return (
    <div {...stylex.props(s.strip)} role="tablist" aria-label="Software factory stages">
      {FACTORY_STAGES.map((stage) => {
        const info = stageSummary(stage.id, config);
        const isActive = stage.id === activeStage;
        return (
          <button
            key={stage.id}
            type="button"
            role="tab"
            aria-selected={isActive}
            onClick={() => onSelect(stage.id)}
            {...stylex.props(s.stepBtn, isActive && s.stepBtnActive)}
          >
            <VStack gap={1}>
              <HStack justify="between" align="center" gap={1}>
                <span {...stylex.props(s.stepNum)}>0{stage.step}</span>
                <Badge
                  label={info.label}
                  variant={info.enabled ? (isActive ? "info" : "neutral") : "warning"}
                />
              </HStack>
              <Text weight="semibold" size="sm">
                {stage.shortTitle}
              </Text>
            </VStack>
          </button>
        );
      })}
    </div>
  );
}
