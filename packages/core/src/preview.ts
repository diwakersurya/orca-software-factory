import { existsSync, lstatSync } from "node:fs";
import { cp, lstat, mkdir, readdir, readFile, realpath, rm, stat, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { extname, join, resolve, sep } from "node:path";

export interface PreviewMetadata {
  previewId: string;
  factoryId?: string;
  issueRef?: string;
  prUrl?: string;
  createdAt: string;
}

export interface PublishedPreview {
  previewId: string;
  targetDir: string;
  url: string;
  createdAt: string;
}

const SAFE_PREVIEW_ID_RE = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,119}$/;

export function isSafePreviewId(id: string): boolean {
  if (!SAFE_PREVIEW_ID_RE.test(id)) return false;
  if (id.includes("..")) return false;
  return true;
}

export function sanitizePreviewId(id: string): string {
  const cleaned = id
    .trim()
    .replace(/[^a-zA-Z0-9._-]/g, "-")
    .replace(/\.{2,}/g, ".")
    .replace(/^[^a-zA-Z0-9]+/, "")
    .slice(0, 120);
  return isSafePreviewId(cleaned) ? cleaned : "";
}

export function sanitizePreviewUrl(raw: string): string | undefined {
  const trimmed = raw.trim();
  if (!trimmed || /[\u0000-\u001f\u007f]/.test(trimmed)) return undefined;
  if (trimmed.startsWith("/previews/")) {
    const lower = trimmed.toLowerCase();
    if (
      trimmed.includes("..") ||
      trimmed.includes("\\") ||
      lower.includes("%2e") ||
      lower.includes("%2f") ||
      lower.includes("%5c")
    ) {
      return undefined;
    }
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      return parsed.toString();
    }
    return undefined;
  } catch {
    return undefined;
  }
}

export function getPreviewsDir(rootDir: string = join(homedir(), ".orca-factory")): string {
  return join(rootDir, "previews");
}

function metaFilePath(previewsDir: string, previewId: string): string {
  return join(previewsDir, `${previewId}.meta.json`);
}

export async function publishStaticPreview(opts: {
  sourceDir: string;
  previewId: string;
  rootDir?: string;
  baseUrl?: string;
  factoryId?: string;
  issueRef?: string;
  prUrl?: string;
}): Promise<PublishedPreview> {
  const safeId = sanitizePreviewId(opts.previewId);
  if (!safeId) {
    throw new Error(`Invalid preview ID: '${opts.previewId}'`);
  }

  const resolvedSource = resolve(opts.sourceDir);
  if (!existsSync(resolvedSource)) {
    throw new Error(`Preview output directory does not exist: ${resolvedSource}`);
  }
  const sourceStat = await stat(resolvedSource);
  if (!sourceStat.isDirectory()) {
    throw new Error(`Preview output path is not a directory: ${resolvedSource}`);
  }

  const previewsDir = getPreviewsDir(opts.rootDir);
  await mkdir(previewsDir, { recursive: true });

  const targetDir = join(previewsDir, safeId);
  if (existsSync(targetDir)) {
    await rm(targetDir, { recursive: true, force: true });
  }
  await cp(resolvedSource, targetDir, { recursive: true, dereference: false });

  const createdAt = new Date().toISOString();
  const meta: PreviewMetadata = {
    previewId: safeId,
    factoryId: opts.factoryId,
    issueRef: opts.issueRef,
    prUrl: opts.prUrl,
    createdAt,
  };
  await writeFile(metaFilePath(previewsDir, safeId), JSON.stringify(meta, null, 2), "utf8");

  const normalizedBase = (opts.baseUrl?.trim() || "http://127.0.0.1:4820").replace(/\/+$/, "");
  return {
    previewId: safeId,
    targetDir,
    url: `${normalizedBase}/previews/${safeId}/`,
    createdAt,
  };
}

export function hasLocalPreview(
  previewId: string,
  rootDir: string = join(homedir(), ".orca-factory"),
): boolean {
  if (!isSafePreviewId(previewId)) return false;
  try {
    const st = lstatSync(join(getPreviewsDir(rootDir), previewId));
    return !st.isSymbolicLink() && st.isDirectory();
  } catch {
    return false;
  }
}

