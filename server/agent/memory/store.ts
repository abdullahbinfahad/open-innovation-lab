import { nanoid } from "nanoid";
import type { MemoryScope } from "@shared/agent/tools";
import type { AgentStore, MemoryRecord } from "../store/types";

/** Durable agent memory (spec sections 5.1 and 7.3). */

export async function writeMemory(
  store: AgentStore,
  input: {
    ownerId: string;
    scope: MemoryScope;
    key: string;
    content: string;
    sourceRunId?: string;
    ttlDays?: number;
  }
): Promise<MemoryRecord> {
  const record: MemoryRecord = {
    id: nanoid(),
    ownerId: input.ownerId,
    scope: input.scope,
    key: input.key,
    content: input.content,
    sourceRunId: input.sourceRunId ?? null,
    createdAt: new Date(),
    expiresAt: input.ttlDays
      ? new Date(Date.now() + input.ttlDays * 24 * 60 * 60 * 1000)
      : null,
  };
  await store.addMemory(record);
  return record;
}

export async function searchMemory(
  store: AgentStore,
  ownerId: string,
  scope: MemoryScope,
  query: string,
  limit = 5
): Promise<MemoryRecord[]> {
  return store.searchMemories(ownerId, scope, query, Math.min(limit, 5));
}
