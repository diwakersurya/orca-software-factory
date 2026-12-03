/**
 * Resolves a run's preview or PR URL safely for client-side links.
 * - Rejects non-HTTP(S) schemes (e.g. javascript:, data:)
 * - Rewrites local `/previews/...` links onto the current origin so they work over Tailscale too
 */
export function resolveClientUrl(
  rawUrl?: string | null,
  origin: string = typeof window !== "undefined" ? window.location.origin : "http://127.0.0.1:4820",
): string | null {
  const trimmed = rawUrl?.trim();
  if (!trimmed) return null;

  if (trimmed.startsWith("/previews/")) {
    if (trimmed.includes("..")) return null;
    return `${origin.replace(/\/+$/, "")}${trimmed}`;
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return null;
    }
    if (
      (parsed.hostname === "127.0.0.1" || parsed.hostname === "localhost") &&
      parsed.pathname.startsWith("/previews/")
    ) {
      return `${origin.replace(/\/+$/, "")}${parsed.pathname}${parsed.search}${parsed.hash}`;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}
