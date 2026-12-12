import { createHash } from "node:crypto";
import { nanoid } from "nanoid";
import {
  defaultLimits,
  emptySpent,
  type Limits,
  type RunStatus,
  type Spent,
} from "@shared/agent/runs";
import { retrieveRunMemory } from "../memory/retrieval";
import { logAgentEvent } from "../observability/logger";
import { sanitizeToolOutput, wrapUntrustedData } from "../policy/injection";
import { redactValue } from "../policy/redaction";
import type { RunRecord } from "../store/types";
import { runToolWithTimeout, ToolTimeoutError } from "../tools/registry";
import { toolNeedsApproval, type ToolCtx } from "../tools/types";
import { MAX_HUMAN_ASKS_PER_RUN } from "../tools/builtin/human";
import { enforceBudget } from "./budget";
import { trimHistory } from "./context";
import { AgentError, OutputInvalidError } from "./errors";
import { assertTransition, isTerminal, terminalStatusForError } from "./state";
import type {
  AgentDef,
  LoopState,
  PendingCall,
  RunCtx,
  RunResult,
} from "./types";

/**
 * The agent loop (spec section 7.2). Typed, logged, budgeted and
 * permission-checked. Approvals pause the run with state persisted,
 * so a server restart does not lose it (section 7.1). Resume
 * re-enters from stored state.
 */

export function promptHash(def: AgentDef): string {
  return createHash("sha256")
    .update(`${def.promptVersion}\n${def.systemPrompt}`)
    .digest("hex")
    .slice(0, 16);
}

function callHash(name: string, args: unknown): string {
  return createHash("sha256")
    .update(`${name}|${JSON.stringify(args ?? null)}`)
    .digest("hex")
    .slice(0, 16);
}

function preview(value: unknown, max = 300): string {
  const text =
    typeof value === "string" ? value : JSON.stringify(value ?? null);
  return text.length > max ? `${text.slice(0, max)}...` : text;
}

interface Working {
  run: RunRecord;
  state: LoopState;
  spent: Spent;
  limits: Limits;
}

async function persist(ctx: RunCtx, work: Working): Promise<void> {
  work.spent.wallClockMs = Date.now() - work.state.startedAtMs;
  await ctx.store.updateRun(work.run.id, {
    status: work.run.status,
    spent: work.spent,
    state: work.state,
    errorCode: work.run.errorCode,
    errorMessage: work.run.errorMessage,
    finishedAt: work.run.finishedAt,
  });
}

async function setStatus(
  ctx: RunCtx,
  work: Working,
  status: RunStatus
): Promise<void> {
  assertTransition(work.run.status, status);
  work.run.status = status;
  if (isTerminal(status)) work.run.finishedAt = new Date();
  await persist(ctx, work);
}

async function finish(
  ctx: RunCtx,
  work: Working,
  status: RunStatus,
  error?: AgentError
): Promise<RunResult> {
  if (error) {
    work.run.errorCode = error.code;
    work.run.errorMessage = error.message;
  }
  await setStatus(ctx, work, status);
  await ctx.emit({
    type: "run.finished",
    runId: work.run.id,
    status,
    outputId: work.state.savedOutputId,
  });
  if (error && status === "failed") {
    await ctx.emit({
      type: "run.error",
      runId: work.run.id,
      code: error.code,
      message: error.message,
    });
  }
  logAgentEvent("run.finished", {
    runId: work.run.id,
    status,
    errorCode: error?.code,
    durationMs: work.spent.wallClockMs,
  });
  return {
    runId: work.run.id,
    status,
    outputId: work.state.savedOutputId,
    errorCode: error?.code,
    errorMessage: error?.message,
  };
}

function toolCtx(
  ctx: RunCtx,
  work: Working,
  approval?: ToolCtx["approval"]
): ToolCtx {
  return {
    runId: work.run.id,
    ownerId: ctx.owner.ownerId,
    ownerKind: ctx.owner.ownerKind,
    store: ctx.store,
    config: ctx.config,
    signal: ctx.signal,
    fetchFn: ctx.fetchFn,
    approval,
    counters: { humanAsks: work.state.counters.humanAsks },
  };
}

