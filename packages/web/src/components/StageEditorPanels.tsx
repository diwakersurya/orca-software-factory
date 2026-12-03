import { Badge } from "@astryxdesign/core/Badge";
import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { Card } from "@astryxdesign/core/Card";
import { HStack } from "@astryxdesign/core/HStack";
import { Heading } from "@astryxdesign/core/Heading";
import { Selector } from "@astryxdesign/core/Selector";
import { Switch } from "@astryxdesign/core/Switch";
import { Text } from "@astryxdesign/core/Text";
import { TextArea } from "@astryxdesign/core/TextArea";
import { TextInput } from "@astryxdesign/core/TextInput";
import { Tooltip } from "@astryxdesign/core/Tooltip";
import { VStack } from "@astryxdesign/core/VStack";
import { FACTORY_STAGES, type FactoryConfig, type StageId } from "@orca-software-factory/core/schema";
import {
  Activity,
  AlertOctagon,
  AlertTriangle,
  ArrowRightLeft,
  BookOpen,
  Bot,
  CalendarClock,
  Camera,
  CheckCircle2,
  CircleDot,
  ClipboardCheck,
  Clock,
  Cpu,
  Eye,
  FileCheck2,
  FileCode2,
  FileDiff,
  FileLock2,
  Files,
  FolderGit2,
  FolderLock,
  FolderOutput,
  GitBranch,
  GitBranchPlus,
  GitMerge,
  GitPullRequestDraft,
  Globe,
  HeartPulse,
  HelpCircle,
  Kanban,
  Link,
  ListChecks,
  Lock,
  MessageCircleQuestion,
  MessageSquareReply,
  MessageSquareText,
  Monitor,
  Package,
  PlayCircle,
  Plug,
  Plus,
  Radar,
  Regex,
  Repeat,
  RotateCcw,
  ScanEye,
  ScanSearch,
  ScrollText,
  Search,
  ShieldAlert,
  ShieldBan,
  ShieldCheck,
  Sparkles,
  Tag,
  Tags,
  Terminal,
  Timer,
  Trash2,
  Type,
  UserCheck,
  Users,
  Wrench,
  Zap,
} from "lucide-react";
import type { ReactNode } from "react";
import type { DiscoveryData } from "../api.ts";
import {
  EFFORT_ICONS,
  ISOLATION_TIER_ICONS,
  IconBadge,
  MERGE_POLICY_ICONS,
  PREVIEW_MODE_ICONS,
  SETUP_POLICY_ICONS,
  STAGE_ICONS,
  TRIGGER_MODE_ICONS,
} from "./icons.tsx";

const STAGE_BY_ID = Object.fromEntries(FACTORY_STAGES.map((s) => [s.id, s])) as Record<
  StageId,
  (typeof FACTORY_STAGES)[number]
>;

const EFFORT_OPTIONS = (
  [
    { value: "low", label: "Low" },
    { value: "medium", label: "Medium" },
    { value: "high", label: "High" },
  ] as const
).map((opt) => {
  const OptIcon = EFFORT_ICONS[opt.value];
  return { ...opt, icon: <OptIcon size={15} /> };
});

const TRIGGER_OPTIONS = (
  [
    { value: "precheck", label: "Scheduled precheck (works for your own issues)" },
    { value: "bot_event", label: "Orca Bot event (teammates' issues / @mentions)" },
    { value: "webhook", label: "Orca Bot webhook (instant push for any author)" },
  ] as const
).map((opt) => {
  const OptIcon = TRIGGER_MODE_ICONS[opt.value];
  return { ...opt, icon: <OptIcon size={15} /> };
});

const ISOLATION_OPTIONS = (
  [
    { value: "local-worktree", label: "Tier 1 — Local Worktree + OS Sandbox (personal repos)" },
    {
      value: "docker-recipe",
      label: "Tier 2 — Local Docker Container via Orca Recipe (recommended)",
    },
    { value: "cloud-recipe", label: "Tier 3 — Ephemeral Cloud VM via Orca Recipe (public repos)" },
  ] as const
).map((opt) => {
  const OptIcon = ISOLATION_TIER_ICONS[opt.value];
  return { ...opt, icon: <OptIcon size={15} /> };
});

const SETUP_POLICY_OPTIONS = (
  [
    { value: "run", label: "Run repo setup hook" },
    { value: "skip", label: "Skip repo setup hook" },
    { value: "inherit", label: "Inherit repo default" },
  ] as const
).map((opt) => {
  const OptIcon = SETUP_POLICY_ICONS[opt.value];
  return { ...opt, icon: <OptIcon size={15} /> };
});

const MERGE_POLICY_OPTIONS = (
  [
    { value: "human", label: "Human approval required (default)" },
    { value: "auto_when_green", label: "Auto-merge when all CI checks pass" },
  ] as const
).map((opt) => {
  const OptIcon = MERGE_POLICY_ICONS[opt.value];
  return { ...opt, icon: <OptIcon size={15} /> };
});

const PREVIEW_MODE_OPTIONS = (
  [
    { value: "local-static", label: "Local static build (served by Orca Factory)" },
    { value: "custom-command", label: "Custom deploy / tunnel command (extract URL from stdout)" },
    { value: "local-server", label: "Local preview server (run dev/preview server)" },
  ] as const
).map((opt) => {
  const OptIcon = PREVIEW_MODE_ICONS[opt.value];
  return { ...opt, icon: <OptIcon size={15} /> };
});

