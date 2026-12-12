import type { AgentStore } from "../store/types";
import { redactValue } from "../policy/redaction";

/**
 * Debug export of a run (spec section 15): admin-only at the API
 * layer, redaction applied here. The stored steps and tool calls are
 * the trace; this assembles them into one JSON document.
 */
export async function exportRunTrace(store: AgentStore, runId: string) {
  const run = await store.getRun(runId);
  if (!run) return undefined;
  const [steps, toolCalls, approvals, sources, outputs, events] =
    await Promise.all([
      store.listSteps(runId),
      store.listToolCalls(runId),
      store.listApprovals(runId),
      store.listSources(runId),
      store.listOutputs(runId),
      store.listEvents(runId, 0),
    ]);
  return redactValue({
    run: { ...run, state: undefined },
    steps,
    toolCalls,
    approvals,
    sources,
    outputs,
    events,
  });
}
