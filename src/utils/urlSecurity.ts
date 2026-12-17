/**
 * Validates and sanitizes dynamic external URLs before rendering them into `href` or `src` attributes.
 * Strictly permits `http:` and `https:` protocols (plus optional relative `#` / `/` anchors when enabled)
 * and blocks `javascript:`, `data:`, `vbscript:`, and control characters.
 */
export function sanitizeExternalUrl(
  raw: string | undefined | null,
  options?: { allowRelativeHash?: boolean; fallback?: string }
): string | null {
  const value = String(raw || '').trim();
  if (!value) return options?.fallback ?? null;

  // Reject ASCII control characters & whitespace obfuscation inside scheme prefixes
  const cleaned = value.replace(/[\u0000-\u001F\u007F]/g, '').trim();
  if (!cleaned) return options?.fallback ?? null;

  if (options?.allowRelativeHash && (cleaned.startsWith('#') || (cleaned.startsWith('/') && !cleaned.startsWith('//')))) {
    return cleaned;
  }

  try {
    const parsed = new URL(cleaned);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return options?.fallback ?? null;
  } catch {
    return options?.fallback ?? null;
  }
}