function agentOptions(discovery?: DiscoveryData) {
  const list = discovery?.agents ?? [];
  const defaults = ["claude", "codex", "antigravity", "cursor"];
  const map = new Map<string, { label: string; installed: boolean }>();
  for (const a of list) {
    map.set(a.id, {
      label: a.installed ? `${a.name} (installed)` : `${a.name} (not detected)`,
      installed: a.installed,
    });
  }
  for (const id of defaults) {
    if (!map.has(id)) map.set(id, { label: id, installed: false });
  }
  return Array.from(map.entries()).map(([value, meta]) => ({
    value,
    label: meta.label,
    icon: meta.installed ? <CheckCircle2 size={15} /> : <AlertTriangle size={15} />,
  }));
}

function splitLines(value: string): string[] {
  return value
    .split("\n")
    .map((x) => x.trim())
    .filter(Boolean);
}

function splitComma(value: string): string[] {
  return value
    .split(",")
    .map((x) => x.trim())
    .filter(Boolean);
}

function StageHeader({
  stage,
  heading,
  right,
}: {
  stage: StageId;
  heading: string;
  right?: ReactNode;
}) {
  const meta = STAGE_BY_ID[stage];
  return (
    <HStack justify="between" align="center" wrap="wrap" gap={3}>
      <HStack gap={3} align="center">
        <IconBadge icon={STAGE_ICONS[stage]} />
        <VStack gap={0}>
          <Heading level={3}>{heading}</Heading>
          <Text size="sm" color="secondary">
            {meta.description}
          </Text>
        </VStack>
      </HStack>
      {right}
    </HStack>
  );
}

