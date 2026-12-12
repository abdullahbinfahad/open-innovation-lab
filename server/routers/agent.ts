import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { listAgentSummaries } from "../agent/agents";
import { runEvals } from "../agent/evals/harness";
import { resolveOwner } from "../agent/identity";
import { AgentError } from "../agent/runtime/errors";
import { getAgentService } from "../agent/service";
import { exportRunTrace } from "../agent/observability/trace";
import { adminProcedure, publicProcedure, router } from "../_core/trpc";

/**
 * Agent API (spec section 9). Ownership is checked on every
 * procedure. Guests use the device-local identity; the admin role
 * is the reviewer role. Eval procedures are admin only and never
 * exposed to guests.
 */

const identitySchema = z.object({
  guestId: z
    .string()
    .regex(/^[a-z0-9]{20,64}$/i, "Invalid guest workspace identity")
    .optional(),
});

function toTrpcError(error: unknown): never {
  if (error instanceof AgentError) {
    const code =
      error.code === "E_NOT_FOUND"
        ? "NOT_FOUND"
        : error.code === "E_FORBIDDEN"
          ? "FORBIDDEN"
          : error.code === "E_QUOTA" || error.code === "E_DISABLED"
            ? "TOO_MANY_REQUESTS"
            : "BAD_REQUEST";
    throw new TRPCError({ code, message: error.message });
  }
  throw error;
}

async function guard<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (error) {
    return toTrpcError(error);
  }
}

export const agentRouter = router({
  agents: publicProcedure.input(z.object({})).query(() => {
    const service = getAgentService();
    return {
      agents: listAgentSummaries(),
      modeDefault: service.config.modeDefault,
      enabled: service.config.enabled,
    };
  }),

  start: publicProcedure
    .input(
      identitySchema.extend({
        agentKey: z.string().min(1).max(64),
        input: z.unknown(),
        mode: z.enum(["mock", "live"]).optional(),
      })
    )
    .mutation(({ ctx, input }) =>
      guard(() => {
        const owner = resolveOwner(ctx.user, input.guestId);
        const ip =
          ctx.req.headers["x-forwarded-for"]?.toString().split(",")[0] ??
          ctx.req.socket?.remoteAddress ??
          "unknown";
        return getAgentService().start(
          owner,
          input.agentKey,
          input.input,
          input.mode,
          `${owner.ownerId}|${ip}`
        );
      })
    ),

  get: publicProcedure
    .input(identitySchema.extend({ runId: z.string().min(1).max(100) }))
    .query(({ ctx, input }) =>
      guard(() =>
        getAgentService().getDetail(
          resolveOwner(ctx.user, input.guestId),
          input.runId
        )
      )
    ),

  list: publicProcedure
    .input(
      identitySchema.extend({
        limit: z.number().int().min(1).max(100).default(20),
      })
    )
    .query(async ({ ctx, input }) => ({
      runs: await guard(() =>
        getAgentService().list(
          resolveOwner(ctx.user, input.guestId),
          input.limit
        )
      ),
    })),

  cancel: publicProcedure
    .input(identitySchema.extend({ runId: z.string().min(1).max(100) }))
    .mutation(({ ctx, input }) =>
      guard(() =>
        getAgentService().cancel(
          resolveOwner(ctx.user, input.guestId),
          input.runId
        )
      )
    ),

  approve: publicProcedure
    .input(
      identitySchema.extend({
        approvalId: z.string().min(1).max(100),
        note: z.string().max(2000).optional(),
        answer: z.string().max(2000).optional(),
      })
    )
    .mutation(({ ctx, input }) =>
      guard(() =>
        getAgentService().decide(
          resolveOwner(ctx.user, input.guestId),
          input.approvalId,
          "approved",
          { note: input.note, answer: input.answer }
        )
      )
    ),

  reject: publicProcedure
    .input(
      identitySchema.extend({
        approvalId: z.string().min(1).max(100),
        note: z.string().max(2000).optional(),
      })
    )
    .mutation(({ ctx, input }) =>
      guard(() =>
        getAgentService().decide(
          resolveOwner(ctx.user, input.guestId),
          input.approvalId,
          "rejected",
          { note: input.note }
        )
      )
    ),

  output: router({
    review: publicProcedure
      .input(
        identitySchema.extend({
          outputId: z.string().min(1).max(100),
          decision: z.enum(["approved", "rejected", "in_review"]),
          note: z.string().max(2000).optional(),
          editedContent: z.unknown().optional(),
        })
      )
      .mutation(({ ctx, input }) =>
        guard(() =>
          getAgentService().reviewOutput(
            resolveOwner(ctx.user, input.guestId),
            input.outputId,
            input.decision,
            input.note,
            input.editedContent
          )
        )
      ),
  }),

  deleteMyRuns: publicProcedure
    .input(identitySchema)
    .mutation(({ ctx, input }) =>
      guard(() =>
        getAgentService().deleteMyRuns(resolveOwner(ctx.user, input.guestId))
      )
    ),

  /** Admin-only debug export with redaction (spec section 15). */
  exportRun: adminProcedure
    .input(z.object({ runId: z.string().min(1).max(100) }))
    .query(async ({ input }) => {
      const service = getAgentService();
      const store = await service.store();
      const trace = await exportRunTrace(store, input.runId);
      if (!trace) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Run not found" });
      }
      return trace;
    }),
});

export const evalRouter = router({
  run: adminProcedure
    .input(
      z.object({
        agentKey: z.string().min(1).max(64).default("researchCircle"),
        mode: z.enum(["mock", "live"]).default("mock"),
      })
    )
    .mutation(async ({ input }) => {
      const service = getAgentService();
      const store = await service.store();
      const summary = await runEvals({
        agentKey: input.agentKey,
        mode: input.mode,
        store,
      });
      return {
        evalRunId: summary.evalRunId,
        total: summary.total,
        passed: summary.passed,
        bySet: summary.bySet,
      };
    }),

  get: adminProcedure
    .input(z.object({ evalRunId: z.string().min(1).max(100) }))
    .query(async ({ input }) => {
      const service = getAgentService();
      const store = await service.store();
      const run = await store.getEvalRun(input.evalRunId);
      if (!run) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Eval run not found",
        });
      }
      const results = await store.listEvalCaseResults(input.evalRunId);
      return { run, results };
    }),
});
