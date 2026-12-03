import { z } from "zod";

export const effortSchema = z.enum(["low", "medium", "high"]);
export const isolationTierSchema = z.enum([
  "local-worktree",
  "docker-recipe",
  "cloud-recipe",
]);
export const intakeSourceSchema = z.enum(["github", "jira", "linear"]);
export const triggerModeSchema = z.enum(["precheck", "bot_event", "webhook"]);
export const setupPolicySchema = z.enum(["run", "skip", "inherit"]);
export const mergePolicySchema = z.enum(["human", "auto_when_green"]);
export const previewModeSchema = z.enum(["local-static", "custom-command", "local-server"]);

export const previewConfigSchema = z.object({
  enabled: z.boolean().default(false),
  mode: previewModeSchema.default("local-static"),
  required: z.boolean().default(false),
  buildCommand: z.string().default("npm run build"),
  outputDir: z.string().default("dist"),
  baseUrl: z.string().default("http://127.0.0.1:4820"),
  deployCommand: z.string().default(""),
  urlPattern: z.string().default("https?://[^\\s\"'<>]+"),
  startCommand: z.string().default("npm run dev"),
  serverUrl: z.string().default("http://127.0.0.1:3000"),
  healthCheckPath: z.string().default("/"),
});

export const verificationCommandSchema = z.object({
  name: z.string().min(1, "Check name is required"),
  run: z.string().min(1, "Command is required"),
  required: z.boolean().default(true),
});