export function StageEditorPanels({
  stage,
  config,
  discovery,
  onChange,
}: {
  stage: StageId;
  config: FactoryConfig;
  discovery?: DiscoveryData;
  onChange: (next: FactoryConfig) => void;
}) {
  const agents = agentOptions(discovery);
  const jiraConnections = (discovery?.jiraConnections ?? []).map((c) => ({
    value: c.id,
    label: c.baseUrl ? `${c.name} (${c.baseUrl})` : c.name,
    icon: <Plug size={15} />,
  }));

  if (stage === "intake") {
    return (
      <Card padding={4}>
        <VStack gap={4}>
          <StageHeader stage="intake" heading="1. Intake & Triggers" />
          <HStack gap={2} wrap="wrap" align="center">
            <Button
              label="GitHub Issues"
              icon={<CircleDot size={15} />}
              variant={config.intake.source === "github" ? "primary" : "secondary"}
              onClick={() =>
                onChange({ ...config, intake: { ...config.intake, source: "github" } })
              }
            />
            <Button
              label="Jira (Orca Connector)"
              icon={<Kanban size={15} />}
              variant={config.intake.source === "jira" ? "primary" : "secondary"}
              onClick={() =>
                onChange({ ...config, intake: { ...config.intake, source: "jira" } })
              }
            />
            <Tooltip content="Linear pickers are modeled in the schema and planned for Phase 2.">
              <span>
                <Button
                  label="Linear (Soon)"
                  icon={<Sparkles size={15} />}
                  variant="secondary"
                  isDisabled
                />
              </span>
            </Tooltip>
          </HStack>

          <Selector
            label="Trigger mode"
            options={TRIGGER_OPTIONS}
            value={config.intake.triggerMode}
            onChange={(v) =>
              v &&
              onChange({
                ...config,
                intake: {
                  ...config.intake,
                  triggerMode: v as FactoryConfig["intake"]["triggerMode"],
                },
              })
            }
          />

          {config.intake.triggerMode === "precheck" ? (
            <TextInput
              label="Poll schedule (5-field cron or preset)"
              startIcon={<CalendarClock size={15} />}
              value={config.intake.schedule}
              onChange={(schedule) =>
                onChange({ ...config, intake: { ...config.intake, schedule } })
              }
              placeholder="*/5 * * * *"
            />
          ) : (
            <HStack gap={3} wrap="wrap">
              <TextInput
                label="Orca Bot name"
                startIcon={<Bot size={15} />}
                value={config.intake.botName ?? ""}
                onChange={(v) =>
                  onChange({ ...config, intake: { ...config.intake, botName: v || null } })
                }
                placeholder="e.g. ranger"
              />
              <TextInput
                label="Event rule"
                startIcon={<Zap size={15} />}
                value={config.intake.eventRule}
                onChange={(eventRule) =>
                  onChange({ ...config, intake: { ...config.intake, eventRule } })
                }
                placeholder="github.issue_opened"
              />
            </HStack>
          )}

          {config.intake.source === "github" ? (
            <VStack gap={3}>
              <HStack gap={2} align="center">
                <Tag size={15} />
                <Text weight="semibold">GitHub Label State Machine</Text>
              </HStack>
              <HStack gap={3} wrap="wrap">
                <TextInput
                  label="GitHub repo (owner/name)"
                  startIcon={<FolderGit2 size={15} />}
                  value={config.repo.github}
                  onChange={(github) => onChange({ ...config, repo: { ...config.repo, github } })}
                  placeholder="owner/repo"
                />
                <TextInput
                  label="Trigger label"
                  startIcon={<PlayCircle size={15} />}
                  value={config.intake.github.labels.trigger}
                  onChange={(trigger) =>
                    onChange({
                      ...config,
                      intake: {
                        ...config.intake,
                        github: { labels: { ...config.intake.github.labels, trigger } },
                      },
                    })
                  }
                />
                <TextInput
                  label="In-progress label"
                  startIcon={<Activity size={15} />}
                  value={config.intake.github.labels.inProgress}
                  onChange={(inProgress) =>
                    onChange({
                      ...config,
                      intake: {
                        ...config.intake,
                        github: { labels: { ...config.intake.github.labels, inProgress } },
                      },
                    })
                  }
                />
                <TextInput
                  label="In-review label"
                  startIcon={<Eye size={15} />}
                  value={config.intake.github.labels.inReview}
                  onChange={(inReview) =>
                    onChange({
                      ...config,
                      intake: {
                        ...config.intake,
                        github: { labels: { ...config.intake.github.labels, inReview } },
                      },
                    })
                  }
                />
                <TextInput
                  label="Needs-info label"
                  startIcon={<HelpCircle size={15} />}
                  value={config.intake.github.labels.needsInfo}
                  onChange={(needsInfo) =>
                    onChange({
                      ...config,
                      intake: {
                        ...config.intake,
                        github: { labels: { ...config.intake.github.labels, needsInfo } },
                      },
                    })
                  }
                />
              </HStack>
            </VStack>
          ) : (
            <VStack gap={3}>
              <HStack gap={2} align="center">
                <Kanban size={15} />
                <Text weight="semibold">Jira Queue & Transitions (via `orca jira`)</Text>
              </HStack>
              {jiraConnections.length > 0 ? (
                <Selector
                  label="Saved Jira connection"
                  startIcon={<Plug size={15} />}
                  options={jiraConnections}
                  value={config.intake.jira.connection ?? ""}
                  onChange={(v) =>
                    onChange({
                      ...config,
                      intake: {
                        ...config.intake,
                        jira: { ...config.intake.jira, connection: v || null },
                      },
                    })
                  }
                />
              ) : (
                <TextInput
                  label="Jira connection name (optional)"
                  startIcon={<Plug size={15} />}
                  value={config.intake.jira.connection ?? ""}
                  onChange={(v) =>
                    onChange({
                      ...config,
                      intake: {
                        ...config.intake,
                        jira: { ...config.intake.jira, connection: v || null },
                      },
                    })
                  }
                  placeholder="Default Orca Jira connection"
                />
              )}
              <TextInput
                label="JQL filter"
                startIcon={<Search size={15} />}
                value={config.intake.jira.jql}
                onChange={(jql) =>
                  onChange({
                    ...config,
                    intake: { ...config.intake, jira: { ...config.intake.jira, jql } },
                  })
                }
              />
              <HStack gap={3} wrap="wrap">
                <TextInput
                  label="In-progress transition"
                  startIcon={<ArrowRightLeft size={15} />}
                  value={config.intake.jira.transitions.inProgress}
                  onChange={(inProgress) =>
                    onChange({
                      ...config,
                      intake: {
                        ...config.intake,
                        jira: {
                          ...config.intake.jira,
                          transitions: { ...config.intake.jira.transitions, inProgress },
                        },
                      },
                    })
                  }
                />
                <TextInput
                  label="In-review transition"
                  startIcon={<ArrowRightLeft size={15} />}
                  value={config.intake.jira.transitions.inReview}
                  onChange={(inReview) =>
                    onChange({
                      ...config,
                      intake: {
                        ...config.intake,
                        jira: {
                          ...config.intake.jira,
                          transitions: { ...config.intake.jira.transitions, inReview },
                        },
                      },
                    })
                  }
                />
                <TextInput
                  label="Needs-info transition"
                  startIcon={<ArrowRightLeft size={15} />}
                  value={config.intake.jira.transitions.needsInfo}
                  onChange={(needsInfo) =>
                    onChange({
                      ...config,
                      intake: {
                        ...config.intake,
                        jira: {
                          ...config.intake.jira,
                          transitions: { ...config.intake.jira.transitions, needsInfo },
                        },
                      },
                    })
                  }
                />
              </HStack>
              <Switch
                label="Post PR link & QA summary back to Jira ticket"
                labelIcon={<MessageSquareText size={15} />}
                value={config.intake.jira.commentPrLink}
                onChange={(commentPrLink) =>
                  onChange({
                    ...config,
                    intake: { ...config.intake, jira: { ...config.intake.jira, commentPrLink } },
                  })
                }
              />
            </VStack>
          )}
        </VStack>
      </Card>
    );
  }

  if (stage === "guardrails") {
    return (
      <Card padding={4}>
        <VStack gap={4}>
          <StageHeader stage="guardrails" heading="2. Security & Guardrails" />
          <Switch
            label="Fence untrusted input (treat issue titles, bodies, and comments strictly as data)"
            labelIcon={<ShieldAlert size={15} />}
            value={config.guardrails.fenceUntrustedInput}
            onChange={(fenceUntrustedInput) =>
              onChange({ ...config, guardrails: { ...config.guardrails, fenceUntrustedInput } })
            }
          />
          <TextArea
            label="Protected paths (one glob per line — agent is forbidden from editing)"
            startIcon={<FileLock2 size={15} />}
            value={config.guardrails.protectedPaths.join("\n")}
            onChange={(val) =>
              onChange({
                ...config,
                guardrails: { ...config.guardrails, protectedPaths: splitLines(val) },
              })
            }
          />
          <HStack gap={3} wrap="wrap">
            <TextInput
              label="Max changed files"
              startIcon={<Files size={15} />}
              inputMode="numeric"
              value={String(config.guardrails.maxChangedFiles)}
              onChange={(v) =>
                onChange({
                  ...config,
                  guardrails: { ...config.guardrails, maxChangedFiles: Number(v) || 1 },
                })
              }
            />
            <TextInput
              label="Max changed lines"
              startIcon={<FileDiff size={15} />}
              inputMode="numeric"
              value={String(config.guardrails.maxChangedLines)}
              onChange={(v) =>
                onChange({
                  ...config,
                  guardrails: { ...config.guardrails, maxChangedLines: Number(v) || 100 },
                })
              }
            />
            <TextInput
              label="Run timeout (minutes)"
              startIcon={<Timer size={15} />}
              inputMode="numeric"
              value={String(config.guardrails.timeoutMinutes)}
              onChange={(v) =>
                onChange({
                  ...config,
                  guardrails: { ...config.guardrails, timeoutMinutes: Number(v) || 15 },
                })
              }
            />
          </HStack>
          <HStack gap={4} wrap="wrap">
            <Switch
              label="Allow force-push"
              labelIcon={<AlertOctagon size={15} />}
              value={config.guardrails.allowForcePush}
              onChange={(allowForcePush) =>
                onChange({ ...config, guardrails: { ...config.guardrails, allowForcePush } })
              }
            />
            <Switch
              label="Allow direct push to base branch"
              labelIcon={<ShieldBan size={15} />}
              value={config.guardrails.allowPushToBaseBranch}
              onChange={(allowPushToBaseBranch) =>
                onChange({
                  ...config,
                  guardrails: { ...config.guardrails, allowPushToBaseBranch },
                })
              }
            />
          </HStack>
        </VStack>
      </Card>
    );
  }

  if (stage === "workspace") {
    return (
      <Card padding={4}>
        <VStack gap={4}>
          <StageHeader stage="workspace" heading="3. Workspace & Sandboxing" />
          <Selector
            label="Isolation tier"
            options={ISOLATION_OPTIONS}
            value={config.workspace.isolationTier}
            onChange={(v) =>
              v &&
              onChange({
                ...config,
                workspace: {
                  ...config.workspace,
                  isolationTier: v as FactoryConfig["workspace"]["isolationTier"],
                },
              })
            }
          />
          {config.workspace.isolationTier !== "local-worktree" && (
            <Banner
              status="info"
              title="Tier 2/3 sandboxing uses Orca's native environmentRecipes in orca.yaml. Validate your recipe anytime with `orca vm recipe doctor <recipe-id>`."
            />
          )}
          <HStack gap={3} wrap="wrap">
            <TextInput
              label="Base branch"
              startIcon={<GitBranch size={15} />}
              value={config.repo.defaultBaseBranch}
              onChange={(defaultBaseBranch) =>
                onChange({ ...config, repo: { ...config.repo, defaultBaseBranch } })
              }
            />
            <TextInput
              label="Branch naming template"
              startIcon={<GitBranchPlus size={15} />}
              value={config.workspace.branchTemplate}
              onChange={(branchTemplate) =>
                onChange({ ...config, workspace: { ...config.workspace, branchTemplate } })
              }
            />
            {config.workspace.isolationTier !== "local-worktree" && (
              <TextInput
                label="Orca environment recipe ID"
                startIcon={<Package size={15} />}
                value={config.workspace.environmentRecipe ?? ""}
                onChange={(v) =>
                  onChange({
                    ...config,
                    workspace: { ...config.workspace, environmentRecipe: v || null },
                  })
                }
                placeholder="e.g. docker-dev"
              />
            )}
          </HStack>
          <Selector
            label="Repository setup script policy"
            options={SETUP_POLICY_OPTIONS}
            value={config.workspace.setupPolicy}
            onChange={(v) =>
              v &&
              onChange({
                ...config,
                workspace: {
                  ...config.workspace,
                  setupPolicy: v as FactoryConfig["workspace"]["setupPolicy"],
                },
              })
            }
          />
          <Switch
            label="Auto-cleanup worktree after PR merge"
            labelIcon={<Trash2 size={15} />}
            value={config.workspace.cleanupOnMerge}
            onChange={(cleanupOnMerge) =>
              onChange({ ...config, workspace: { ...config.workspace, cleanupOnMerge } })
            }
          />
        </VStack>
      </Card>
    );
  }

  if (stage === "triage") {
    return (
      <Card padding={4}>
        <VStack gap={4}>
          <StageHeader
            stage="triage"
            heading="4. Triage & Spec Gate"
            right={
              <Switch
                label="Enable triage gate"
                labelIcon={<ScanSearch size={15} />}
                value={config.triage.enabled}
                onChange={(enabled) =>
                  onChange({ ...config, triage: { ...config.triage, enabled } })
                }
              />
            }
          />
          <HStack gap={3} wrap="wrap">
            <Selector
              label="Triage agent (installed)"
              startIcon={<Bot size={15} />}
              options={agents}
              value={config.triage.agent}
              isDisabled={!config.triage.enabled}
              onChange={(v) =>
                v && onChange({ ...config, triage: { ...config.triage, agent: v } })
              }
            />
            <TextInput
              label="Model override (optional)"
              startIcon={<Cpu size={15} />}
              value={config.triage.model}
              isDisabled={!config.triage.enabled}
              onChange={(model) => onChange({ ...config, triage: { ...config.triage, model } })}
              placeholder="Agent default"
            />
            <Selector
              label="Reasoning effort"
              options={EFFORT_OPTIONS}
              value={config.triage.effort}
              isDisabled={!config.triage.enabled}
              onChange={(v) =>
                v &&
                onChange({
                  ...config,
                  triage: { ...config.triage, effort: v as FactoryConfig["triage"]["effort"] },
                })
              }
            />
          </HStack>
          <Switch
            label="Comment clarifying questions on ambiguous issues and stop"
            labelIcon={<MessageCircleQuestion size={15} />}
            value={config.triage.commentOnAmbiguous}
            isDisabled={!config.triage.enabled}
            onChange={(commentOnAmbiguous) =>
              onChange({ ...config, triage: { ...config.triage, commentOnAmbiguous } })
            }
          />
          <Switch
            label="Auto-resume when user replies in GitHub issue comments"
            labelIcon={<MessageSquareReply size={15} />}
            value={config.triage.autoResumeOnReply}
            isDisabled={
              !config.triage.enabled ||
              (!config.triage.commentOnAmbiguous && !config.triage.alwaysAskBeforeImplement)
            }
            onChange={(autoResumeOnReply) =>
              onChange({ ...config, triage: { ...config.triage, autoResumeOnReply } })
            }
          />
          <Switch
            label="Always post a plan & clarification comment and wait for feedback before implementing"
            labelIcon={<UserCheck size={15} />}
            value={config.triage.alwaysAskBeforeImplement}
            isDisabled={!config.triage.enabled}
            onChange={(alwaysAskBeforeImplement) =>
              onChange({ ...config, triage: { ...config.triage, alwaysAskBeforeImplement } })
            }
          />
          <Switch
            label="Require explicit acceptance criteria before coding"
            labelIcon={<ListChecks size={15} />}
            value={config.triage.requireAcceptanceCriteria}
            isDisabled={!config.triage.enabled}
            onChange={(requireAcceptanceCriteria) =>
              onChange({ ...config, triage: { ...config.triage, requireAcceptanceCriteria } })
            }
          />
          <TextArea
            label="Extra triage rules (optional)"
            startIcon={<ScrollText size={15} />}
            value={config.triage.customInstructions}
            isDisabled={!config.triage.enabled}
            onChange={(customInstructions) =>
              onChange({ ...config, triage: { ...config.triage, customInstructions } })
            }
          />
        </VStack>
      </Card>
    );
  }

  if (stage === "implementer") {
    return (
      <Card padding={4}>
        <VStack gap={4}>
          <StageHeader stage="implementer" heading="5. Implementation Stage (Coder Loop)" />
          <HStack gap={3} wrap="wrap">
            <Selector
              label="Implementer agent (installed)"
              startIcon={<Bot size={15} />}
              options={agents}
              value={config.implementer.agent}
              onChange={(v) =>
                v && onChange({ ...config, implementer: { ...config.implementer, agent: v } })
              }
            />
            <TextInput
              label="Model override (optional)"
              startIcon={<Cpu size={15} />}
              value={config.implementer.model}
              onChange={(model) =>
                onChange({ ...config, implementer: { ...config.implementer, model } })
              }
              placeholder="Agent default"
            />
            <Selector
              label="Reasoning effort"
              options={EFFORT_OPTIONS}
              value={config.implementer.effort}
              onChange={(v) =>
                v &&
                onChange({
                  ...config,
                  implementer: {
                    ...config.implementer,
                    effort: v as FactoryConfig["implementer"]["effort"],
                  },
                })
              }
            />
            <TextInput
              label="Max verification retries"
              startIcon={<RotateCcw size={15} />}
              inputMode="numeric"
              value={String(config.implementer.maxRetries)}
              onChange={(v) =>
                onChange({
                  ...config,
                  implementer: { ...config.implementer, maxRetries: Math.max(0, Number(v) || 0) },
                })
              }
            />
          </HStack>
          <TextInput
            label="Context instruction files (comma-separated)"
            startIcon={<BookOpen size={15} />}
            value={config.implementer.contextFiles.join(", ")}
            onChange={(v) =>
              onChange({
                ...config,
                implementer: { ...config.implementer, contextFiles: splitComma(v) },
              })
            }
          />
          <TextInput
            label="Extra agent CLI args (optional)"
            startIcon={<Terminal size={15} />}
            value={config.implementer.extraAgentArgs}
            onChange={(extraAgentArgs) =>
              onChange({ ...config, implementer: { ...config.implementer, extraAgentArgs } })
            }
            placeholder="--add-dir docs"
          />
          <TextArea
            label="Additional implementation prompt instructions (optional)"
            startIcon={<FileCode2 size={15} />}
            value={config.implementer.promptTemplate}
            onChange={(promptTemplate) =>
              onChange({ ...config, implementer: { ...config.implementer, promptTemplate } })
            }
          />
        </VStack>
      </Card>
    );
  }

  if (stage === "verification") {
    const updateCmd = (idx: number, patch: Partial<FactoryConfig["verification"]["commands"][0]>) => {
      const next = config.verification.commands.map((c, i) => (i === idx ? { ...c, ...patch } : c));
      onChange({ ...config, verification: { ...config.verification, commands: next } });
    };
    const removeCmd = (idx: number) => {
      const next = config.verification.commands.filter((_, i) => i !== idx);
      onChange({ ...config, verification: { ...config.verification, commands: next } });
    };
    const addCmd = () => {
      const next = [
        ...config.verification.commands,
        { name: "Build", run: "npm run build", required: true },
      ];
      onChange({ ...config, verification: { ...config.verification, commands: next } });
    };

    return (
      <Card padding={4}>
        <VStack gap={4}>
          <StageHeader
            stage="verification"
            heading="6. Verification, Holdouts & Browser QA"
            right={
              <Button
                label="Add Check"
                icon={<Plus size={15} />}
                variant="secondary"
                size="sm"
                onClick={addCmd}
              />
            }
          />

          <VStack gap={2}>
            {config.verification.commands.map((cmd, idx) => (
              <HStack key={idx} gap={2} align="end" wrap="wrap">
                <TextInput
                  label="Check name"
                  startIcon={<ClipboardCheck size={15} />}
                  value={cmd.name}
                  onChange={(name) => updateCmd(idx, { name })}
                />
                <TextInput
                  label="Shell command"
                  startIcon={<Terminal size={15} />}
                  value={cmd.run}
                  onChange={(run) => updateCmd(idx, { run })}
                />
                <Switch
                  label="Required"
                  labelIcon={<ShieldCheck size={14} />}
                  value={cmd.required}
                  onChange={(required) => updateCmd(idx, { required })}
                />
                <Button
                  label="Remove"
                  icon={<Trash2 size={14} />}
                  variant="ghost"
                  size="sm"
                  onClick={() => removeCmd(idx)}
                />
              </HStack>
            ))}
          </VStack>

          <Card padding={3}>
            <VStack gap={3}>
              <HStack justify="between" align="center" wrap="wrap" gap={2}>
                <HStack gap={2} align="center">
                  <IconBadge icon={Lock} size="sm" tone="neutral" />
                  <Text weight="semibold">External Holdout Scenarios (Read-Only)</Text>
                  <Badge
                    label="Anti-reward-hacking"
                    icon={<ShieldCheck size={12} />}
                    variant="info"
                  />
                </HStack>
                <Switch
                  label="Enable holdouts"
                  labelIcon={<FolderLock size={15} />}
                  value={config.verification.holdouts.enabled}
                  onChange={(enabled) =>
                    onChange({
                      ...config,
                      verification: {
                        ...config.verification,
                        holdouts: { ...config.verification.holdouts, enabled },
                      },
                    })
                  }
                />
              </HStack>
              {config.verification.holdouts.enabled && (
                <HStack gap={3} wrap="wrap">
                  <TextInput
                    label="External holdout path (outside repo worktree)"
                    startIcon={<FolderLock size={15} />}
                    value={config.verification.holdouts.externalPath}
                    onChange={(externalPath) =>
                      onChange({
                        ...config,
                        verification: {
                          ...config.verification,
                          holdouts: { ...config.verification.holdouts, externalPath },
                        },
                      })
                    }
                    placeholder="../my-repo-holdouts"
                  />
                  <TextInput
                    label="Holdout test command"
                    startIcon={<Terminal size={15} />}
                    value={config.verification.holdouts.runCommand}
                    onChange={(runCommand) =>
                      onChange({
                        ...config,
                        verification: {
                          ...config.verification,
                          holdouts: { ...config.verification.holdouts, runCommand },
                        },
                      })
                    }
                    placeholder="bun test ../my-repo-holdouts"
                  />
                </HStack>
              )}
            </VStack>
          </Card>

          <Card padding={3}>
            <VStack gap={3}>
              <HStack justify="between" align="center" wrap="wrap" gap={2}>
                <HStack gap={2} align="center">
                  <IconBadge icon={Monitor} size="sm" tone="neutral" />
                  <Text weight="semibold">Orca Browser QA</Text>
                </HStack>
                <Switch
                  label="Enable browser QA"
                  labelIcon={<Globe size={15} />}
                  value={config.verification.browserQa.enabled}
                  onChange={(enabled) =>
                    onChange({
                      ...config,
                      verification: {
                        ...config.verification,
                        browserQa: { ...config.verification.browserQa, enabled },
                      },
                    })
                  }
                />
              </HStack>
              {config.verification.browserQa.enabled && (
                <HStack gap={3} wrap="wrap">
                  <TextInput
                    label="App start command"
                    startIcon={<Terminal size={15} />}
                    value={config.verification.browserQa.startCommand}
                    onChange={(startCommand) =>
                      onChange({
                        ...config,
                        verification: {
                          ...config.verification,
                          browserQa: { ...config.verification.browserQa, startCommand },
                        },
                      })
                    }
                  />
                  <TextInput
                    label="URL to verify"
                    startIcon={<Link size={15} />}
                    value={config.verification.browserQa.url}
                    onChange={(url) =>
                      onChange({
                        ...config,
                        verification: {
                          ...config.verification,
                          browserQa: { ...config.verification.browserQa, url },
                        },
                      })
                    }
                  />
                  <Switch
                    label="Attach screenshots to PR"
                    labelIcon={<Camera size={15} />}
                    value={config.verification.browserQa.captureScreenshots}
                    onChange={(captureScreenshots) =>
                      onChange({
                        ...config,
                        verification: {
                          ...config.verification,
                          browserQa: { ...config.verification.browserQa, captureScreenshots },
                        },
                      })
                    }
                  />
                </HStack>
              )}
            </VStack>
          </Card>
        </VStack>
      </Card>
    );
  }

  if (stage === "review") {
    return (
      <Card padding={4}>
        <VStack gap={4}>
          <StageHeader
            stage="review"
            heading="7. Independent Review Stage"
            right={
              <Switch
                label="Enable independent reviewer"
                labelIcon={<ScanEye size={15} />}
                value={config.review.enabled}
                onChange={(enabled) =>
                  onChange({ ...config, review: { ...config.review, enabled } })
                }
              />
            }
          />
          <HStack gap={3} wrap="wrap">
            <Selector
              label="Reviewer agent (installed)"
              startIcon={<Bot size={15} />}
              options={agents}
              value={config.review.agent}
              isDisabled={!config.review.enabled}
              onChange={(v) =>
                v && onChange({ ...config, review: { ...config.review, agent: v } })
              }
            />
            <TextInput
              label="Model override (optional)"
              startIcon={<Cpu size={15} />}
              value={config.review.model}
              isDisabled={!config.review.enabled}
              onChange={(model) => onChange({ ...config, review: { ...config.review, model } })}
              placeholder="Agent default"
            />
            <Selector
              label="Reasoning effort"
              options={EFFORT_OPTIONS}
              value={config.review.effort}
              isDisabled={!config.review.enabled}
              onChange={(v) =>
                v &&
                onChange({
                  ...config,
                  review: { ...config.review, effort: v as FactoryConfig["review"]["effort"] },
                })
              }
            />
            <TextInput
              label="Max review rounds"
              startIcon={<Repeat size={15} />}
              inputMode="numeric"
              value={String(config.review.maxRounds)}
              isDisabled={!config.review.enabled}
              onChange={(v) =>
                onChange({
                  ...config,
                  review: { ...config.review, maxRounds: Math.max(1, Number(v) || 1) },
                })
              }
            />
          </HStack>
          <TextArea
            label="Review checklist (one criterion per line)"
            startIcon={<ListChecks size={15} />}
            value={config.review.checklist.join("\n")}
            isDisabled={!config.review.enabled}
            onChange={(val) =>
              onChange({ ...config, review: { ...config.review, checklist: splitLines(val) } })
            }
          />
          <Switch
            label="Include review summary in PR description"
            labelIcon={<MessageSquareText size={15} />}
            value={config.review.postSummaryToPr}
            isDisabled={!config.review.enabled}
            onChange={(postSummaryToPr) =>
              onChange({ ...config, review: { ...config.review, postSummaryToPr } })
            }
          />
        </VStack>
      </Card>
    );
  }

  if (stage === "publishing") {
    return (
      <Card padding={4}>
        <VStack gap={4}>
          <StageHeader stage="publishing" heading="8. Publishing & PR Policy" />
          <HStack gap={4} wrap="wrap">
            <Switch
              label="Open as Draft PR"
              labelIcon={<GitPullRequestDraft size={15} />}
              value={config.publishing.draftPr}
              onChange={(draftPr) =>
                onChange({ ...config, publishing: { ...config.publishing, draftPr } })
              }
            />
            <Switch
              label="Include verification log in PR body"
              labelIcon={<FileCheck2 size={15} />}
              value={config.publishing.includeVerificationLog}
              onChange={(includeVerificationLog) =>
                onChange({
                  ...config,
                  publishing: { ...config.publishing, includeVerificationLog },
                })
              }
            />
          </HStack>
          <HStack gap={3} wrap="wrap">
            <TextInput
              label="PR title template"
              startIcon={<Type size={15} />}
              value={config.publishing.titleTemplate}
              onChange={(titleTemplate) =>
                onChange({ ...config, publishing: { ...config.publishing, titleTemplate } })
              }
            />
            <TextInput
              label="PR labels (comma-separated)"
              startIcon={<Tags size={15} />}
              value={config.publishing.prLabels.join(", ")}
              onChange={(v) =>
                onChange({
                  ...config,
                  publishing: { ...config.publishing, prLabels: splitComma(v) },
                })
              }
            />
            <TextInput
              label="Auto-request reviewers (comma-separated)"
              startIcon={<Users size={15} />}
              value={config.publishing.reviewers.join(", ")}
              onChange={(v) =>
                onChange({
                  ...config,
                  publishing: { ...config.publishing, reviewers: splitComma(v) },
                })
              }
            />
          </HStack>
          <Selector
            label="Merge gate policy"
            options={MERGE_POLICY_OPTIONS}
            value={config.publishing.mergePolicy}
            onChange={(v) =>
              v &&
              onChange({
                ...config,
                publishing: {
                  ...config.publishing,
                  mergePolicy: v as FactoryConfig["publishing"]["mergePolicy"],
                },
              })
            }
          />

          <Card padding={3}>
            <VStack gap={3}>
              <HStack justify="between" align="center" wrap="wrap" gap={2}>
                <HStack gap={2} align="center">
                  <IconBadge icon={Globe} size="sm" tone="neutral" />
                  <Text weight="semibold">Preview URL</Text>
                  {config.publishing.preview.enabled && (
                    <Badge
                      label={config.publishing.preview.required ? "Required" : "Optional"}
                      icon={<ShieldCheck size={12} />}
                      variant={config.publishing.preview.required ? "warning" : "info"}
                    />
                  )}
                </HStack>
                <Switch
                  label="Build & attach preview URL"
                  labelIcon={<Globe size={15} />}
                  value={config.publishing.preview.enabled}
                  onChange={(enabled) =>
                    onChange({
                      ...config,
                      publishing: {
                        ...config.publishing,
                        preview: { ...config.publishing.preview, enabled },
                      },
                    })
                  }
                />
              </HStack>

              {config.publishing.preview.enabled && (
                <VStack gap={3}>
                  <Selector
                    label="Preview hosting mode"
                    options={PREVIEW_MODE_OPTIONS}
                    value={config.publishing.preview.mode}
                    onChange={(v) =>
                      v &&
                      onChange({
                        ...config,
                        publishing: {
                          ...config.publishing,
                          preview: {
                            ...config.publishing.preview,
                            mode: v as FactoryConfig["publishing"]["preview"]["mode"],
                          },
                        },
                      })
                    }
                  />

                  <Switch
                    label="Require preview build to succeed before opening PR"
                    labelIcon={<ShieldCheck size={15} />}
                    value={config.publishing.preview.required}
                    onChange={(required) =>
                      onChange({
                        ...config,
                        publishing: {
                          ...config.publishing,
                          preview: { ...config.publishing.preview, required },
                        },
                      })
                    }
                  />

                  {config.publishing.preview.mode === "local-static" && (
                    <>
                      <HStack gap={3} wrap="wrap">
                        <TextInput
                          label="Build command"
                          startIcon={<Terminal size={15} />}
                          value={config.publishing.preview.buildCommand}
                          onChange={(buildCommand) =>
                            onChange({
                              ...config,
                              publishing: {
                                ...config.publishing,
                                preview: { ...config.publishing.preview, buildCommand },
                              },
                            })
                          }
                          placeholder="npm run build"
                        />
                        <TextInput
                          label="Output directory"
                          startIcon={<FolderOutput size={15} />}
                          value={config.publishing.preview.outputDir}
                          onChange={(outputDir) =>
                            onChange({
                              ...config,
                              publishing: {
                                ...config.publishing,
                                preview: { ...config.publishing.preview, outputDir },
                              },
                            })
                          }
                          placeholder="dist"
                        />
                        <TextInput
                          label="Factory server base URL"
                          startIcon={<Link size={15} />}
                          value={config.publishing.preview.baseUrl}
                          onChange={(baseUrl) =>
                            onChange({
                              ...config,
                              publishing: {
                                ...config.publishing,
                                preview: { ...config.publishing.preview, baseUrl },
                              },
                            })
                          }
                          placeholder="http://127.0.0.1:4820"
                        />
                      </HStack>
                      <Banner
                        status="info"
                        title="Static builds are snapshotted into ~/.orca-factory/previews/<run-id>/ and served at /previews/<run-id>/ (also reachable over Tailscale) so previews survive worktree cleanup."
                      />
                    </>
                  )}

                  {config.publishing.preview.mode === "custom-command" && (
                    <HStack gap={3} wrap="wrap">
                      <TextInput
                        label="Deploy / preview command"
                        startIcon={<Terminal size={15} />}
                        value={config.publishing.preview.deployCommand}
                        onChange={(deployCommand) =>
                          onChange({
                            ...config,
                            publishing: {
                              ...config.publishing,
                              preview: { ...config.publishing.preview, deployCommand },
                            },
                          })
                        }
                        placeholder="npx wrangler pages deploy dist"
                      />
                      <TextInput
                        label="URL extraction regex"
                        startIcon={<Regex size={15} />}
                        value={config.publishing.preview.urlPattern}
                        onChange={(urlPattern) =>
                          onChange({
                            ...config,
                            publishing: {
                              ...config.publishing,
                              preview: { ...config.publishing.preview, urlPattern },
                            },
                          })
                        }
                        placeholder="https?://[^\s&quot;'&lt;&gt;]+"
                      />
                    </HStack>
                  )}

                  {config.publishing.preview.mode === "local-server" && (
                    <HStack gap={3} wrap="wrap">
                      <TextInput
                        label="Server start command"
                        startIcon={<Terminal size={15} />}
                        value={config.publishing.preview.startCommand}
                        onChange={(startCommand) =>
                          onChange({
                            ...config,
                            publishing: {
                              ...config.publishing,
                              preview: { ...config.publishing.preview, startCommand },
                            },
                          })
                        }
                        placeholder="npm run dev"
                      />
                      <TextInput
                        label="Preview server URL"
                        startIcon={<Link size={15} />}
                        value={config.publishing.preview.serverUrl}
                        onChange={(serverUrl) =>
                          onChange({
                            ...config,
                            publishing: {
                              ...config.publishing,
                              preview: { ...config.publishing.preview, serverUrl },
                            },
                          })
                        }
                        placeholder="http://127.0.0.1:3000"
                      />
                      <TextInput
                        label="Health check path"
                        startIcon={<HeartPulse size={15} />}
                        value={config.publishing.preview.healthCheckPath}
                        onChange={(healthCheckPath) =>
                          onChange({
                            ...config,
                            publishing: {
                              ...config.publishing,
                              preview: { ...config.publishing.preview, healthCheckPath },
                            },
                          })
                        }
                        placeholder="/"
                      />
                    </HStack>
                  )}
                </VStack>
              )}
            </VStack>
          </Card>
        </VStack>
      </Card>
    );
  }

  return (
    <Card padding={4}>
      <VStack gap={4}>
        <StageHeader
          stage="prWatch"
          heading="9. Post-PR CI & Review Watch (`watch-pr`)"
          right={
            <Switch
              label="Enable post-PR watch"
              labelIcon={<Radar size={15} />}
              value={config.prWatch.enabled}
              onChange={(enabled) =>
                onChange({ ...config, prWatch: { ...config.prWatch, enabled } })
              }
            />
          }
        />
        <HStack gap={3} wrap="wrap">
          <TextInput
            label="Orca Bot name (with GitHub connector)"
            startIcon={<Bot size={15} />}
            value={config.prWatch.botName ?? ""}
            isDisabled={!config.prWatch.enabled}
            onChange={(v) =>
              onChange({ ...config, prWatch: { ...config.prWatch, botName: v || null } })
            }
            placeholder="e.g. ranger"
          />
          <Selector
            label="Fixer agent (installed)"
            startIcon={<Wrench size={15} />}
            options={agents}
            value={config.prWatch.agent}
            isDisabled={!config.prWatch.enabled}
            onChange={(v) =>
              v && onChange({ ...config, prWatch: { ...config.prWatch, agent: v } })
            }
          />
          <TextInput
            label="Watch window (minutes)"
            startIcon={<Clock size={15} />}
            inputMode="numeric"
            value={String(config.prWatch.watchWindowMinutes)}
            isDisabled={!config.prWatch.enabled}
            onChange={(v) =>
              onChange({
                ...config,
                prWatch: { ...config.prWatch, watchWindowMinutes: Number(v) || 120 },
              })
            }
          />
        </HStack>
        <HStack gap={4} wrap="wrap">
          <Switch
            label="Auto-fix failing CI"
            labelIcon={<Wrench size={15} />}
            value={config.prWatch.autoFixCi}
            isDisabled={!config.prWatch.enabled}
            onChange={(autoFixCi) =>
              onChange({ ...config, prWatch: { ...config.prWatch, autoFixCi } })
            }
          />
          <Switch
            label="Auto-resolve merge conflicts"
            labelIcon={<GitMerge size={15} />}
            value={config.prWatch.autoResolveConflicts}
            isDisabled={!config.prWatch.enabled}
            onChange={(autoResolveConflicts) =>
              onChange({ ...config, prWatch: { ...config.prWatch, autoResolveConflicts } })
            }
          />
          <Switch
            label="Respond to human review comments"
            labelIcon={<MessageSquareReply size={15} />}
            value={config.prWatch.respondToReviewComments}
            isDisabled={!config.prWatch.enabled}
            onChange={(respondToReviewComments) =>
              onChange({ ...config, prWatch: { ...config.prWatch, respondToReviewComments } })
            }
          />
        </HStack>
      </VStack>
    </Card>
  );
}
