import { z } from "zod";
import { permissionSchema, storedSourceSchema } from "./tools";

/** Run, budget, error and DTO contracts (spec sections 5.2, 6.2, 6.3). */

export const runStatusValues = [
  "queued",
  "running",
  "awaiting_approval",
  "succeeded",
  "failed",
  "cancelled",
  "budget_exceeded",
  "step_limit",
  "timed_out",
] as const;
export const runStatusSchema = z.enum(runStatusValues);
export type RunStatus = z.infer<typeof runStatusSchema>;

export const TERMINAL_RUN_STATUSES: readonly RunStatus[] = [
  "succeeded",
  "failed",
  "cancelled",
  "budget_exceeded",
  "step_limit",
  "timed_out",
];

export const approvalKindValues = ["tool", "clarification", "publish"] as const;
export const approvalKindSchema = z.enum(approvalKindValues);
export type ApprovalKind = z.infer<typeof approvalKindSchema>;

export const approvalStatusValues = [
  "pending",
  "approved",
  "rejected",
  "expired",
] as const;
export const approvalStatusSchema = z.enum(approvalStatusValues);
export type ApprovalStatus = z.infer<typeof approvalStatusSchema>;

export const outputReviewStatusValues = [
  "draft",
  "in_review",
  "approved",
  "rejected",
  "published",
] as const;
export const outputReviewStatusSchema = z.enum(outputReviewStatusValues);
export type OutputReviewStatus = z.infer<typeof outputReviewStatusSchema>;

export const agentModeValues = ["live", "mock"] as const;
export const agentModeSchema = z.enum(agentModeValues);
export type AgentMode = z.infer<typeof agentModeSchema>;

export const errorCodeValues = [
  "E_BUDGET",
  "E_STEP_LIMIT",
  "E_TIMEOUT",
  "E_TOOL_UNKNOWN",
  "E_TOOL_ARGS",
  "E_TOOL_PERMISSION",
  "E_TOOL_TIMEOUT",
  "E_TOOL_FAILED",
  "E_APPROVAL_REJECTED",
  "E_APPROVAL_EXPIRED",
  "E_LLM_UNAVAILABLE",
  "E_OUTPUT_INVALID",
  "E_INJECTION_SUSPECTED",
  "E_CANCELLED",
  "E_QUOTA",
  "E_DISABLED",
  "E_NOT_FOUND",
  "E_FORBIDDEN",
] as const;
export const errorCodeSchema = z.enum(errorCodeValues);
export type ErrorCode = z.infer<typeof errorCodeSchema>;

export const limitsSchema = z.object({
  maxSteps: z.number().int().positive(),
  maxToolCalls: z.number().int().positive(),
  maxPromptTokens: z.number().int().positive(),
  maxCompletionTokens: z.number().int().positive(),
  maxCostUsd: z.number().nonnegative(),
  maxWallClockMs: z.number().int().positive(),
});
export type Limits = z.infer<typeof limitsSchema>;

export const spentSchema = z.object({
  steps: z.number().int().nonnegative(),
  toolCalls: z.number().int().nonnegative(),
  promptTokens: z.number().int().nonnegative(),
  completionTokens: z.number().int().nonnegative(),
  costUsd: z.number().nonnegative(),
  wallClockMs: z.number().int().nonnegative(),
});
export type Spent = z.infer<typeof spentSchema>;

/**
 * Provisional defaults from spec section 6.2. The owner confirms real
 * limits after measuring per-run cost (Task T13).
 */
export function defaultLimits(ownerKind: "guest" | "user"): Limits {
  return {
    maxSteps: 12,
    maxToolCalls: 40,
    maxPromptTokens: 120_000,
    maxCompletionTokens: 30_000,
    maxCostUsd: ownerKind === "guest" ? 0.5 : 2.0,
    maxWallClockMs: 180_000,
  };
}

export function emptySpent(): Spent {
  return {
    steps: 0,
    toolCalls: 0,
    promptTokens: 0,
    completionTokens: 0,
    costUsd: 0,
    wallClockMs: 0,
  };
}

export const agentRunDtoSchema = z.object({
  id: z.string(),
  agentKey: z.string(),
  goal: z.string(),
  status: runStatusSchema,
  mode: agentModeSchema,
  budget: limitsSchema,
  spent: spentSchema,
  errorCode: z.string().nullable(),
  errorMessage: z.string().nullable(),
  startedAt: z.string(),
  finishedAt: z.string().nullable(),
});
export type AgentRunDto = z.infer<typeof agentRunDtoSchema>;

export const agentStepDtoSchema = z.object({
  id: z.string(),
  runId: z.string(),
  idx: z.number().int(),
  modelName: z.string(),
  promptTokens: z.number().int(),
  completionTokens: z.number().int(),
  latencyMs: z.number().int(),
  assistantText: z.string(),
  finishReason: z.string(),
});
export type AgentStepDto = z.infer<typeof agentStepDtoSchema>;

export const agentToolCallDtoSchema = z.object({
  id: z.string(),
  runId: z.string(),
  stepId: z.string().nullable(),
  toolName: z.string(),
  args: z.unknown(),
  result: z.unknown().nullable(),
  resultTruncated: z.boolean(),
  permission: permissionSchema,
  approvalId: z.string().nullable(),
  status: z.string(),
  durationMs: z.number().int(),
  errorCode: z.string().nullable(),
});
export type AgentToolCallDto = z.infer<typeof agentToolCallDtoSchema>;

export const agentApprovalDtoSchema = z.object({
  id: z.string(),
  runId: z.string(),
  toolCallId: z.string().nullable(),
  kind: approvalKindSchema,
  payload: z.unknown(),
  status: approvalStatusSchema,
  decidedBy: z.string().nullable(),
  decidedAt: z.string().nullable(),
  note: z.string().nullable(),
  createdAt: z.string(),
});
export type AgentApprovalDto = z.infer<typeof agentApprovalDtoSchema>;

export const agentOutputDtoSchema = z.object({
  id: z.string(),
  runId: z.string(),
  kind: z.string(),
  content: z.unknown(),
  reviewStatus: outputReviewStatusSchema,
  reviewedBy: z.string().nullable(),
  reviewedAt: z.string().nullable(),
  disclosureText: z.string(),
  createdAt: z.string(),
});
export type AgentOutputDto = z.infer<typeof agentOutputDtoSchema>;

export const agentRunDetailSchema = z.object({
  run: agentRunDtoSchema,
  steps: z.array(agentStepDtoSchema),
  toolCalls: z.array(agentToolCallDtoSchema),
  approvals: z.array(agentApprovalDtoSchema),
  sources: z.array(storedSourceSchema),
  outputs: z.array(agentOutputDtoSchema),
});
export type AgentRunDetail = z.infer<typeof agentRunDetailSchema>;

export const agentSummarySchema = z.object({
  key: z.string(),
  name: z.string(),
  description: z.string(),
  status: z.enum(["Planned", "In progress"]),
  allowedTools: z.array(z.string()),
});
export type AgentSummary = z.infer<typeof agentSummarySchema>;
