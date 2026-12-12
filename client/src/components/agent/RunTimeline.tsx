import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { RunEvent } from "@shared/agent/events";
import type { AgentRunDetail } from "@shared/agent/runs";
import { Pause, Play } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";

type RunTimelineProps = {
  detail: AgentRunDetail;
  liveEvents: RunEvent[];
};

type TimelineEntry = {
  key: string;
  title: string;
  body?: string;
  badges: string[];
  detailsLabel?: string;
  detailsText?: string;
};

function previewUnknown(value: unknown): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "string") return value;
  try {
    return JSON.stringify(value, null, 2);
  } catch {
    return String(value);
  }
}

function buildEntries(
  detail: AgentRunDetail,
  liveEvents: RunEvent[]
): TimelineEntry[] {
  const entries: TimelineEntry[] = [];
  const { run, steps, toolCalls, approvals, sources } = detail;

  entries.push({
    key: "run-started",
    title: "Run created",
    body: run.goal,
    badges: [`status: ${run.status}`, `mode: ${run.mode}`],
  });

  const sortedSteps = [...steps].sort((a, b) => a.idx - b.idx);
  const toolCallsByStep = new Map<string, typeof toolCalls>();
  const orphanToolCalls: typeof toolCalls = [];
  for (const call of toolCalls) {
    if (call.stepId) {
      const list = toolCallsByStep.get(call.stepId) ?? [];
      list.push(call);
      toolCallsByStep.set(call.stepId, list);
    } else {
      orphanToolCalls.push(call);
    }
  }

  const pushToolCall = (call: (typeof toolCalls)[number]) => {
    entries.push({
      key: `tool-${call.id}`,
      title: `Tool call: ${call.toolName}`,
      badges: [
        `permission: ${call.permission}`,
        `status: ${call.status}`,
        ...(call.durationMs > 0 ? [`${call.durationMs} ms`] : []),
        ...(call.errorCode ? [`error: ${call.errorCode}`] : []),
        ...(call.resultTruncated ? ["result truncated"] : []),
      ],
      detailsLabel: "Tool arguments and result",
      detailsText: [
        `Arguments:\n${previewUnknown(call.args)}`,
        call.result !== null
          ? `Result:\n${previewUnknown(call.result)}`
          : "Result: not recorded yet.",
      ].join("\n\n"),
    });
  };

  for (const step of sortedSteps) {
    entries.push({
      key: `step-${step.id}`,
      title: `Model message (step ${step.idx})`,
      body: step.assistantText || "(no text in this step)",
      badges: [
        `model: ${step.modelName}`,
        `tokens: ${step.promptTokens + step.completionTokens}`,
        ...(step.finishReason ? [`finish: ${step.finishReason}`] : []),
      ],
    });
    for (const call of toolCallsByStep.get(step.id) ?? []) pushToolCall(call);
  }
  for (const call of orphanToolCalls) pushToolCall(call);

  for (const approval of approvals) {
    entries.push({
      key: `approval-${approval.id}`,
      title: `Approval (${approval.kind})`,
      body:
        approval.status === "pending"
          ? "Waiting for a human decision."
          : `Decision: ${approval.status}${approval.note ? `. Note: ${approval.note}` : ""}`,
      badges: [`status: ${approval.status}`],
    });
  }

  for (const source of sources) {
    entries.push({
      key: `source-${source.id}`,
      title: "Source added",
      body: source.title,
      badges: [
        ...(source.year ? [`year: ${source.year}`] : []),
        source.doi ? `DOI: ${source.doi}` : "no DOI",
      ],
    });
  }

  // Append live events that the stored detail does not already represent,
  // so a reconnect or a refetch does not duplicate timeline entries.
  const stepIdxSeen = new Set(sortedSteps.map(step => step.idx));
  const toolCallIds = new Set(toolCalls.map(call => call.id));
  const approvalIds = new Set(approvals.map(approval => approval.id));
  const sourceIds = new Set(sources.map(source => source.id));
  let latestBudget: Extract<RunEvent, { type: "budget.update" }> | undefined;

  liveEvents.forEach((event, index) => {
    const key = `live-${index}-${event.type}`;
    switch (event.type) {
      case "run.started":
        break;
      case "step.started":
        if (!stepIdxSeen.has(event.idx)) {
          entries.push({
            key,
            title: `Step ${event.idx} started`,
            badges: ["live"],
          });
        }
        break;
      case "model.message":
        if (!stepIdxSeen.has(event.idx)) {
          entries.push({
            key,
            title: `Model message (step ${event.idx})`,
            body: event.text,
            badges: ["live"],
          });
        }
        break;
      case "tool.requested":
        if (!toolCallIds.has(event.callId)) {
          entries.push({
            key,
            title: `Tool requested: ${event.tool}`,
            badges: [`permission: ${event.permission}`, "live"],
            detailsLabel: "Tool arguments",
            detailsText: previewUnknown(event.args),
          });
        }
        break;
      case "approval.requested":
        if (!approvalIds.has(event.approvalId)) {
          entries.push({
            key,
            title: `Approval requested (${event.kind})`,
            body: event.summary,
            badges: ["status: pending", "live"],
          });
        }
        break;
      case "approval.resolved":
        entries.push({
          key,
          title: "Approval resolved",
          body: `Decision: ${event.decision}${event.note ? `. Note: ${event.note}` : ""}`,
          badges: [`status: ${event.decision}`, "live"],
        });
        break;
      case "tool.result":
        entries.push({
          key,
          title: event.ok ? "Tool result received" : "Tool call failed",
          body: event.preview,
          badges: [
            event.ok ? "status: ok" : "status: failed",
            ...(event.truncated ? ["result truncated"] : []),
            "live",
          ],
        });
        break;
      case "source.added":
        if (!sourceIds.has(event.sourceId)) {
          entries.push({
            key,
            title: "Source added",
            body: event.title,
            badges: ["live"],
          });
        }
        break;
      case "budget.update":
        latestBudget = event;
        break;
      case "run.finished":
        entries.push({
          key,
          title: "Run finished",
          badges: [`status: ${event.status}`, "live"],
        });
        break;
      case "run.error":
        entries.push({
          key,
          title: "Run error",
          body: event.message,
          badges: [`error: ${event.code}`, "live"],
        });
        break;
    }
  });

  if (latestBudget) {
    const { spent, limits } = latestBudget;
    entries.push({
      key: "live-budget-latest",
      title: "Budget update",
      body: `Steps ${spent.steps} of ${limits.maxSteps}, tool calls ${spent.toolCalls} of ${limits.maxToolCalls}, estimated cost $${spent.costUsd.toFixed(4)} of $${limits.maxCostUsd.toFixed(2)}.`,
      badges: ["live"],
    });
  }

  return entries;
}

