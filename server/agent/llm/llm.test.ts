import { describe, expect, it } from "vitest";
import { HostLlmAdapter } from "./hostAdapter";
import { MockLlmAdapter } from "./mockAdapter";

describe("mock adapter", () => {
  it("replays scripted turns deterministically", async () => {
    const adapter = new MockLlmAdapter([
      { text: "one", toolCalls: [{ name: "source.list", args: {} }] },
      { text: "two", toolCalls: [] },
    ]);
    const first = await adapter.generate({ messages: [] });
    expect(first.toolCalls[0].name).toBe("source.list");
    expect(first.finishReason).toBe("tool_calls");
    const second = await adapter.generate({ messages: [] });
    expect(second.text).toBe("two");
    expect(adapter.estimateCost(second.usage)).toBeGreaterThan(0);
  });
});

describe("host adapter", () => {
  it("maps tools, tool calls, usage and finish reason", async () => {
    const seen: unknown[] = [];
    const adapter = new HostLlmAdapter(async params => {
      seen.push(params);
      return {
        id: "x",
        created: 0,
        model: "host-model",
        choices: [
          {
            index: 0,
            message: {
              role: "assistant" as const,
              content: "searching",
              tool_calls: [
                {
                  id: "call-1",
                  type: "function" as const,
                  function: {
                    name: "scholar.search",
                    arguments: JSON.stringify({ query: "control" }),
                  },
                },
              ],
            },
            finish_reason: "tool_calls",
          },
        ],
        usage: {
          prompt_tokens: 100,
          completion_tokens: 20,
          total_tokens: 120,
        },
      };
    });
    const result = await adapter.generate({
      messages: [{ role: "user", content: "find papers" }],
      tools: [
        {
          name: "scholar.search",
          description: "search",
          parameters: { type: "object" },
        },
      ],
    });
    expect(result.toolCalls[0]).toEqual({
      id: "call-1",
      name: "scholar.search",
      args: { query: "control" },
    });
    expect(result.usage).toEqual({
      promptTokens: 100,
      completionTokens: 20,
    });
    expect(result.modelName).toBe("host-model");
    expect(adapter.supportsToolCalling).toBe(true);
    expect(adapter.supportsStreaming).toBe(false);
    expect(JSON.stringify(seen)).not.toContain("apiKey");
  });
});
