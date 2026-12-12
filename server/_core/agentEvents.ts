import type { Express, Request, Response } from "express";
import { resolveOwner } from "../agent/identity";
import { getAgentService } from "../agent/service";
import { isTerminal } from "../agent/runtime/state";
import { sdk } from "./sdk";

/**
 * SSE run event stream (spec section 9):
 * GET /api/agent/runs/:runId/events
 * Same auth as agent.get (session cookie or guestId query param).
 * Supports Last-Event-ID replay from stored events, then live
 * events, and closes after run.finished or run.error.
 */
export function registerAgentEventRoutes(app: Express): void {
  app.get(
    "/api/agent/runs/:runId/events",
    async (req: Request, res: Response) => {
      const runId = req.params.runId;
      let user = null;
      try {
        user = await sdk.authenticateRequest(req);
      } catch {
        user = null;
      }
      const guestId =
        typeof req.query.guestId === "string" ? req.query.guestId : undefined;
      let owner;
      try {
        owner = resolveOwner(user, guestId);
      } catch {
        res.status(401).json({ error: "unauthorized" });
        return;
      }
      const service = getAgentService();
      const store = await service.store();
      const run = await store.getRun(runId);
      if (!run) {
        res.status(404).json({ error: "run not found" });
        return;
      }
      if (run.ownerId !== owner.ownerId && !owner.reviewer) {
        res.status(403).json({ error: "forbidden" });
        return;
      }

      res.writeHead(200, {
        "content-type": "text/event-stream",
        "cache-control": "no-cache",
        connection: "keep-alive",
      });

      const lastEventId = Number.parseInt(
        req.headers["last-event-id"]?.toString() ?? "0",
        10
      );
      let lastSeq = Number.isFinite(lastEventId) ? lastEventId : 0;
      let closed = false;

      const send = (seq: number, event: unknown) => {
        if (closed) return;
        res.write(`id: ${seq}\ndata: ${JSON.stringify(event)}\n\n`);
      };

      const replay = await store.listEvents(runId, lastSeq);
      for (const item of replay) {
        send(item.seq, item.event);
        lastSeq = item.seq;
        if (
          item.event.type === "run.finished" ||
          item.event.type === "run.error"
        ) {
          closed = true;
          res.end();
          return;
        }
      }
      const freshRun = await store.getRun(runId);
      if (freshRun && isTerminal(freshRun.status)) {
        closed = true;
        res.end();
        return;
      }

      const unsubscribe = service.onEvent(runId, stored => {
        if (stored.seq <= lastSeq) return;
        lastSeq = stored.seq;
        send(stored.seq, stored.event);
        if (
          stored.event.type === "run.finished" ||
          stored.event.type === "run.error"
        ) {
          closed = true;
          unsubscribe();
          res.end();
        }
      });
      const heartbeat = setInterval(() => {
        if (!closed) res.write(": heartbeat\n\n");
      }, 15_000);
      req.on("close", () => {
        closed = true;
        clearInterval(heartbeat);
        unsubscribe();
      });
    }
  );
}