export function RunTimeline({ detail, liveEvents }: RunTimelineProps) {
  const entries = useMemo(
    () => buildEntries(detail, liveEvents),
    [detail, liveEvents]
  );
  const [autoScroll, setAutoScroll] = useState(true);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!autoScroll) return;
    const node = scrollRef.current;
    if (node) node.scrollTop = node.scrollHeight;
  }, [entries.length, autoScroll]);

  const latest = entries[entries.length - 1];

  return (
    <section
      aria-label="Run timeline"
      className="rounded-2xl border border-[#d9e2d6] bg-white p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-bold text-[#173029]">Run timeline</h3>
        <Button
          type="button"
          variant="outline"
          size="sm"
          aria-pressed={!autoScroll}
          onClick={() => setAutoScroll(value => !value)}
          className="rounded-full border-[#bed0c1] bg-transparent text-[#36564a]"
        >
          {autoScroll ? (
            <Pause className="mr-1.5 size-3.5" aria-hidden="true" />
          ) : (
            <Play className="mr-1.5 size-3.5" aria-hidden="true" />
          )}
          {autoScroll ? "Pause auto-scroll" : "Resume auto-scroll"}
        </Button>
      </div>

      <p className="sr-only" aria-live="polite">
        {latest
          ? `Latest timeline update: ${latest.title}. ${latest.badges.join(", ")}.`
          : "No timeline updates yet."}
      </p>

      {entries.length === 0 ? (
        <p className="mt-3 text-sm leading-6 text-[#587166]">
          No timeline events yet. Events appear here while the run progresses.
        </p>
      ) : (
        <div
          ref={scrollRef}
          className="mt-4 max-h-[32rem] overflow-y-auto pr-1"
        >
          <ol className="relative space-y-4 border-l-2 border-[#d9e2d6] pl-5">
            {entries.map(entry => (
              <li key={entry.key} className="relative">
                <span
                  aria-hidden="true"
                  className="absolute -left-[1.65rem] top-1.5 size-2.5 rounded-full border-2 border-[#fbfcf8] bg-[#36564a]"
                />
                <p className="text-sm font-semibold text-[#244237]">
                  {entry.title}
                </p>
                {entry.badges.length > 0 && (
                  <div className="mt-1 flex flex-wrap gap-1.5">
                    {entry.badges.map(badge => (
                      <Badge
                        key={badge}
                        variant="outline"
                        className="border-[#c8d6ca] bg-[#edf1ea] text-[11px] text-[#486459]"
                      >
                        {badge}
                      </Badge>
                    ))}
                  </div>
                )}
                {entry.body && (
                  <p className="mt-1 whitespace-pre-wrap break-words text-sm leading-6 text-[#486459]">
                    {entry.body}
                  </p>
                )}
                {entry.detailsText && (
                  <details className="mt-2 rounded-xl bg-[#f4f6ef] p-3">
                    <summary className="cursor-pointer text-xs font-bold text-[#36564a]">
                      {entry.detailsLabel ?? "Details"}
                    </summary>
                    <pre className="mt-2 max-h-64 overflow-auto whitespace-pre-wrap break-words text-xs leading-5 text-[#244237]">
                      {entry.detailsText}
                    </pre>
                  </details>
                )}
              </li>
            ))}
          </ol>
        </div>
      )}
    </section>
  );
}
