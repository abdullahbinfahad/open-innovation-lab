import type { AgentStore } from "../store/types";
import type { AgentConfig } from "../config";

/**
 * Abuse, cost and quota controls (spec section 11.4).
 * Defaults are provisional: guest 5 runs/day, signed-in 30 runs/day,
 * 1 concurrent run per identity, owner-set global daily spend cap,
 * kill switch AGENTS_ENABLED=false.
 */

export class QuotaError extends Error {
  readonly code: "E_QUOTA" | "E_DISABLED";
  constructor(code: "E_QUOTA" | "E_DISABLED", message: string) {
    super(message);
    this.code = code;
  }
}

export function startOfDayUtc(now = new Date()): Date {
  return new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())
  );
}

/** In-memory rate limiter for agent.start, per identity and IP. */
export class StartRateLimiter {
  private hits = new Map<string, number[]>();
  constructor(
    private readonly maxPerMinute = 10,
    private readonly windowMs = 60_000
  ) {}

  check(key: string, now = Date.now()): boolean {
    const recent = (this.hits.get(key) ?? []).filter(
      at => now - at < this.windowMs
    );
    if (recent.length >= this.maxPerMinute) {
      this.hits.set(key, recent);
      return false;
    }
    recent.push(now);
    this.hits.set(key, recent);
    return true;
  }
}

export async function assertCanStartRun(
  store: AgentStore,
  config: AgentConfig,
  ownerId: string,
  ownerKind: "guest" | "user",
  now = new Date()
): Promise<void> {
  if (!config.enabled) {
    throw new QuotaError(
      "E_DISABLED",
      "Agents are disabled by the AGENTS_ENABLED kill switch."
    );
  }
  const since = startOfDayUtc(now);
  const dailyLimit =
    ownerKind === "guest" ? config.guestRunsPerDay : config.userRunsPerDay;
  const usedToday = await store.countRunsSince(ownerId, since);
  if (usedToday >= dailyLimit) {
    throw new QuotaError(
      "E_QUOTA",
      `Daily run limit reached (${dailyLimit} runs per day, provisional).`
    );
  }
  const active = await store.countActiveRuns(ownerId);
  if (active >= 1) {
    throw new QuotaError(
      "E_QUOTA",
      "Another run is already active for this identity. Wait for it to finish or cancel it."
    );
  }
  if (config.dailySpendCapUsd !== null) {
    const spentToday = await store.sumSpentCostSince(since);
    if (spentToday >= config.dailySpendCapUsd) {
      throw new QuotaError(
        "E_QUOTA",
        "The global daily spend cap has been reached. Runs resume tomorrow or when the owner raises the cap."
      );
    }
  }
}
