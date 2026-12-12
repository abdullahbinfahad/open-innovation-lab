import type { ChatMessage } from "../llm/adapter";

/**
 * History building and trimming (spec section 7.3). When estimated
 * prompt tokens exceed 60 percent of the limit, the oldest tool
 * results are summarized into a working-notes message. Source ids
 * are always kept, never dropped.
 */

export function estimateTokens(text: string): number {
  return Math.ceil(text.length / 4);
}

export function historyTokens(history: ChatMessage[]): number {
  return history.reduce(
    (sum, message) => sum + estimateTokens(message.content),
    0
  );
}

const SOURCE_ID = /src_[a-f0-9]{20}/g;

export function trimHistory(
  history: ChatMessage[],
  maxPromptTokens: number
): ChatMessage[] {
  if (historyTokens(history) <= maxPromptTokens * 0.6) return history;
  const keepTail = 6;
  const head = history.slice(0, -keepTail);
  const tail = history.slice(-keepTail);
  const system = head.filter(message => message.role === "system");
  const firstUser = head.find(message => message.role === "user");
  const sourceIds = new Set<string>();
  for (const message of head) {
    for (const match of Array.from(message.content.matchAll(SOURCE_ID))) {
      sourceIds.add(match[0]);
    }
  }
  const notes: ChatMessage = {
    role: "user",
    content: [
      "Working notes (older tool results summarized to save context).",
      sourceIds.size > 0
        ? `Source ids collected so far: ${Array.from(sourceIds).join(", ")}.`
        : "No sources collected yet.",
      "Continue from the recent messages below.",
    ].join("\n"),
  };
  return [...system, ...(firstUser ? [firstUser] : []), notes, ...tail];
}
