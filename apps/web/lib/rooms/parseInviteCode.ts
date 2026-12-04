/**
 * Extracts a room invite slug from a raw code, relative `/r/<slug>`, or full URL.
 * Returns null if the input is empty or invalid.
 */
export function parseInviteSlug(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  const rMatch = trimmed.match(/\/r\/([A-Za-z0-9_-]{4,64})(?:[/?#]|$)/);
  if (rMatch?.[1]) return rMatch[1];

  // If user pasted a URL without /r/ path, reject cleanly unless it's a bare slug
  if (/^https?:\/\//i.test(trimmed)) return null;

  const cleaned = trimmed.replace(/^\/+/, '');
  if (/^[A-Za-z0-9_-]{4,64}$/.test(cleaned)) {
    return cleaned;
  }
  return null;
}
