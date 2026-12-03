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
import type { FactoryConfig, StageId } from "@orca-software-factory/core";
import { Plus, Trash2 } from "lucide-react";
import type { DiscoveryData } from "../api.ts";

const EFFORT_OPTIONS = [
  { value: "low", label: "Low" },
  { value: "medium", label: "Medium" },
  { value: "high", label: "High" },
];

const TRIGGER_OPTIONS = [
  { value: "precheck", label: "Scheduled precheck (works for your own issues)" },
  { value: "bot_event", label: "Orca Bot event (teammates' issues / @mentions)" },
  { value: "webhook", label: "Orca Bot webhook (instant push for any author)" },
];

const ISOLATION_OPTIONS = [
  { value: "local-worktree", label: "Tier 1 — Local Worktree + OS Sandbox (personal repos)" },
  { value: "docker-recipe", label: "Tier 2 — Local Docker Container via Orca Recipe (recommended)" },
  { value: "cloud-recipe", label: "Tier 3 — Ephemeral Cloud VM via Orca Recipe (public repos)" },
];

const SETUP_POLICY_OPTIONS = [
  { value: "run", label: "Run repo setup hook" },
  { value: "skip", label: "Skip repo setup hook" },
  { value: "inherit", label: "Inherit repo default" },
];

const MERGE_POLICY_OPTIONS = [
  { value: "human", label: "Human approval required (default)" },
  { value: "auto_when_green", label: "Auto-merge when all CI checks pass" },
];