export async function resolvePreviewFile(
  previewId: string,
  requestSubpath: string,
  rootDir: string = join(homedir(), ".orca-factory"),
): Promise<string | null> {
  if (!isSafePreviewId(previewId)) return null;

  const previewsDir = getPreviewsDir(rootDir);
  const previewRoot = resolve(previewsDir, previewId);
  if (!existsSync(previewRoot)) return null;

  let realPreviewsDir: string;
  let realRoot: string;
  try {
    const rootLstat = await lstat(previewRoot);
    if (rootLstat.isSymbolicLink() || !rootLstat.isDirectory()) return null;
    realPreviewsDir = await realpath(previewsDir);
    realRoot = await realpath(previewRoot);
  } catch {
    return null;
  }
  if (!realRoot.startsWith(`${realPreviewsDir}${sep}`)) {
    return null;
  }

  let decodedSubpath: string;
  try {
    decodedSubpath = decodeURIComponent(requestSubpath);
  } catch {
    return null;
  }

  // Reject null bytes and explicit traversal segments
  if (decodedSubpath.includes("\0")) return null;
  const trimmed = decodedSubpath.replace(/^\/+/, "");
  const segments = trimmed.split("/").filter(Boolean);
  if (segments.some((seg) => seg === "." || seg === "..")) {
    return null;
  }

  const checkWithinRoot = async (filePath: string): Promise<string | null> => {
    const resolved = resolve(filePath);
    if (resolved !== previewRoot && !resolved.startsWith(`${previewRoot}${sep}`)) {
      return null;
    }
    if (!existsSync(resolved)) return null;
    try {
      const realCandidate = await realpath(resolved);
      if (realCandidate !== realRoot && !realCandidate.startsWith(`${realRoot}${sep}`)) {
        return null;
      }
      const st = await stat(realCandidate);
      if (st.isFile()) return realCandidate;
      if (st.isDirectory()) {
        const indexPath = join(realCandidate, "index.html");
        if (!existsSync(indexPath)) return null;
        const realIndex = await realpath(indexPath);
        if (!realIndex.startsWith(`${realRoot}${sep}`)) return null;
        const idxStat = await stat(realIndex);
        return idxStat.isFile() ? realIndex : null;
      }
      return null;
    } catch {
      return null;
    }
  };

  const targetRel = segments.length === 0 ? "index.html" : segments.join("/");
  const direct = await checkWithinRoot(join(previewRoot, targetRel));
  if (direct) return direct;

  // SPA fallback: if no file extension was requested, serve root index.html when present
  const lastSegment = segments[segments.length - 1] ?? "";
  if (segments.length > 0 && extname(lastSegment) === "") {
    return checkWithinRoot(join(previewRoot, "index.html"));
  }

  return null;
}

export async function listPreviews(
  rootDir: string = join(homedir(), ".orca-factory"),
): Promise<PreviewMetadata[]> {
  const previewsDir = getPreviewsDir(rootDir);
  if (!existsSync(previewsDir)) return [];

  const entries = await readdir(previewsDir, { withFileTypes: true });
  const results: PreviewMetadata[] = [];

  for (const entry of entries) {
    if (!entry.isDirectory() || !isSafePreviewId(entry.name)) continue;
    const mPath = metaFilePath(previewsDir, entry.name);
    let meta: PreviewMetadata | null = null;
    if (existsSync(mPath)) {
      try {
        const raw = JSON.parse(await readFile(mPath, "utf8")) as Partial<PreviewMetadata>;
        if (typeof raw.createdAt === "string") {
          meta = {
            previewId: entry.name,
            factoryId: typeof raw.factoryId === "string" ? raw.factoryId : undefined,
            issueRef: typeof raw.issueRef === "string" ? raw.issueRef : undefined,
            prUrl: typeof raw.prUrl === "string" ? raw.prUrl : undefined,
            createdAt: raw.createdAt,
          };
        }
      } catch {
        // Fall back to directory mtime
      }
    }
    if (!meta) {
      const st = await stat(join(previewsDir, entry.name));
      meta = {
        previewId: entry.name,
        createdAt: st.mtime.toISOString(),
      };
    }
    results.push(meta);
  }

  return results.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function deletePreview(
  previewId: string,
  rootDir: string = join(homedir(), ".orca-factory"),
): Promise<boolean> {
  if (!isSafePreviewId(previewId)) return false;
  const previewsDir = getPreviewsDir(rootDir);
  const targetDir = join(previewsDir, previewId);
  try {
    const st = await lstat(targetDir);
    if (st.isSymbolicLink() || !st.isDirectory()) return false;
  } catch {
    return false;
  }
  await rm(targetDir, { recursive: true, force: true });
  const mPath = metaFilePath(previewsDir, previewId);
  if (existsSync(mPath)) {
    await rm(mPath, { force: true });
  }
  return true;
}
