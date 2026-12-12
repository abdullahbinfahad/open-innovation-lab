import type { AgentSummary } from "@shared/agent/runs";
import type { AgentDef } from "../runtime/types";
import { researchCircleAgent } from "./researchCircle/agent";

/**
 * Static agent registry. Only the flagship exists in v1; the Next
 * tier agents (Thread Summarizer, AI PDF/Document Agent,
 * Multi-Agent Task Manager) are Planned and start only after the
 * flagship validation gate (spec sections 12.7 and 18).
 */
export const AGENTS: Record<string, AgentDef> = {
  [researchCircleAgent.key]: researchCircleAgent,
};

export function getAgentDef(key: string): AgentDef | undefined {
  return AGENTS[key];
}

export function listAgentSummaries(): AgentSummary[] {
  return Object.values(AGENTS).map(def => ({
    key: def.key,
    name: def.name,
    description: def.description,
    status: def.status,
    allowedTools: [...def.allowedTools],
  }));
}