function agentOptions(discovery?: DiscoveryData) {
  const list = discovery?.agents ?? [];
  const defaults = ["claude", "codex", "antigravity", "cursor"];
  const map = new Map<string, string>();
  for (const a of list) {
    map.set(a.id, a.installed ? `${a.name} (installed)` : `${a.name} (not detected)`);
  }
  for (const id of defaults) {
    if (!map.has(id)) map.set(id, id);
  }
  return Array.from(map.entries()).map(([value, label]) => ({ value, label }));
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
  }));

  if (stage === "intake") {
    return (
      <Card padding={4}>
        <VStack gap={4}>
          <Heading level={3}>1. Intake & Triggers</Heading>
          <HStack gap={2} wrap="wrap" align="center">
            <Button
              label="GitHub Issues"
              variant={config.intake.source === "github" ? "primary" : "secondary"}
              onClick={() =>
                onChange({ ...config, intake: { ...config.intake, source: "github" } })
              }
            />
            <Button
              label="Jira (Orca Connector)"
              variant={config.intake.source === "jira" ? "primary" : "secondary"}
              onClick={() =>
                onChange({ ...config, intake: { ...config.intake, source: "jira" } })
              }
            />
            <Tooltip content="Linear pickers are modeled in the schema and planned for Phase 2.">
              <span>
                <Button label="Linear (Soon)" variant="secondary" isDisabled />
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
                value={config.intake.botName ?? ""}
                onChange={(v) =>
                  onChange({ ...config, intake: { ...config.intake, botName: v || null } })
                }
                placeholder="e.g. ranger"
              />
              <TextInput
                label="Event rule"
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
              <Text weight="semibold">GitHub Label State Machine</Text>
              <HStack gap={3} wrap="wrap">
                <TextInput
                  label="GitHub repo (owner/name)"
                  value={config.repo.github}
                  onChange={(github) => onChange({ ...config, repo: { ...config.repo, github } })}
                  placeholder="owner/repo"
                />
                <TextInput
                  label="Trigger label"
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
              <Text weight="semibold">Jira Queue & Transitions (via `orca jira`)</Text>
              {jiraConnections.length > 0 ? (
                <Selector
                  label="Saved Jira connection"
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
          <Heading level={3}>2. Security & Guardrails</Heading>
          <Switch
            label="Fence untrusted input (treat issue titles, bodies, and comments strictly as data)"
            value={config.guardrails.fenceUntrustedInput}
            onChange={(fenceUntrustedInput) =>
              onChange({ ...config, guardrails: { ...config.guardrails, fenceUntrustedInput } })
            }
          />
          <TextArea
            label="Protected paths (one glob per line — agent is forbidden from editing)"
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
              value={config.guardrails.allowForcePush}
              onChange={(allowForcePush) =>
                onChange({ ...config, guardrails: { ...config.guardrails, allowForcePush } })
              }
            />
            <Switch
              label="Allow direct push to base branch"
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
          <Heading level={3}>3. Workspace & Sandboxing</Heading>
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
              value={config.repo.defaultBaseBranch}
              onChange={(defaultBaseBranch) =>
                onChange({ ...config, repo: { ...config.repo, defaultBaseBranch } })
              }
            />
            <TextInput
              label="Branch naming template"
              value={config.workspace.branchTemplate}
              onChange={(branchTemplate) =>
                onChange({ ...config, workspace: { ...config.workspace, branchTemplate } })
              }
            />
            {config.workspace.isolationTier !== "local-worktree" && (
              <TextInput
                label="Orca environment recipe ID"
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
          <HStack justify="between" align="center">
            <Heading level={3}>4. Triage & Spec Gate</Heading>
            <Switch
              label="Enable triage gate"
              value={config.triage.enabled}
              onChange={(enabled) =>
                onChange({ ...config, triage: { ...config.triage, enabled } })
              }
            />
          </HStack>
          <HStack gap={3} wrap="wrap">
            <Selector
              label="Triage agent (installed)"
              options={agents}
              value={config.triage.agent}
              isDisabled={!config.triage.enabled}
              onChange={(v) =>
                v && onChange({ ...config, triage: { ...config.triage, agent: v } })
              }
            />
            <TextInput
              label="Model override (optional)"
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
            value={config.triage.commentOnAmbiguous}
            isDisabled={!config.triage.enabled}
            onChange={(commentOnAmbiguous) =>
              onChange({ ...config, triage: { ...config.triage, commentOnAmbiguous } })
            }
          />
          <Switch
            label="Require explicit acceptance criteria before coding"
            value={config.triage.requireAcceptanceCriteria}
            isDisabled={!config.triage.enabled}
            onChange={(requireAcceptanceCriteria) =>
              onChange({ ...config, triage: { ...config.triage, requireAcceptanceCriteria } })
            }
          />
          <TextArea
            label="Extra triage rules (optional)"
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
          <Heading level={3}>5. Implementation Stage (Coder Loop)</Heading>
          <HStack gap={3} wrap="wrap">
            <Selector
              label="Implementer agent (installed)"
              options={agents}
              value={config.implementer.agent}
              onChange={(v) =>
                v && onChange({ ...config, implementer: { ...config.implementer, agent: v } })
              }
            />
            <TextInput
              label="Model override (optional)"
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
            value={config.implementer.extraAgentArgs}
            onChange={(extraAgentArgs) =>
              onChange({ ...config, implementer: { ...config.implementer, extraAgentArgs } })
            }
            placeholder="--add-dir docs"
          />
          <TextArea
            label="Additional implementation prompt instructions (optional)"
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
          <HStack justify="between" align="center">
            <Heading level={3}>6. Verification, Holdouts & Browser QA</Heading>
            <Button label="Add Check" icon={<Plus size={15} />} variant="secondary" size="sm" onClick={addCmd} />
          </HStack>

          <VStack gap={2}>
            {config.verification.commands.map((cmd, idx) => (
              <HStack key={idx} gap={2} align="end" wrap="wrap">
                <TextInput
                  label="Check name"
                  value={cmd.name}
                  onChange={(name) => updateCmd(idx, { name })}
                />
                <TextInput
                  label="Shell command"
                  value={cmd.run}
                  onChange={(run) => updateCmd(idx, { run })}
                />
                <Switch
                  label="Required"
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
              <HStack justify="between" align="center">
                <HStack gap={2} align="center">
                  <Text weight="semibold">External Holdout Scenarios (Read-Only)</Text>
                  <Badge label="Anti-reward-hacking" variant="info" />
                </HStack>
                <Switch
                  label="Enable holdouts"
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
              <HStack justify="between" align="center">
                <Text weight="semibold">Orca Browser QA</Text>
                <Switch
                  label="Enable browser QA"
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
          <HStack justify="between" align="center">
            <Heading level={3}>7. Independent Review Stage</Heading>
            <Switch
              label="Enable independent reviewer"
              value={config.review.enabled}
              onChange={(enabled) =>
                onChange({ ...config, review: { ...config.review, enabled } })
              }
            />
          </HStack>
          <HStack gap={3} wrap="wrap">
            <Selector
              label="Reviewer agent (installed)"
              options={agents}
              value={config.review.agent}
              isDisabled={!config.review.enabled}
              onChange={(v) =>
                v && onChange({ ...config, review: { ...config.review, agent: v } })
              }
            />
            <TextInput
              label="Model override (optional)"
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
            value={config.review.checklist.join("\n")}
            isDisabled={!config.review.enabled}
            onChange={(val) =>
              onChange({ ...config, review: { ...config.review, checklist: splitLines(val) } })
            }
          />
          <Switch
            label="Include review summary in PR description"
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
          <Heading level={3}>8. Publishing & PR Policy</Heading>
          <HStack gap={4} wrap="wrap">
            <Switch
              label="Open as Draft PR"
              value={config.publishing.draftPr}
              onChange={(draftPr) =>
                onChange({ ...config, publishing: { ...config.publishing, draftPr } })
              }
            />
            <Switch
              label="Include verification log in PR body"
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
              value={config.publishing.titleTemplate}
              onChange={(titleTemplate) =>
                onChange({ ...config, publishing: { ...config.publishing, titleTemplate } })
              }
            />
            <TextInput
              label="PR labels (comma-separated)"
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
        </VStack>
      </Card>
    );
  }

  return (
    <Card padding={4}>
      <VStack gap={4}>
        <HStack justify="between" align="center">
          <Heading level={3}>9. Post-PR CI & Review Watch (`watch-pr`)</Heading>
          <Switch
            label="Enable post-PR watch"
            value={config.prWatch.enabled}
            onChange={(enabled) =>
              onChange({ ...config, prWatch: { ...config.prWatch, enabled } })
            }
          />
        </HStack>
        <HStack gap={3} wrap="wrap">
          <TextInput
            label="Orca Bot name (with GitHub connector)"
            value={config.prWatch.botName ?? ""}
            isDisabled={!config.prWatch.enabled}
            onChange={(v) =>
              onChange({ ...config, prWatch: { ...config.prWatch, botName: v || null } })
            }
            placeholder="e.g. ranger"
          />
          <Selector
            label="Fixer agent (installed)"
            options={agents}
            value={config.prWatch.agent}
            isDisabled={!config.prWatch.enabled}
            onChange={(v) =>
              v && onChange({ ...config, prWatch: { ...config.prWatch, agent: v } })
            }
          />
          <TextInput
            label="Watch window (minutes)"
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
            value={config.prWatch.autoFixCi}
            isDisabled={!config.prWatch.enabled}
            onChange={(autoFixCi) =>
              onChange({ ...config, prWatch: { ...config.prWatch, autoFixCi } })
            }
          />
          <Switch
            label="Auto-resolve merge conflicts"
            value={config.prWatch.autoResolveConflicts}
            isDisabled={!config.prWatch.enabled}
            onChange={(autoResolveConflicts) =>
              onChange({ ...config, prWatch: { ...config.prWatch, autoResolveConflicts } })
            }
          />
          <Switch
            label="Respond to human review comments"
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
