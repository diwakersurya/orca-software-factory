import { Badge } from "@astryxdesign/core/Badge";
import { HStack } from "@astryxdesign/core/HStack";
import { Text } from "@astryxdesign/core/Text";
import { VStack } from "@astryxdesign/core/VStack";
import { FACTORY_STAGES, type FactoryConfig, type StageId } from "@orca-software-factory/core/schema";
import * as stylex from "@stylexjs/stylex";
import {
  AlertTriangle,
  Bot,
  CheckSquare,
  GitPullRequest,
  GitPullRequestDraft,
  type LucideIcon,
  PauseCircle,
  Radar,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import { INTAKE_SOURCE_ICONS, ISOLATION_TIER_ICONS, STAGE_ICONS } from "./icons.tsx";

const s = stylex.create({
  strip: {
    display: "grid",
    gridTemplateColumns: {
      default: "repeat(auto-fit, minmax(120px, 1fr))",
      "@media (min-width: 1024px)": "repeat(9, minmax(0, 1fr))",
    },
    gap: 6,
  },
  stepBtn: {
    minWidth: 0,
    textAlign: "left",
    padding: "8px 9px",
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
  stepIcon: {
    color: "var(--factory-muted)",
    display: "inline-flex",
    alignItems: "center",
    flexShrink: 0,
  },
  stepIconActive: {
    color: "var(--factory-accent)",
  },
  stepNum: {
    fontSize: 11,
    fontWeight: 600,
    color: "var(--factory-muted)",
    flexShrink: 0,
  },
  stepTitle: {
    whiteSpace: "nowrap",
    overflow: "hidden",
    textOverflow: "ellipsis",
    minWidth: 0,
  },
});

const INTAKE_SOURCE_LABELS: Record<FactoryConfig["intake"]["source"], string> = {
  github: "GitHub",
  jira: "Jira",
  linear: "Linear",
};

const ISOLATION_TIER_LABELS: Record<FactoryConfig["workspace"]["isolationTier"], string> = {
  "local-worktree": "Worktree",
  "docker-recipe": "Docker",
  "cloud-recipe": "Cloud VM",
};

function stageSummary(
  stage: StageId,
  cfg: FactoryConfig,
): { label: string; detail?: string; enabled: boolean; icon: LucideIcon } {
  switch (stage) {
    case "intake":
      return {
        label: INTAKE_SOURCE_LABELS[cfg.intake.source],
        detail: `${cfg.intake.source} · ${cfg.intake.triggerMode}`,
        enabled: true,
        icon: INTAKE_SOURCE_ICONS[cfg.intake.source],
      };
    case "guardrails":
      return {
        label: cfg.guardrails.fenceUntrustedInput ? "Fenced" : "Unfenced",
        enabled: true,
        icon: cfg.guardrails.fenceUntrustedInput ? ShieldCheck : ShieldAlert,
      };
    case "workspace":
      return {
        label: ISOLATION_TIER_LABELS[cfg.workspace.isolationTier],
        detail: cfg.workspace.isolationTier,
        enabled: true,
        icon: ISOLATION_TIER_ICONS[cfg.workspace.isolationTier],
      };
    case "triage":
      return {
        label: cfg.triage.enabled ? cfg.triage.agent : "Off",
        detail: cfg.triage.enabled
          ? `${cfg.triage.agent}${cfg.triage.alwaysAskBeforeImplement ? " · always-ask" : ""}${cfg.triage.autoResumeOnReply ? " · auto-resume" : ""}`
          : "Off",
        enabled: cfg.triage.enabled,
        icon: cfg.triage.enabled ? Bot : PauseCircle,
      };
    case "implementer":
      return { label: cfg.implementer.agent, enabled: true, icon: Bot };
    case "verification": {
      const count = cfg.verification.commands.length + (cfg.verification.holdouts.enabled ? 1 : 0);
      return {
        label: `${count} gate${count === 1 ? "" : "s"}`,
        enabled: count > 0,
        icon: count > 0 ? CheckSquare : AlertTriangle,
      };
    }
    case "review":
      return {
        label: cfg.review.enabled ? cfg.review.agent : "Off",
        enabled: cfg.review.enabled,
        icon: cfg.review.enabled ? Bot : PauseCircle,
      };
    case "publishing":
      return {
        label: cfg.publishing.draftPr ? "Draft PR" : "Ready PR",
        detail: `${cfg.publishing.draftPr ? "Draft PR" : "Ready PR"}${cfg.publishing.preview.enabled ? ` · preview (${cfg.publishing.preview.mode})` : ""}`,
        enabled: true,
        icon: cfg.publishing.draftPr ? GitPullRequestDraft : GitPullRequest,
      };
    case "prWatch":
      return {
        label: cfg.prWatch.enabled ? "watch-pr" : "Off",
        enabled: cfg.prWatch.enabled,
        icon: cfg.prWatch.enabled ? Radar : PauseCircle,
      };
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
        const StageIcon = STAGE_ICONS[stage.id];
        const SummaryIcon = info.icon;
        return (
          <button
            key={stage.id}
            type="button"
            role="tab"
            aria-selected={isActive}
            title={`${stage.title} — ${info.detail ?? info.label}`}
            onClick={() => onSelect(stage.id)}
            {...stylex.props(s.stepBtn, isActive && s.stepBtnActive)}
          >
            <VStack gap={1}>
              <HStack align="center" justify="between" gap={1}>
                <span {...stylex.props(s.stepIcon, isActive && s.stepIconActive)}>
                  <StageIcon size={14} />
                </span>
                <span {...stylex.props(s.stepNum)}>0{stage.step}</span>
              </HStack>
              <Text weight="semibold" size="sm" xstyle={s.stepTitle}>
                {stage.shortTitle}
              </Text>
              <Badge
                label={info.label}
                icon={<SummaryIcon size={11} />}
                variant={info.enabled ? (isActive ? "info" : "neutral") : "warning"}
              />
            </VStack>
          </button>
        );
      })}
    </div>
  );
}
