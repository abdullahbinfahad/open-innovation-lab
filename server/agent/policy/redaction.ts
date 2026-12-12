/**
 * Redaction of personal data and token-like strings before tool
 * results are stored or shown (spec sections 5.4 and 11.5).
 */

const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
const PHONE =
  /(?<![\d.])(?:\+?\d{1,3}[\s-]?)?(?:\(\d{3}\)|\d{3})[\s-]\d{3,4}[\s-]\d{4}(?![\d.])/g;
const BEARER = /\bBearer\s+[A-Za-z0-9._~+/=-]{8,}/gi;
const API_KEY = /\b(?:sk|pk|api[_-]?key|secret|token)[-_]?[A-Za-z0-9]{16,}\b/gi;
const JWT = /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{5,}\b/g;
const LONG_HEX = /\b[0-9a-f]{40,}\b/gi;

export function redactText(text: string): string {
  return text
    .replace(BEARER, "Bearer [redacted]")
    .replace(JWT, "[redacted-token]")
    .replace(API_KEY, "[redacted-token]")
    .replace(EMAIL, "[redacted-email]")
    .replace(PHONE, "[redacted-phone]")
    .replace(LONG_HEX, "[redacted-token]");
}

/** Deep-redact every string in a JSON-like value. Returns a new value. */
export function redactValue<T>(value: T): T {
  if (typeof value === "string") return redactText(value) as T;
  if (Array.isArray(value)) return value.map(item => redactValue(item)) as T;
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [key, item] of Object.entries(value)) {
      out[key] = redactValue(item);
    }
    return out as T;
  }
  return value;
}