export const factoryConfigSchema = z.object({
  version: z.literal(1).default(1),
  id: z
    .string()
    .min(1, "Factory ID is required")
    .regex(/^[a-z0-9][a-z0-9-_]*$/, "Use lowercase letters, numbers, hyphens, or underscores"),
  name: z.string().min(1, "Factory name is required"),
  enabled: z.boolean().default(true),

  repo: z.object({
    orcaSelector: z.string().min(1, "Select a repository registered in Orca"),
    localPath: z.string().default(""),
    github: z.string().default(""),
    defaultBaseBranch: z.string().min(1).default("main"),
  }),

  // Stage 1: Intake & Triggers
  intake: z.object({
    source: intakeSourceSchema.default("github"),
    triggerMode: triggerModeSchema.default("precheck"),
    schedule: z.string().min(1).default("*/5 * * * *"),
    botName: z.string().nullable().default(null),
    eventRule: z.string().default("github.issue_opened"),
    github: z.object({
      labels: z.object({
        trigger: z.string().default("factory:ready"),
        inProgress: z.string().default("factory:in-progress"),
        inReview: z.string().default("factory:in-review"),
        needsInfo: z.string().default("factory:needs-info"),
        failed: z.string().default("factory:failed"),
      }),
    }),
    jira: z.object({
      connection: z.string().nullable().default(null),
      projectKey: z.string().default(""),
      jql: z.string().default('labels = "factory-ready" AND status = "To Do"'),
      transitions: z.object({
        inProgress: z.string().default("In Progress"),
        inReview: z.string().default("In Review"),
        needsInfo: z.string().default("Needs Info"),
      }),
      commentPrLink: z.boolean().default(true),
    }),
    authors: z.object({
      allow: z.array(z.string()).default([]),
      block: z.array(z.string()).default([]),
    }),
    maxConcurrentRuns: z.number().int().min(1).max(10).default(1),
  }),

  // Stage 2: Security & Guardrails
  guardrails: z.object({
    fenceUntrustedInput: z.boolean().default(true),
    protectedPaths: z.array(z.string()).default([".github/workflows/**", "**/.env*"]),
    maxChangedFiles: z.number().int().min(1).max(500).default(25),
    maxChangedLines: z.number().int().min(10).max(50000).default(1500),
    timeoutMinutes: z.number().int().min(5).max(360).default(45),
    allowForcePush: z.boolean().default(false),
    allowPushToBaseBranch: z.boolean().default(false),
  }),

  // Stage 3: Workspace & Environment Isolation
  workspace: z.object({
    isolationTier: isolationTierSchema.default("local-worktree"),
    mode: z.enum(["new-per-run", "existing"]).default("new-per-run"),
    branchTemplate: z.string().min(1).default("factory/issue-{{number}}-{{slug}}"),
    setupPolicy: setupPolicySchema.default("run"),
    environmentRecipe: z.string().nullable().default(null),
    cleanupOnMerge: z.boolean().default(true),
  }),

  // Stage 4: Triage & Spec Gate
  triage: z.object({
    enabled: z.boolean().default(true),
    agent: z.string().min(1).default("claude"),
    model: z.string().default(""),
    effort: effortSchema.default("medium"),
    commentOnAmbiguous: z.boolean().default(true),
    autoResumeOnReply: z.boolean().default(true),
    alwaysAskBeforeImplement: z.boolean().default(false),
    requireAcceptanceCriteria: z.boolean().default(false),
    customInstructions: z.string().default(""),
  }),

  // Stage 5: Implementation Stage
  implementer: z.object({
    agent: z.string().min(1).default("codex"),
    model: z.string().default(""),
    effort: effortSchema.default("high"),
    extraAgentArgs: z.string().default(""),
    contextFiles: z.array(z.string()).default(["AGENTS.md", "CLAUDE.md"]),
    maxRetries: z.number().int().min(0).max(10).default(3),
    promptTemplate: z.string().default(""),
  }),

  // Stage 6: Verification & Quality Gates
  verification: z.object({
    commands: z.array(verificationCommandSchema).default([
      { name: "Lint", run: "npm run lint", required: true },
      { name: "Tests", run: "npm test", required: true },
    ]),
    holdouts: z.object({
      enabled: z.boolean().default(false),
      externalPath: z.string().default(""),
      runCommand: z.string().default(""),
    }),
    browserQa: z.object({
      enabled: z.boolean().default(false),
      startCommand: z.string().default(""),
      url: z.string().default("http://localhost:3000"),
      captureScreenshots: z.boolean().default(true),
    }),
  }),

  // Stage 7: Independent Review
  review: z.object({
    enabled: z.boolean().default(true),
    agent: z.string().min(1).default("claude"),
    model: z.string().default(""),
    effort: effortSchema.default("high"),
    maxRounds: z.number().int().min(1).max(5).default(2),
    checklist: z.array(z.string()).default([
      "Matches issue acceptance criteria",
      "No regressions or broken backward compatibility",
      "No secret leakage or unsafe handling of untrusted input",
    ]),
    postSummaryToPr: z.boolean().default(true),
  }),

  // Stage 8: Publishing & PR Policy
  publishing: z.object({
    draftPr: z.boolean().default(true),
    titleTemplate: z.string().min(1).default("fix(#{{number}}): {{title}}"),
    includeVerificationLog: z.boolean().default(true),
    includeReviewSummary: z.boolean().default(true),
    reviewers: z.array(z.string()).default([]),
    prLabels: z.array(z.string()).default(["factory-pr"]),
    mergePolicy: mergePolicySchema.default("human"),
    preview: previewConfigSchema.prefault({}),
  }),

  // Stage 9: Post-PR CI & Review Watch
  prWatch: z.object({
    enabled: z.boolean().default(false),
    botName: z.string().nullable().default(null),
    agent: z.string().min(1).default("codex"),
    model: z.string().default(""),
    effort: effortSchema.default("medium"),
    autoFixCi: z.boolean().default(true),
    autoResolveConflicts: z.boolean().default(true),
    respondToReviewComments: z.boolean().default(true),
    watchWindowMinutes: z.number().int().min(15).max(1440).default(120),
  }),
});

export type FactoryConfig = z.infer<typeof factoryConfigSchema>;
export type FactoryConfigInput = z.input<typeof factoryConfigSchema>;

export type StageId =
  | "intake"
  | "guardrails"
  | "workspace"
  | "triage"
  | "implementer"
  | "verification"
  | "review"
  | "publishing"
  | "prWatch";

export interface StageMeta {
  id: StageId;
  step: number;
  title: string;
  shortTitle: string;
  description: string;
}

