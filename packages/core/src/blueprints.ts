import { type FactoryConfig, createDefaultFactory } from "./schema.ts";

export interface FactoryBlueprint {
  id: string;
  name: string;
  tagline: string;
  recommendedTier: FactoryConfig["workspace"]["isolationTier"];
  config: Omit<FactoryConfig, "id" | "name" | "repo">;
}

function stripIdentity(cfg: FactoryConfig): Omit<FactoryConfig, "id" | "name" | "repo"> {
  const { id: _id, name: _name, repo: _repo, ...rest } = cfg;
  return rest;
}

export const BUILTIN_BLUEPRINTS: FactoryBlueprint[] = [
  {
    id: "solo-issue-to-pr",
    name: "Solo Dev Issue → PR",
    tagline: "Fast local worktree factory for personal repos. Polls your labeled GitHub issues every 5 minutes.",
    recommendedTier: "local-worktree",
    config: stripIdentity(
      createDefaultFactory({
        id: "solo-issue-to-pr",
        name: "Solo Dev Issue → PR",
        orcaSelector: "name:repo",
      }),
    ),
  },
  {
    id: "dark-factory-docker",
    name: "Full Dark Factory (Docker + Holdouts)",
    tagline: "Sandboxed Tier 2 Docker container with Triage, Implementer, external Holdout scenarios, Independent Reviewer, and PR Watch.",
    recommendedTier: "docker-recipe",
    config: (() => {
      const base = createDefaultFactory({
        id: "dark-factory-docker",
        name: "Full Dark Factory",
        orcaSelector: "name:repo",
      });
      base.workspace.isolationTier = "docker-recipe";
      base.workspace.environmentRecipe = "docker-dev";
      base.triage.enabled = true;
      base.triage.requireAcceptanceCriteria = true;
      base.verification.holdouts.enabled = true;
      base.verification.holdouts.externalPath = "../holdout-scenarios";
      base.verification.holdouts.runCommand = "npm run test:holdouts";
      base.review.enabled = true;
      base.review.maxRounds = 2;
      base.prWatch.enabled = true;
      return stripIdentity(base);
    })(),
  },
  {
    id: "jira-enterprise",
    name: "Jira Ticket → PR Factory",
    tagline: "Watches a Jira JQL queue via Orca's Jira connector, implements in a sandboxed container, and posts the PR link back to Jira.",
    recommendedTier: "docker-recipe",
    config: (() => {
      const base = createDefaultFactory({
        id: "jira-enterprise",
        name: "Jira Ticket → PR",
        orcaSelector: "name:repo",
      });
      base.intake.source = "jira";
      base.intake.triggerMode = "precheck";
      base.intake.jira.jql = 'labels = "factory-ready" AND status = "To Do"';
      base.intake.jira.commentPrLink = true;
      base.workspace.isolationTier = "docker-recipe";
      base.review.enabled = true;
      return stripIdentity(base);
    })(),
  },
  {
    id: "frontend-browser-qa",
    name: "Frontend + Browser QA Factory",
    tagline: "Implements UI issues, runs lint/tests, verifies the live app in Orca's embedded browser, and attaches screenshots to the PR.",
    recommendedTier: "local-worktree",
    config: (() => {
      const base = createDefaultFactory({
        id: "frontend-browser-qa",
        name: "Frontend + Browser QA",
        orcaSelector: "name:repo",
      });
      base.verification.browserQa.enabled = true;
      base.verification.browserQa.startCommand = "npm run dev";
      base.verification.browserQa.url = "http://localhost:3000";
      base.verification.browserQa.captureScreenshots = true;
      base.publishing.includeVerificationLog = true;
      return stripIdentity(base);
    })(),
  },
];