async function recordToolResult(
  ctx: RunCtx,
  work: Working,
  call: { id: string; name: string },
  stepId: string | null,
  args: unknown,
  outcome:
    | { ok: true; result: unknown; truncated: boolean }
    | { ok: false; errorCode: string; message: string; status?: string },
  permission: Parameters<typeof ctx.store.addToolCall>[0]["permission"],
  durationMs: number,
  approvalId: string | null = null
): Promise<void> {
  await ctx.store.addToolCall({
    id: call.id,
    runId: work.run.id,
    stepId,
    toolName: call.name,
    args: redactValue(args),
    result: outcome.ok
      ? redactValue(outcome.result)
      : { error: outcome.message },
    resultTruncated: outcome.ok ? outcome.truncated : false,
    permission,
    approvalId,
    status: outcome.ok
      ? "succeeded"
      : ((outcome.status as "failed" | "rejected" | "blocked") ?? "failed"),
    durationMs,
    errorCode: outcome.ok ? null : outcome.errorCode,
    createdAt: new Date(),
  });
  await ctx.emit({
    type: "tool.result",
    runId: work.run.id,
    callId: call.id,
    ok: outcome.ok,
    preview: preview(outcome.ok ? outcome.result : outcome.message),
    truncated: outcome.ok ? outcome.truncated : false,
  });
  const payload = outcome.ok
    ? JSON.stringify(outcome.result)
    : JSON.stringify({ error: outcome.message, code: outcome.errorCode });
  work.state.history.push({
    role: "tool",
    name: call.name,
    toolCallId: call.id,
    content: wrapUntrustedData(call.name, payload),
  });
}

/** Execute one approved or approval-free tool call. */
async function executeCall(
  ctx: RunCtx,
  def: AgentDef,
  work: Working,
  call: { id: string; name: string; args: unknown },
  stepId: string | null,
  approval?: ToolCtx["approval"]
): Promise<void> {
  const tool = ctx.registry.get(call.name);
  if (!tool)
    throw new AgentError("E_TOOL_UNKNOWN", `Unknown tool ${call.name}`);
  const started = Date.now();
  try {
    const raw = await runToolWithTimeout(
      tool,
      call.args as never,
      toolCtx(ctx, work, approval)
    );
    const parsed = tool.outputSchema.safeParse(raw);
    if (!parsed.success) {
      throw new Error(
        `Tool ${call.name} returned invalid output: ${parsed.error.message}`
      );
    }
    const sanitized = sanitizeToolOutput(parsed.data);
    if (sanitized.findings.length > 0) {
      logAgentEvent("injection.quarantined", {
        runId: work.run.id,
        tool: call.name,
        errorCode: "E_INJECTION_SUSPECTED",
        quarantined: sanitized.quarantined,
      });
    }
    let result: unknown = redactValue(sanitized.value);
    let truncated = false;
    const serialized = JSON.stringify(result);
    if (serialized.length > tool.maxOutputBytes) {
      result = {
        truncatedPreview: serialized.slice(0, tool.maxOutputBytes),
        note: "Tool output truncated to the configured byte limit.",
      };
      truncated = true;
    }
    await recordToolResult(
      ctx,
      work,
      call,
      stepId,
      call.args,
      { ok: true, result, truncated },
      tool.permission,
      Date.now() - started,
      approval?.approvalId ?? null
    );
    if (call.name === "source.add") {
      const record = (
        call.args as { record?: { title?: string; doi?: string } }
      ).record;
      const output = result as { sourceId?: string };
      if (output.sourceId && record?.title) {
        await ctx.emit({
          type: "source.added",
          runId: work.run.id,
          sourceId: output.sourceId,
          title: record.title,
          externalId: record.doi,
        });
      }
    }
    if (call.name === "output.saveDraft") {
      const output = result as { outputId?: string };
      if (output.outputId) work.state.savedOutputId = output.outputId;
    }
    void def;
  } catch (error) {
    const isTimeout = error instanceof ToolTimeoutError;
    const message = error instanceof Error ? error.message : "Tool failed";
    const hash = callHash(call.name, call.args);
    work.state.counters.toolFailures[hash] =
      (work.state.counters.toolFailures[hash] ?? 0) + 1;
    await recordToolResult(
      ctx,
      work,
      call,
      stepId,
      call.args,
      {
        ok: false,
        errorCode: isTimeout ? "E_TOOL_TIMEOUT" : "E_TOOL_FAILED",
        message,
      },
      tool.permission,
      Date.now() - started,
      approval?.approvalId ?? null
    );
  }
}

/**
 * Process the next queued tool call. Returns a RunResult when the
 * run pauses for approval or fails closed, otherwise null.
 */
