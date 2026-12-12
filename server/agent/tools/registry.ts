import { z } from "zod";
import type { ToolSchema } from "../llm/adapter";
import { isGrantable } from "../policy/permissions";
import type { ToolDef } from "./types";

/**
 * Static tool registry (spec section 8.3). No dynamic loading.
 * Unknown tools, invalid arguments and disallowed tools fail closed
 * in the runtime; destructive tools cannot be registered in v1.
 */
export class ToolRegistry {
  private tools = new Map<string, ToolDef>();

  register(tool: ToolDef): this {
    if (!isGrantable(tool.permission)) {
      throw new Error(
        `Tool ${tool.name} has permission ${tool.permission}, which agents cannot hold in v1.`
      );
    }
    if (this.tools.has(tool.name)) {
      throw new Error(`Duplicate tool registration: ${tool.name}`);
    }
    this.tools.set(tool.name, tool);
    return this;
  }

  registerAll(tools: ToolDef[]): this {
    for (const tool of tools) this.register(tool);
    return this;
  }

  get(name: string): ToolDef | undefined {
    return this.tools.get(name);
  }

  has(name: string): boolean {
    return this.tools.has(name);
  }

  names(): string[] {
    return Array.from(this.tools.keys());
  }

  /** Model-facing schemas for exactly the tools an agent may use. */
  schemasFor(allowedTools: readonly string[]): ToolSchema[] {
    return allowedTools
      .map(name => this.tools.get(name))
      .filter((tool): tool is ToolDef => Boolean(tool))
      .map(tool => ({
        name: tool.name,
        description: tool.description,
        parameters: z.toJSONSchema(tool.inputSchema) as Record<string, unknown>,
      }));
  }
}

export class ToolTimeoutError extends Error {
  readonly code = "E_TOOL_TIMEOUT" as const;
  constructor(toolName: string, timeoutMs: number) {
    super(`Tool ${toolName} exceeded its ${timeoutMs} ms timeout.`);
  }
}

/** Run a tool with its timeout and an abort signal (spec 7.4). */
export async function runToolWithTimeout<I, O>(
  tool: ToolDef<I, O>,
  args: I,
  ctx: Parameters<ToolDef<I, O>["run"]>[1],
  timeoutOverrideMs?: number
): Promise<O> {
  const timeoutMs = timeoutOverrideMs ?? tool.timeoutMs;
  const controller = new AbortController();
  const onParentAbort = () => controller.abort();
  ctx.signal.addEventListener("abort", onParentAbort, { once: true });
  let timer: NodeJS.Timeout | undefined;
  try {
    return await Promise.race([
      tool.run(args, { ...ctx, signal: controller.signal }),
      new Promise<never>((_resolve, reject) => {
        timer = setTimeout(() => {
          controller.abort();
          reject(new ToolTimeoutError(tool.name, timeoutMs));
        }, timeoutMs);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
    ctx.signal.removeEventListener("abort", onParentAbort);
  }
}
