/**
 * Normalize a list or comma/newline-separated string of Nostr relay URLs.
 * Keeps valid ws:// and wss:// URLs, strips trailing slashes, and deduplicates.
 */
export function normalizeRelays(list) {
  if (!list) return [];
  const items = Array.isArray(list)
    ? list
    : typeof list === 'string'
      ? list.split(/[,\n]/)
      : [];

  const seen = new Set();
  const result = [];

  for (const item of items) {
    if (typeof item !== 'string') continue;
    const trimmed = item.trim();
    if (!trimmed) continue;

    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol !== 'wss:' && parsed.protocol !== 'ws:') continue;
      const normalized = trimmed.replace(/\/+$/, '');
      if (!seen.has(normalized)) {
        seen.add(normalized);
        result.push(normalized);
      }
    } catch {
      // Ignore malformed URLs
    }
  }

  return result;
}

/**
 * Return the first non-empty normalized relay list among candidates,
 * falling back to a copy of the provided default relays.
 */
export function resolveRelaysFrom(defaults, ...candidates) {
  for (const candidate of candidates) {
    const normalized = normalizeRelays(candidate);
    if (normalized.length > 0) {
      return normalized;
    }
  }
  return [...defaults];
}