async function processCall(
  ctx: RunCtx,
  def: AgentDef,
  work: Working,
  call: { id: string; name: string; args: unknown; stepId: string }
): Promise<RunResult | null> {
  work.spent.toolCalls += 1;
  const tool = ctx.registry.get(call.name);

  if (!tool) {
    work.state.counters.unknownTools += 1;
    await recordToolResult(
      ctx,
      work,
      call,
      call.stepId,
      call.args,
      {
        ok: false,
        errorCode: "E_TOOL_UNKNOWN",
        message: `Unknown tool: ${call.name}. Use only the provided tools.`,
        status: "blocked",
      },
      "read",
      0
    );
    if (work.state.counters.unknownTools >= 2) {
      return finish(
        ctx,
        work,
        "failed",
        new AgentError(
          "E_TOOL_UNKNOWN",
          "Model repeatedly called unknown tools."
        )
      );
    }
    return null;
  }

  if (!def.allowedTools.includes(call.name)) {
    await recordToolResult(
      ctx,
      work,
      call,
      call.stepId,
      call.args,
      {
        ok: false,
        errorCode: "E_TOOL_PERMISSION",
        message: `Tool ${call.name} is not allowed for this agent.`,
        status: "blocked",
      },
      tool.permission,
      0
    );
    return finish(
      ctx,
      work,
      "failed",
      new AgentError(
        "E_TOOL_PERMISSION",
        `Tool ${call.name} is not allowed for agent ${def.key}.`
      )
    );
  }

  const parsedArgs = tool.inputSchema.safeParse(call.args);
  if (!parsedArgs.success) {
    work.state.counters.argErrors += 1;
    await recordToolResult(
      ctx,
      work,
      call,
      call.stepId,
      call.args,
      {
        ok: false,
        errorCode: "E_TOOL_ARGS",
        message: `Invalid arguments for ${call.name}: ${parsedArgs.error.issues
          .map(issue => `${issue.path.join(".")}: ${issue.message}`)
          .join("; ")}`,
        status: "blocked",
      },
      tool.permission,
      0
    );
    if (work.state.counters.argErrors > 6) {
      return finish(
        ctx,
        work,
        "failed",
        new AgentError("E_TOOL_ARGS", "Too many invalid tool arguments.")
      );
    }
    return null;
  }
  const args = parsedArgs.data;

  const hash = callHash(call.name, args);
  work.state.counters.identicalCalls[hash] =
    (work.state.counters.identicalCalls[hash] ?? 0) + 1;
  if (work.state.counters.identicalCalls[hash] > 3) {
    await recordToolResult(
      ctx,
      work,
      call,
      call.stepId,
      args,
      {
        ok: false,
        errorCode: "E_TOOL_FAILED",
        message:
          "Identical tool call repeated too many times. Change the arguments or finish.",
        status: "blocked",
      },
      tool.permission,
      0
    );
    return null;
  }

  await ctx.emit({
    type: "tool.requested",
    runId: work.run.id,
    callId: call.id,
    tool: call.name,
    args: redactValue(args),
    permission: tool.permission,
  });

  const isHumanAsk = call.name === "human.ask";
  if (isHumanAsk && work.state.counters.humanAsks >= MAX_HUMAN_ASKS_PER_RUN) {
    await recordToolResult(
      ctx,
      work,
      call,
      call.stepId,
      args,
      {
        ok: false,
        errorCode: "E_TOOL_PERMISSION",
        message: `human.ask limit reached (${MAX_HUMAN_ASKS_PER_RUN} per run). Proceed with stated assumptions.`,
        status: "blocked",
      },
      tool.permission,
      0
    );
    return null;
  }

  if (isHumanAsk || toolNeedsApproval(tool, args, toolCtx(ctx, work))) {
    const kind: PendingCall["kind"] = isHumanAsk
      ? "clarification"
      : tool.permission === "publish"
        ? "publish"
        : "tool";
    const approvalId = nanoid();
    const question = isHumanAsk
      ? (args as { question: string; options?: string[] })
      : undefined;
    const payload = {
      tool: call.name,
      args: redactValue(args),
      question: question?.question,
      options: question?.options,
      reason: isHumanAsk
        ? "The agent needs a clarifying answer."
        : tool.permission === "publish"
          ? "Publishing requires a reviewer decision."
          : "This action requires human approval.",
      risk: tool.permission,
    };
    await ctx.store.createApproval({
      id: approvalId,
      runId: work.run.id,
      toolCallId: call.id,
      kind,
      payload,
      status: "pending",
      decidedBy: null,
      decidedAt: null,
      note: null,
      createdAt: new Date(),
      expiresAt: new Date(Date.now() + ctx.config.approvalExpiryMs),
    });
    work.state.pending = {
      callId: call.id,
      toolName: call.name,
      args,
      approvalId,
      kind,
      stepId: call.stepId,
    };
    if (isHumanAsk) work.state.counters.humanAsks += 1;
    await setStatus(ctx, work, "awaiting_approval");
    await ctx.emit({
      type: "approval.requested",
      runId: work.run.id,
      approvalId,
      kind,
      summary: question?.question ?? payload.reason,
      payload,
    });
    return {
      runId: work.run.id,
      status: "awaiting_approval",
      approvalId,
      outputId: work.state.savedOutputId,
    };
  }

  await executeCall(ctx, def, work, { ...call, args }, call.stepId);
  await persist(ctx, work);
  return null;
}

