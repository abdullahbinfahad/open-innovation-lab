import { getDb } from "../../db";
import { DrizzleAgentStore } from "./drizzleStore";
import { MemoryAgentStore } from "./memoryStore";
import type { AgentStore } from "./types";

export type { AgentStore } from "./types";
export { MemoryAgentStore } from "./memoryStore";
export { DrizzleAgentStore } from "./drizzleStore";

let cached: AgentStore | null = null;

/**
 * Store selection (ADR 0002): Drizzle/MySQL when DATABASE_URL is
 * set, otherwise in-memory so mock mode runs with zero secrets.
 */
export async function getAgentStore(): Promise<AgentStore> {
  if (cached) return cached;
  const db = await getDb();
  cached = db ? new DrizzleAgentStore(db as never) : new MemoryAgentStore();
  return cached;
}

/** Test hook: replace the cached store. */
export function setAgentStoreForTests(store: AgentStore | null): void {
  cached = store;
}
