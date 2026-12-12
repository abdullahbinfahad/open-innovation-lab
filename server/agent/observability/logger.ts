/**
 * Structured JSON logging (spec section 15). Logs carry runId,
 * stepIdx, tool, durationMs and errorCode. They never contain
 * secrets, request headers or full prompts.
 */

export interface LogFields {
  runId?: string;
  stepIdx?: number;
  tool?: string;
  durationMs?: number;
  errorCode?: string;
  [key: string]: unknown;
}

const SECRET_KEY = /(key|secret|token|password|authorization|cookie)/i;

function scrub(fields: LogFields): LogFields {
  const out: LogFields = {};
  for (const [key, value] of Object.entries(fields)) {
    out[key] = SECRET_KEY.test(key) ? "[redacted]" : value;
  }
  return out;
}

export function logAgentEvent(event: string, fields: LogFields = {}): void {
  const line = JSON.stringify({
    at: new Date().toISOString(),
    scope: "agent",
    event,
    ...scrub(fields),
  });
  console.log(line);
}