export const FACTORY_STAGES: readonly StageMeta[] = [
  {
    id: "intake",
    step: 1,
    title: "Intake & Triggers",
    shortTitle: "Intake",
    description: "Choose GitHub Issues or Jira, trigger mode, labels/JQL, and filters.",
  },
  {
    id: "guardrails",
    step: 2,
    title: "Security & Guardrails",
    shortTitle: "Guardrails",
    description: "Prompt-injection fencing, protected paths, diff limits, and merge locks.",
  },
  {
    id: "workspace",
    step: 3,
    title: "Workspace & Sandboxing",
    shortTitle: "Sandbox",
    description: "3-tier isolation (local worktree, Docker recipe, cloud VM) and branch rules.",
  },
  {
    id: "triage",
    step: 4,
    title: "Triage & Spec Gate",
    shortTitle: "Triage",
    description: "Check issue clarity before coding; ask clarifying questions if ambiguous.",
  },
  {
    id: "implementer",
    step: 5,
    title: "Implementation Loop",
    shortTitle: "Implement",
    description: "Installed coding agent, model, effort, context files, and retry budget.",
  },
  {
    id: "verification",
    step: 6,
    title: "Verification & Holdouts",
    shortTitle: "Verify",
    description: "Deterministic lint/test/build checks, external holdout scenarios, and browser QA.",
  },
  {
    id: "review",
    step: 7,
    title: "Independent Review",
    shortTitle: "Review",
    description: "A separate installed agent audits the diff before any PR is opened.",
  },
  {
    id: "publishing",
    step: 8,
    title: "Publishing & PR Policy",
    shortTitle: "Publish",
    description: "Draft vs ready PR, preview URLs, templates, labels, reviewers, and merge gate.",
  },
  {
    id: "prWatch",
    step: 9,
    title: "Post-PR CI & Watch",
    shortTitle: "CI Watch",
    description: "Attach Orca watch-pr to auto-fix CI failures, conflicts, and review comments.",
  },
] as const;

export function createDefaultFactory(overrides: {
  id: string;
  name: string;
  orcaSelector: string;
  localPath?: string;
  github?: string;
}): FactoryConfig {
  return factoryConfigSchema.parse({
    version: 1,
    id: overrides.id,
    name: overrides.name,
    enabled: true,
    repo: {
      orcaSelector: overrides.orcaSelector,
      localPath: overrides.localPath ?? "",
      github: overrides.github ?? "",
      defaultBaseBranch: "main",
    },
    intake: {
      github: { labels: {} },
      jira: { transitions: {} },
      authors: {},
    },
    guardrails: {},
    workspace: {},
    triage: {},
    implementer: {},
    verification: {
      holdouts: {},
      browserQa: {},
    },
    review: {},
    publishing: {},
    prWatch: {},
  });
}

export function applyInstalledAgentDefaults(
  config: FactoryConfig,
  agents?: ReadonlyArray<{ id: string; installed: boolean }>,
): FactoryConfig {
  const installedIds: string[] = [];
  const seen = new Set<string>();
  for (const agent of agents ?? []) {
    const id = agent.id.trim();
    if (agent.installed && id && !seen.has(id)) {
      seen.add(id);
      installedIds.push(id);
    }
  }

  if (installedIds.length === 0) return config;

  const fallback = installedIds[0]!;
  const resolve = (current: string, preferOtherThan?: string): string => {
    if (seen.has(current)) return current;
    if (preferOtherThan) {
      const alternate = installedIds.find((id) => id !== preferOtherThan);
      if (alternate) return alternate;
    }
    return fallback;
  };

  const implementerAgent = resolve(config.implementer.agent);
  const triageAgent = resolve(config.triage.agent);
  const reviewAgent = resolve(config.review.agent, implementerAgent);
  const prWatchAgent = resolve(config.prWatch.agent);

  return {
    ...config,
    triage: { ...config.triage, agent: triageAgent },
    implementer: { ...config.implementer, agent: implementerAgent },
    review: { ...config.review, agent: reviewAgent },
    prWatch: { ...config.prWatch, agent: prWatchAgent },
  };
}

export type SyncStatus = "in_sync" | "drifted" | "not_deployed" | "paused";

export interface FactorySyncState {
  orcaAutomationId: string | null;
  lastAppliedHash: string | null;
  lastAppliedAt: string | null;
}

export interface FactoryRecord {
  config: FactoryConfig;
  sync: FactorySyncState;
  status: SyncStatus;
  hasRepoFile: boolean;
}
