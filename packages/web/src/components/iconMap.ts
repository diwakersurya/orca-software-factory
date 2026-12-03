import type {
  DoctorCheck,
  FactoryConfig,
  FactoryRecord,
  FactoryStageId,
  StageId,
  StageRunStatus,
} from "@orca-software-factory/core";
import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  CircleDashed,
  CircleDot,
  Clock,
  Cloud,
  Code2,
  Container,
  FlaskConical,
  FolderGit2,
  GitMerge,
  GitPullRequest,
  Globe,
  Inbox,
  Kanban,
  LayoutTemplate,
  Loader2,
  type LucideIcon,
  Monitor,
  PauseCircle,
  PlayCircle,
  Radar,
  Radio,
  ScanEye,
  ScanSearch,
  Server,
  ShieldCheck,
  SignalHigh,
  SignalLow,
  SignalMedium,
  SkipForward,
  Sparkles,
  Stethoscope,
  Terminal,
  UserCheck,
  Webhook,
  XCircle,
} from "lucide-react";

export const STAGE_ICONS: Record<StageId, LucideIcon> = {
  intake: Inbox,
  guardrails: ShieldCheck,
  workspace: Container,
  triage: ScanSearch,
  implementer: Code2,
  verification: FlaskConical,
  review: ScanEye,
  publishing: GitPullRequest,
  prWatch: Radar,
};

export const RUN_STAGE_ICONS: Record<FactoryStageId, LucideIcon> = {
  intake: STAGE_ICONS.intake,
  guardrails: STAGE_ICONS.guardrails,
  workspace: STAGE_ICONS.workspace,
  triage: STAGE_ICONS.triage,
  implement: STAGE_ICONS.implementer,
  verify: STAGE_ICONS.verification,
  review: STAGE_ICONS.review,
  publish: STAGE_ICONS.publishing,
  watch_pr: STAGE_ICONS.prWatch,
};

export const INTAKE_SOURCE_ICONS: Record<FactoryConfig["intake"]["source"], LucideIcon> = {
  github: CircleDot,
  jira: Kanban,
  linear: Sparkles,
};

export const TRIGGER_MODE_ICONS: Record<FactoryConfig["intake"]["triggerMode"], LucideIcon> = {
  precheck: Clock,
  bot_event: Bot,
  webhook: Webhook,
};

export const ISOLATION_TIER_ICONS: Record<FactoryConfig["workspace"]["isolationTier"], LucideIcon> = {
  "local-worktree": FolderGit2,
  "docker-recipe": Container,
  "cloud-recipe": Cloud,
};

export const SETUP_POLICY_ICONS: Record<FactoryConfig["workspace"]["setupPolicy"], LucideIcon> = {
  run: PlayCircle,
  skip: SkipForward,
  inherit: GitMerge,
};

export const EFFORT_ICONS: Record<FactoryConfig["implementer"]["effort"], LucideIcon> = {
  low: SignalLow,
  medium: SignalMedium,
  high: SignalHigh,
};

export const MERGE_POLICY_ICONS: Record<FactoryConfig["publishing"]["mergePolicy"], LucideIcon> = {
  human: UserCheck,
  auto_when_green: GitMerge,
};

export const PREVIEW_MODE_ICONS: Record<
  FactoryConfig["publishing"]["preview"]["mode"],
  LucideIcon
> = {
  "local-static": Globe,
  "custom-command": Terminal,
  "local-server": Server,
};

export const SYNC_STATUS_ICONS: Record<FactoryRecord["status"], LucideIcon> = {
  in_sync: CheckCircle2,
  drifted: AlertTriangle,
  not_deployed: CircleDashed,
  paused: PauseCircle,
};

export const STAGE_RUN_STATUS_ICONS: Record<StageRunStatus, LucideIcon> = {
  pending: CircleDashed,
  running: Loader2,
  done: CheckCircle2,
  failed: XCircle,
  skipped: SkipForward,
};

export const DOCTOR_CHECK_ICONS: Record<string, LucideIcon> = {
  "orca-runtime": Radio,
  "orca-agents": Bot,
  "github-cli": Terminal,
  "jira-connections": Kanban,
  "docker-sandbox": Container,
};

export const DOCTOR_STATUS_ICONS: Record<DoctorCheck["status"], LucideIcon> = {
  ok: CheckCircle2,
  warn: AlertTriangle,
  fail: XCircle,
};

export const BLUEPRINT_ICONS: Record<string, LucideIcon> = {
  "solo-issue-to-pr": FolderGit2,
  "dark-factory-docker": Container,
  "jira-enterprise": Kanban,
  "frontend-browser-qa": Monitor,
};

export function getDoctorCheckIcon(id: string): LucideIcon {
  return DOCTOR_CHECK_ICONS[id] ?? Stethoscope;
}

export function getBlueprintIcon(id: string): LucideIcon {
  return BLUEPRINT_ICONS[id] ?? LayoutTemplate;
}

export function getRunStatusIcon(status: string): LucideIcon {
  const lower = status.toLowerCase();
  if (lower.includes("success") || lower.includes("done") || lower.includes("completed")) {
    return CheckCircle2;
  }
  if (lower.includes("running") || lower.includes("pending") || lower.includes("dispatched")) {
    return Loader2;
  }
  if (lower.includes("skip")) return SkipForward;
  if (lower.includes("fail") || lower.includes("error")) return XCircle;
  return AlertTriangle;
}