async function generateWithRetry(ctx: RunCtx, def: AgentDef, work: Working) {
  let lastError: unknown;
  for (let attempt = 0; attempt <= 3; attempt += 1) {
    try {
      return await ctx.llm.generate({
        messages: trimHistory(work.state.history, work.limits.maxPromptTokens),
        tools: ctx.registry.schemasFor(def.allowedTools),
        temperature: def.temperature,
        signal: ctx.signal,
      });
    } catch (error) {
      lastError = error;
      if (attempt === 3) break;
      const backoff = 500 * 2 ** attempt;
      await ctx.sleep(backoff / 2 + Math.random() * (backoff / 2));
    }
  }
  throw new AgentError(
    "E_LLM_UNAVAILABLE",
    `Model adapter failed after retries: ${
      lastError instanceof Error ? lastError.message : "unknown error"
    }`
  );
}

async function loop(
  ctx: RunCtx,
  def: AgentDef,
  work: Working
): Promise<RunResult> {
  try {
    while (true) {
      if (await ctx.isCancelled(work.run.id)) {
        return finish(
          ctx,
          work,
          "cancelled",
          new AgentError("E_CANCELLED", "Run cancelled by the user.")
        );
      }

      const next = work.state.queue.shift();
      if (next) {
        const paused = await processCall(ctx, def, work, next);
        if (paused) return paused;
        continue;
      }

      enforceBudget(
        work.spent,
        work.limits,
        Date.now(),
        work.state.startedAtMs
      );

      const idx = work.state.stepIdx;
      await ctx.emit({ type: "step.started", runId: work.run.id, idx });
      const started = Date.now();
      const turn = await generateWithRetry(ctx, def, work);
      const stepId = nanoid();
      work.state.stepIdx += 1;
      work.spent.steps += 1;
      work.spent.promptTokens += turn.usage.promptTokens;
      work.spent.completionTokens += turn.usage.completionTokens;
      work.spent.costUsd += ctx.llm.estimateCost(turn.usage);
      await ctx.store.addStep({
        id: stepId,
        runId: work.run.id,
        idx,
        modelName: turn.modelName,
        promptTokens: turn.usage.promptTokens,
        completionTokens: turn.usage.completionTokens,
        latencyMs: Date.now() - started,
        assistantText: ctx.config.storePrompts
          ? turn.text
          : turn.text.slice(0, 2000),
        finishReason: turn.finishReason,
        createdAt: new Date(),
      });
      if (turn.text) {
        await ctx.emit({
          type: "model.message",
          runId: work.run.id,
          idx,
          text: turn.text.slice(0, 2000),
        });
      }
      await ctx.emit({
        type: "budget.update",
        runId: work.run.id,
        spent: { ...work.spent },
        limits: work.limits,
      });
      await persist(ctx, work);

      if (turn.toolCalls.length === 0) {
        if (def.validateFinalOutput) {
          try {
            const validated = await def.validateFinalOutput(turn.text, {
              store: ctx.store,
              runId: work.run.id,
              savedOutputId: work.state.savedOutputId,
            });
            if (validated.outputId) {
              work.state.savedOutputId = validated.outputId;
            }
          } catch (error) {
            if (
              error instanceof OutputInvalidError &&
              !work.state.repairAttempted
            ) {
              work.state.repairAttempted = true;
              work.state.history.push({
                role: "assistant",
                content: turn.text,
              });
              work.state.history.push({
                role: "user",
                content:
                  "Your final output was invalid. Fix these problems and " +
                  `return the corrected output: ${error.problems.join("; ")}`,
              });
              await persist(ctx, work);
              continue;
            }
            throw error;
          }
        }
        return finish(ctx, work, "succeeded");
      }

      work.state.history.push({
        role: "assistant",
        content: turn.text,
        toolCalls: turn.toolCalls,
      });
      for (const call of turn.toolCalls.slice(0, def.maxParallelTools)) {
        work.state.queue.push({ ...call, stepId });
      }
      await persist(ctx, work);
    }
  } catch (error) {
    if (error instanceof AgentError) {
      return finish(ctx, work, terminalStatusForError(error.code), error);
    }
    return finish(
      ctx,
      work,
      "failed",
      new AgentError(
        "E_TOOL_FAILED",
        error instanceof Error ? error.message : "Unexpected runtime failure"
      )
    );
  }
}

