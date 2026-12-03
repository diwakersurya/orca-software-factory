export const CLARIFICATION_MARKER = "<!-- orca-factory:clarification -->";

export interface IssueCommentLike {
  body?: string | null;
  createdAt?: string | null;
  author?: { login?: string | null } | null;
}

export interface GitHubIssueLike {
  number: number;
  title?: string;
  createdAt?: string;
  comments?: ReadonlyArray<IssueCommentLike> | null;
}

/**
 * Returns the index of the last factory clarification comment in a GitHub issue thread,
 * or -1 if no marked clarification comment has been posted yet.
 */
export function findLastClarificationIndex(
  comments?: ReadonlyArray<IssueCommentLike> | null,
): number {
  if (!comments || comments.length === 0) return -1;
  let lastIdx = -1;
  for (let i = 0; i < comments.length; i++) {
    const body = comments[i]?.body ?? "";
    if (body.includes(CLARIFICATION_MARKER)) {
      lastIdx = i;
    }
  }
  return lastIdx;
}

/**
 * Returns true when the factory posted a marked clarification comment and at least one
 * non-empty follow-up comment (without the clarification marker) was posted after it.
 * Works even when the factory uses the same GitHub account as the repo owner.
 */
export function hasClarificationReply(
  comments?: ReadonlyArray<IssueCommentLike> | null,
): boolean {
  if (!comments || comments.length === 0) return false;
  const lastIdx = findLastClarificationIndex(comments);
  if (lastIdx < 0) return false;
  for (let i = lastIdx + 1; i < comments.length; i++) {
    const body = (comments[i]?.body ?? "").trim();
    if (body.length > 0 && !body.includes(CLARIFICATION_MARKER)) {
      return true;
    }
  }
  return false;
}

/**
 * Filters a list of `needs-info` issues down to those that have received a user reply
 * after the factory's clarification comment, sorted oldest-first.
 */
export function findResumableIssues<T extends GitHubIssueLike>(issues: ReadonlyArray<T>): T[] {
  return issues
    .filter((issue) => hasClarificationReply(issue.comments))
    .sort((a, b) => {
      if (a.createdAt && b.createdAt && a.createdAt !== b.createdAt) {
        return a.createdAt.localeCompare(b.createdAt);
      }
      return a.number - b.number;
    });
}

/**
 * Inline Node.js script used inside GitHub precheck commands to detect whether any
 * `needs-info` issue has received a new reply after the factory's clarification marker.
 * Deliberately avoids `!`, `$`, backticks, and double quotes so it embeds safely in shell strings.
 */
export function buildNeedsInfoPrecheckNodeScript(): string {
  return [
    "const issues=JSON.parse(require('fs').readFileSync(0,'utf8'));",
    `const m='${CLARIFICATION_MARKER}';`,
    "const ready=Array.isArray(issues)&&issues.some(i=>{const cs=i.comments||[];let idx=-1;cs.forEach((c,j)=>{if((c.body||'').includes(m))idx=j;});return idx>=0&&cs.slice(idx+1).some(c=>(c.body||'').trim().length>0&&(c.body||'').includes(m)===false);});",
    "process.exit(ready?0:1)",
  ].join(" ");
}
