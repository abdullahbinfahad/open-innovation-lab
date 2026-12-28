/**
 * Redaction of personal data and token-like strings before tool
 * results are stored or shown (spec sections 5.4 and 11.5).
 *
 * Two layers: value patterns for known credential formats, and
 * key-based redaction in redactValue so a short secret stored under
 * a sensitive key name is removed even when its value alone does
 * not look like a token. Token counts (tokens, total_tokens,
 * tokenLimit) are not sensitive keys and stay visible.
 */

const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
const PHONE =
  /(?<![\d.])(?:\+?\d{1,3}[\s-]?)?(?:\(\d{3}\)|\d{3})[\s-]\d{3,4}[\s-]\d{4}(?![\d.])/g;
const BEARER = /\bBearer\s+[A-Za-z0-9._~+/=-]{8,}/gi;
const API_KEY = /\b(?:sk|pk|api[_-]?key|secret|token)[-_]?[A-Za-z0-9]{16,}\b/gi;
const JWT = /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{5,}\b/g;
const LONG_HEX = /\b[0-9a-f]{40,}\b/gi;
const PRIVATE_KEY_BLOCK =
  /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/g;
const URL_CREDENTIALS = /\b(https?:\/\/)[^\s/:@]+:[^\s/@]+@/gi;
const GITHUB_TOKEN =
  /\b(?:gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,})\b/g;
const AWS_ACCESS_KEY = /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/g;
const SLACK_TOKEN = /\bxox[baprs]-[A-Za-z0-9-]{10,}\b/g;
const GOOGLE_API_KEY = /\bAIza[0-9A-Za-z_-]{20,}\b/g;
const HYPHENATED_KEY = /\bsk-(?:proj-)?[A-Za-z0-9_-]{16,}\b/g;
const SECRET_ASSIGNMENT =
  /\b(password|passwd|api[_-]?key|client[_-]?secret|secret)(["']?\s*[:=]\s*["']?)[^\s"',}\]]{4,}/gi;

export function redactText(text: string): string {
  return text
    .replace(PRIVATE_KEY_BLOCK, "[redacted-private-key]")
    .replace(URL_CREDENTIALS, "$1[redacted]@")
    .replace(BEARER, "Bearer [redacted]")
    .replace(JWT, "[redacted-token]")
    .replace(GITHUB_TOKEN, "[redacted-token]")
    .replace(AWS_ACCESS_KEY, "[redacted-token]")
    .replace(SLACK_TOKEN, "[redacted-token]")
    .replace(GOOGLE_API_KEY, "[redacted-token]")
    .replace(HYPHENATED_KEY, "[redacted-token]")
    .replace(SECRET_ASSIGNMENT, "$1$2[redacted-token]")
    .replace(API_KEY, "[redacted-token]")
    .replace(EMAIL, "[redacted-email]")
    .replace(PHONE, "[redacted-phone]")
    .replace(LONG_HEX, "[redacted-token]");
}

/**
 * Exact key names whose string values are always secrets, whatever
 * they look like. Count-like keys (tokens, total_tokens,
 * tokenLimit, prompt_tokens) are deliberately absent.
 */
const SENSITIVE_KEY =
  /^(password|passwd|pwd|secret|secretKey|clientSecret|token|accessToken|refreshToken|authToken|apiKey|api_key|access_token|refresh_token|auth_token|authorization|credential|credentials|privateKey|private_key)$/i;

/** Deep-redact every string in a JSON-like value. Returns a new value. */
export function redactValue<T>(value: T): T {
  if (typeof value === "string") return redactText(value) as T;
  if (Array.isArray(value)) return value.map(item => redactValue(item)) as T;
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [key, item] of Object.entries(value)) {
      out[key] =
        SENSITIVE_KEY.test(key) && typeof item === "string"
          ? "[redacted]"
          : redactValue(item);
    }
    return out as T;
  }
  return value;
}
