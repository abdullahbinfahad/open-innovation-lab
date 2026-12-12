import { describe, expect, it } from "vitest";
import { defaultLimits, emptySpent } from "@shared/agent/runs";
import { checkBudget, enforceBudget } from "./budget";
import { historyTokens, trimHistory } from "./context";
import { AgentError } from "./errors";
import {
  assertTransition,
  canTransition,
  isTerminal,
  terminalStatusForError,
} from "./state";

describe("state machine", () => {
  it("allows the spec transitions and rejects others", () => {
    expect(canTransition("queued", "running")).toBe(true);
    expect(canTransition("running", "awaiting_approval")).toBe(true);
    expect(canTransition("awaiting_approval", "running")).toBe(true);
    expect(canTransition("succeeded", "running")).toBe(false);
    expect(canTransition("queued", "succeeded")).toBe(false);
    expect(() => assertTransition("failed", "running")).toThrow();
    expect(isTerminal("budget_exceeded")).toBe(true);
    expect(isTerminal("running")).toBe(false);
  });

  it("maps error codes to terminal statuses", () => {
    expect(terminalStatusForError("E_BUDGET")).toBe("budget_exceeded");
    expect(terminalStatusForError("E_STEP_LIMIT")).toBe("step_limit");
    expect(terminalStatusForError("E_TIMEOUT")).toBe("timed_out");
    expect(terminalStatusForError("E_CANCELLED")).toBe("cancelled");
    expect(terminalStatusForError("E_TOOL_FAILED")).toBe("failed");
  });
});

describe("budget", () => {
  const limits = defaultLimits("user");
  const started = 1_000_000;

  it("detects each limit", () => {
    expect(checkBudget(emptySpent(), limits, started, started)).toBeNull();
    expect(
      checkBudget(
        { ...emptySpent(), steps: limits.maxSteps },
        limits,
        started,
        started
      )
    ).toBe("steps");
    expect(
      checkBudget(
        { ...emptySpent(), toolCalls: limits.maxToolCalls + 1 },
        limits,
        started,
        started
      )
    ).toBe("toolCalls");
    expect(
      checkBudget(
        { ...emptySpent(), promptTokens: limits.maxPromptTokens + 1 },
        limits,
        started,
        started
      )
    ).toBe("tokens");
    expect(
      checkBudget(
        { ...emptySpent(), costUsd: limits.maxCostUsd + 1 },
        limits,
        started,
        started
      )
    ).toBe("cost");
    expect(
      checkBudget(
        emptySpent(),
        limits,
        started + limits.maxWallClockMs + 1,
        started
      )
    ).toBe("time");
  });

  it("throws typed errors", () => {
    expect(() =>
      enforceBudget(
        { ...emptySpent(), steps: limits.maxSteps },
        limits,
        started,
        started
      )
    ).toThrow(AgentError);
  });
});

describe("context trimming", () => {
  it("keeps history under the threshold untouched", () => {
    const history = [{ role: "user" as const, content: "hello" }];
    expect(trimHistory(history, 120_000)).toBe(history);
  });

  it("summarizes old tool results and keeps source ids", () => {
    const big = "x".repeat(4000);
    const history = [
      { role: "system" as const, content: "system prompt" },
      { role: "user" as const, content: "the goal" },
      ...Array.from({ length: 10 }, (_, i) => ({
        role: "tool" as const,
        name: "scholar.search",
        content: `${big} src_0123456789abcdef0123 item ${i}`,
      })),
    ];
    const trimmed = trimHistory(history, 2000);
    expect(historyTokens(trimmed)).toBeLessThan(historyTokens(history));
    expect(trimmed[0].content).toBe("system prompt");
    expect(
      trimmed.some(message =>
        message.content.includes("src_0123456789abcdef0123")
      )
    ).toBe(true);
  });
});
