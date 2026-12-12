import type { AgentMode } from "@shared/agent/runs";
import { parseAllowlist } from "./policy/allowlist";

/**
 * Agent configuration from environment variables (spec Appendix A).
 * Names only here; values come from the deployment environment and
 * are never logged. Defaults are provisional where the spec says so.
 */

export interface AgentConfig {
  enabled: boolean;
  modeDefault: AgentMode;
  storePrompts: boolean;
  dailySpendCapUsd: number | null;
  guestRunsPerDay: number;
  userRunsPerDay: number;
  scholarContactEmail: string;
  webFetchAllowlist: string[];
  approvalExpiryMs: number;
  retentionDays: number;
}

function parsePositiveInt(raw: string | undefined, fallback: number): number {
  const value = Number.parseInt(raw ?? "", 10);
  return Number.isFinite(value) && value > 0 ? value : fallback;
}

function parsePositiveFloat(
  raw: string | undefined,
  fallback: number | null
): number | null {
  const value = Number.parseFloat(raw ?? "");
  return Number.isFinite(value) && value > 0 ? value : fallback;
}

export function loadAgentConfig(
  env: NodeJS.ProcessEnv = process.env
): AgentConfig {
  return {
    enabled: env.AGENTS_ENABLED !== "false",
    modeDefault: env.AGENT_MODE_DEFAULT === "live" ? "live" : "mock",
    storePrompts: env.AGENT_STORE_PROMPTS === "true",
    dailySpendCapUsd: parsePositiveFloat(env.AGENT_DAILY_SPEND_CAP_USD, null),
    guestRunsPerDay: parsePositiveInt(env.AGENT_GUEST_RUNS_PER_DAY, 5),
    userRunsPerDay: parsePositiveInt(env.AGENT_USER_RUNS_PER_DAY, 30),
    scholarContactEmail: env.SCHOLAR_CONTACT_EMAIL ?? "",
    webFetchAllowlist: parseAllowlist(env.WEB_FETCH_ALLOWLIST),
    approvalExpiryMs: parsePositiveInt(
      env.AGENT_APPROVAL_EXPIRY_MS,
      24 * 60 * 60 * 1000
    ),
    retentionDays: parsePositiveInt(env.AGENT_RETENTION_DAYS, 90),
  };
}
