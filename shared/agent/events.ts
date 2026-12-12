import { z } from "zod";
import { permissionSchema } from "./tools";
import {
  approvalKindSchema,
  errorCodeSchema,
  limitsSchema,
  runStatusSchema,
  spentSchema,
} from "./runs";

/** Run events streamed to the client (spec section 6.1). */

export const runEventSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("run.started"),
    runId: z.string(),
    at: z.string(),
  }),
  z.object({
    type: z.literal("step.started"),
    runId: z.string(),
    idx: z.number().int(),
  }),
  z.object({
    type: z.literal("model.message"),
    runId: z.string(),
    idx: z.number().int(),
    text: z.string(),
  }),
  z.object({
    type: z.literal("tool.requested"),
    runId: z.string(),
    callId: z.string(),
    tool: z.string(),
    args: z.unknown(),
    permission: permissionSchema,
  }),
  z.object({
    type: z.literal("approval.requested"),
    runId: z.string(),
    approvalId: z.string(),
    kind: approvalKindSchema,
    summary: z.string(),
    payload: z.unknown(),
  }),
  z.object({
    type: z.literal("approval.resolved"),
    runId: z.string(),
    approvalId: z.string(),
    decision: z.enum(["approved", "rejected"]),
    note: z.string().optional(),
  }),
  z.object({
    type: z.literal("tool.result"),
    runId: z.string(),
    callId: z.string(),
    ok: z.boolean(),
    preview: z.string(),
    truncated: z.boolean(),
  }),
  z.object({
    type: z.literal("source.added"),
    runId: z.string(),
    sourceId: z.string(),
    title: z.string(),
    externalId: z.string().optional(),
  }),
  z.object({
    type: z.literal("budget.update"),
    runId: z.string(),
    spent: spentSchema,
    limits: limitsSchema,
  }),
  z.object({
    type: z.literal("run.finished"),
    runId: z.string(),
    status: runStatusSchema,
    outputId: z.string().optional(),
  }),
  z.object({
    type: z.literal("run.error"),
    runId: z.string(),
    code: errorCodeSchema,
    message: z.string(),
  }),
]);
export type RunEvent = z.infer<typeof runEventSchema>;

/** A stored event with its replay sequence number (SSE id). */
export const storedRunEventSchema = z.object({
  seq: z.number().int().positive(),
  event: runEventSchema,
  at: z.string(),
});
export type StoredRunEvent = z.infer<typeof storedRunEventSchema>;
