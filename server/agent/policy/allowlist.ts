/**
 * Host allowlist for web.fetch (spec sections 8.4 and 11.2 control 6).
 * Starts empty. The owner adds hosts through WEB_FETCH_ALLOWLIST.
 */

export function parseAllowlist(raw: string | undefined): string[] {
  if (!raw) return [];
  return raw
    .split(",")
    .map(host => host.trim().toLowerCase())
    .filter(host => host.length > 0);
}

/**
 * A host is allowed only on an exact match or as a subdomain of an
 * allowlisted host. Only http and https URLs are fetchable.
 */
export function isUrlAllowed(url: string, allowlist: string[]): boolean {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return false;
  }
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    return false;
  }
  const host = parsed.hostname.toLowerCase();
  return allowlist.some(
    allowed => host === allowed || host.endsWith(`.${allowed}`)
  );
}
