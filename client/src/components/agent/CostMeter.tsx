import { Progress } from "@/components/ui/progress";
import type { Limits, Spent } from "@shared/agent/runs";

type CostMeterProps = {
  spent: Spent;
  budget: Limits;
};

type MeterRow = {
  label: string;
  valueText: string;
  percent: number;
};

function percentOf(value: number, limit: number): number {
  if (limit <= 0) return value > 0 ? 100 : 0;
  return Math.min(100, Math.round((value / limit) * 100));
}

function barClass(percent: number): string {
  if (percent >= 90) return "[&>[data-slot=progress-indicator]]:bg-red-600";
  if (percent >= 70) return "[&>[data-slot=progress-indicator]]:bg-amber-500";
  return "[&>[data-slot=progress-indicator]]:bg-[#36564a]";
}

function levelText(percent: number): string {
  if (percent >= 90) return "critical, at or above 90 percent of the limit";
  if (percent >= 70) return "warning, at or above 70 percent of the limit";
  return "within limit";
}

export function CostMeter({ spent, budget }: CostMeterProps) {
  const totalTokens = spent.promptTokens + spent.completionTokens;
  const tokenLimit = budget.maxPromptTokens + budget.maxCompletionTokens;

  const rows: MeterRow[] = [
    {
      label: "Steps",
      valueText: `${spent.steps} of ${budget.maxSteps}`,
      percent: percentOf(spent.steps, budget.maxSteps),
    },
    {
      label: "Tool calls",
      valueText: `${spent.toolCalls} of ${budget.maxToolCalls}`,
      percent: percentOf(spent.toolCalls, budget.maxToolCalls),
    },
    {
      label: "Tokens (prompt plus completion)",
      valueText: `${totalTokens.toLocaleString()} of ${tokenLimit.toLocaleString()}`,
      percent: percentOf(totalTokens, tokenLimit),
    },
    {
      label: "Estimated cost",
      valueText: `$${spent.costUsd.toFixed(4)} of $${budget.maxCostUsd.toFixed(2)}`,
      percent: percentOf(spent.costUsd, budget.maxCostUsd),
    },
  ];

  return (
    <section
      aria-label="Run budget usage"
      className="rounded-2xl border border-[#d9e2d6] bg-white p-4"
    >
      <h3 className="text-sm font-bold text-[#173029]">Budget usage</h3>
      <div className="mt-3 space-y-4">
        {rows.map(row => (
          <div key={row.label}>
            <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
              <span className="font-semibold text-[#244237]">{row.label}</span>
              <span className="text-[#587166]">
                {row.valueText} ({row.percent}%, {levelText(row.percent)})
              </span>
            </div>
            <Progress
              value={row.percent}
              aria-label={`${row.label}: ${row.percent} percent of limit used`}
              className={`mt-1.5 bg-[#edf1ea] ${barClass(row.percent)}`}
            />
          </div>
        ))}
      </div>
      <p className="mt-3 text-xs leading-5 text-[#6a8478]">
        Prompt tokens: {spent.promptTokens.toLocaleString()} of{" "}
        {budget.maxPromptTokens.toLocaleString()}. Completion tokens:{" "}
        {spent.completionTokens.toLocaleString()} of{" "}
        {budget.maxCompletionTokens.toLocaleString()}. Elapsed wall clock:{" "}
        {Math.round(spent.wallClockMs / 1000)}s of{" "}
        {Math.round(budget.maxWallClockMs / 1000)}s.
      </p>
    </section>
  );
}