export async function startRun(
  ctx: RunCtx,
  def: AgentDef,
  input: unknown,
  runIdOverride?: string
): Promise<RunResult> {
  const parsed = def.inputSchema.safeParse(input);
  if (!parsed.success) {
    throw new AgentError(
      "E_OUTPUT_INVALID",
      `Invalid agent input: ${parsed.error.issues
        .map(issue => `${issue.path.join(".")}: ${issue.message}`)
        .join("; ")}`
    );
  }
  const goal = def.goalFromInput(parsed.data as never);
  const limits: Limits = {
    ...defaultLimits(ctx.owner.ownerKind),
    ...ctx.limitsOverride,
  };
  const memory = await retrieveRunMemory(ctx.store, ctx.owner.ownerId, goal);
  const state: LoopState = {
    history: [
      { role: "system", content: def.systemPrompt },
      ...(memory ? [{ role: "user" as const, content: memory }] : []),
      { role: "user", content: goal },
    ],
    stepIdx: 0,
    queue: [],
    pending: null,
    counters: {
      humanAsks: 0,
      argErrors: 0,
      unknownTools: 0,
      identicalCalls: {},
      toolFailures: {},
    },
    repairAttempted: false,
    startedAtMs: Date.now(),
  };
  const run: RunRecord = {
    id: runIdOverride ?? nanoid(),
    ownerId: ctx.owner.ownerId,
    ownerKind: ctx.owner.ownerKind,
    agentKey: def.key,
    goal,
    input: parsed.data,
    status: "queued",
    budget: limits,
    spent: emptySpent(),
    mode: ctx.mode,
    promptHash: promptHash(def),
    state,
    cancelRequested: false,
    errorCode: null,
    errorMessage: null,
    startedAt: new Date(),
    finishedAt: null,
  };
  await ctx.store.createRun(run);
  const work: Working = { run, state, spent: run.spent, limits };
  await setStatus(ctx, work, "running");
  await ctx.emit({
    type: "run.started",
    runId: run.id,
    at: run.startedAt.toISOString(),
  });
  logAgentEvent("run.started", { runId: run.id, tool: def.key });
  return loop(ctx, def, work);
}

export interface ResumeDecision {
  decision: "approved" | "rejected";
  decidedBy: string;
  reviewer: boolean;
  answer?: string;
  note?: string;
}

/**
 * Resume a run paused at an approval, from stored state. Works after
 * a server restart because history, queue and the pending call are
 * persisted on the run record.
 */
export async function resumeRun(
  ctx: RunCtx,
  def: AgentDef,
  runId: string,
  resolution: ResumeDecision
): Promise<RunResult> {
  const run = await ctx.store.getRun(runId);
  if (!run) throw new AgentError("E_NOT_FOUND", "Run not found.");
  if (isTerminal(run.status)) {
    return { runId, status: run.status };
  }
  const state = run.state as LoopState;
  const work: Working = {
    run,
    state,
    spent: run.spent,
    limits: run.budget,
  };
  const pending = state.pending;
  if (run.status !== "awaiting_approval" || !pending) {
    throw new AgentError("E_FORBIDDEN", "Run is not awaiting approval.");
  }
  state.pending = null;
  await setStatus(ctx, work, "running");
  await ctx.emit({
    type: "approval.resolved",
    runId,
    approvalId: pending.approvalId,
    decision: resolution.decision,
    note: resolution.note,
  });

  const call = {
    id: pending.callId,
    name: pending.toolName,
    args: pending.args,
  };
  const tool = ctx.registry.get(pending.toolName);
  if (resolution.decision === "rejected") {
    await recordToolResult(
      ctx,
      work,
      call,
      pending.stepId,
      pending.args,
      {
        ok: false,
        errorCode: "E_APPROVAL_REJECTED",
        message:
          "A human rejected this action. Choose another path or finish without it.",
        status: "rejected",
      },
      tool?.permission ?? "read",
      0,
      pending.approvalId
    );
  } else if (pending.kind === "clarification") {
    await recordToolResult(
      ctx,
      work,
      call,
      pending.stepId,
      pending.args,
      {
        ok: true,
        result: { answer: resolution.answer ?? resolution.note ?? "" },
        truncated: false,
      },
      "read",
      0,
      pending.approvalId
    );
  } else {
    await executeCall(ctx, def, work, call, pending.stepId, {
      approvalId: pending.approvalId,
      decidedBy: resolution.decidedBy,
      reviewer: resolution.reviewer,
    });
  }
  await persist(ctx, work);
  return loop(ctx, def, work);
}
