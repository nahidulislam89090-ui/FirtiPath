/**
 * Validates that a redirect target is a strictly internal relative path.
 * Blocks protocol-relative URLs (//...), absolute URLs, backslashes, and /login loops.
 */
export function getSafeNextPath(raw: string | null | undefined, fallback = "/"): string {
  if (!raw || typeof raw !== "string") return fallback;
  const trimmed = raw.trim();
  if (!trimmed.startsWith("/")) return fallback;
  if (trimmed.startsWith("//") || trimmed.includes("\\")) return fallback;
  if (trimmed === "/login" || trimmed.startsWith("/login?")) return fallback;
  return trimmed;
}
