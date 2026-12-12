import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { AgentApprovalDto } from "@shared/agent/runs";
import { Check, Loader2, X } from "lucide-react";
import { useState } from "react";

export type ApprovalPayload = {
  tool?: string;
  args?: unknown;
  question?: string;
  options?: string[];
  reason?: string;
  risk?: string;
};

type ApprovalCardProps = {
  approval: AgentApprovalDto;
  pending: boolean;
  onApprove: (
    approvalId: string,
    options: { note?: string; answer?: string }
  ) => Promise<void>;
  onReject: (approvalId: string, note?: string) => Promise<void>;
};

function parsePayload(payload: unknown): ApprovalPayload {
  if (!payload || typeof payload !== "object") return {};
  const record = payload as Record<string, unknown>;
  return {
    tool: typeof record.tool === "string" ? record.tool : undefined,
    args: record.args,
    question: typeof record.question === "string" ? record.question : undefined,
    options: Array.isArray(record.options)
      ? record.options.filter(
          (option): option is string => typeof option === "string"
        )
      : undefined,
    reason: typeof record.reason === "string" ? record.reason : undefined,
    risk: typeof record.risk === "string" ? record.risk : undefined,
  };
}

const KIND_LABELS: Record<AgentApprovalDto["kind"], string> = {
  tool: "Tool approval",
  clarification: "Clarification question",
  publish: "Publish approval",
};

const STATUS_STYLES: Record<AgentApprovalDto["status"], string> = {
  pending: "border-[#d8c58a] bg-[#fdf3d7] text-[#7a5b12]",
  approved: "border-[#9fc7a8] bg-[#d8f4e3] text-[#175c3d]",
  rejected: "border-red-300 bg-red-50 text-red-700",
  expired: "border-[#c8d6ca] bg-[#edf1ea] text-[#587166]",
};

export function ApprovalCard({
  approval,
  pending,
  onApprove,
  onReject,
}: ApprovalCardProps) {
  const payload = parsePayload(approval.payload);
  const [note, setNote] = useState("");
  const [answer, setAnswer] = useState("");
  const [submitted, setSubmitted] = useState(false);

  const isPending = approval.status === "pending";
  const disabled = !isPending || pending || submitted;
  const isClarification = approval.kind === "clarification";
  const summary =
    payload.question ??
    payload.reason ??
    (payload.tool
      ? `The agent wants to run the tool "${payload.tool}".`
      : "The agent is waiting for a human decision.");

  async function decide(action: () => Promise<void>) {
    setSubmitted(true);
    try {
      await action();
    } catch {
      // The parent shows an error toast. Re-enable so the user can retry.
      setSubmitted(false);
    }
  }

  return (
    <article
      aria-label={`${KIND_LABELS[approval.kind]}, status ${approval.status}`}
      className={`rounded-2xl border p-4 ${
        isPending
          ? "border-[#d8c58a] bg-[#fffdf2]"
          : "border-[#d9e2d6] bg-white"
      }`}
    >
      <div className="flex flex-wrap items-center gap-2">
        <h4 className="text-sm font-bold text-[#173029]">
          {KIND_LABELS[approval.kind]}
        </h4>
        <Badge variant="outline" className={STATUS_STYLES[approval.status]}>
          Status: {approval.status}
        </Badge>
        {payload.risk && (
          <Badge
            variant="outline"
            className="border-[#c8d6ca] bg-[#edf1ea] text-[#486459]"
          >
            Risk: {payload.risk}
          </Badge>
        )}
      </div>

      <p className="mt-2 text-sm leading-6 text-[#36564a]">{summary}</p>
      {payload.tool && (
        <p className="mt-1 text-xs text-[#6a8478]">
          Tool: <code className="font-semibold">{payload.tool}</code>
        </p>
      )}
      {payload.reason && payload.question && (
        <p className="mt-1 text-xs leading-5 text-[#6a8478]">
          Reason: {payload.reason}
        </p>
      )}

      {payload.args !== undefined && (
        <details className="mt-3 rounded-xl bg-[#f4f6ef] p-3">
          <summary className="cursor-pointer text-xs font-bold text-[#36564a]">
            Exact arguments
          </summary>
          <pre className="mt-2 max-h-64 overflow-auto whitespace-pre-wrap break-words text-xs leading-5 text-[#244237]">
            {JSON.stringify(payload.args, null, 2)}
          </pre>
        </details>
      )}

      {!isPending && (
        <p className="mt-3 text-xs leading-5 text-[#6a8478]">
          Decision recorded: {approval.status}
          {approval.decidedAt
            ? ` on ${new Date(approval.decidedAt).toLocaleString()}`
            : ""}
          {approval.note ? `. Note: ${approval.note}` : ""}
        </p>
      )}

      {isPending && (
        <div className="mt-4 space-y-3">
          {isClarification && (
            <div className="space-y-2">
              {payload.options && payload.options.length > 0 && (
                <div
                  className="flex flex-wrap gap-2"
                  role="group"
                  aria-label="Suggested answers"
                >
                  {payload.options.map(option => (
                    <Button
                      key={option}
                      type="button"
                      variant="outline"
                      aria-pressed={answer === option}
                      disabled={disabled}
                      onClick={() => setAnswer(option)}
                      className={`rounded-full ${
                        answer === option
                          ? "border-[#173029] bg-[#d9ff81] text-[#173029]"
                          : "border-[#bed0c1] bg-white text-[#36564a]"
                      }`}
                    >
                      {option}
                    </Button>
                  ))}
                </div>
              )}
              <div>
                <Label htmlFor={`approval-answer-${approval.id}`}>
                  Your answer
                </Label>
                <Input
                  id={`approval-answer-${approval.id}`}
                  value={answer}
                  onChange={event => setAnswer(event.target.value)}
                  disabled={disabled}
                  placeholder="Type an answer, or pick a suggested option above"
                  className="mt-1 border-[#c8d6ca] bg-white"
                />
              </div>
            </div>
          )}

          <div>
            <Label htmlFor={`approval-note-${approval.id}`}>
              Note (optional)
            </Label>
            <Input
              id={`approval-note-${approval.id}`}
              value={note}
              onChange={event => setNote(event.target.value)}
              disabled={disabled}
              placeholder="Optional note recorded with your decision"
              className="mt-1 border-[#c8d6ca] bg-white"
            />
          </div>

          <div className="flex flex-wrap gap-2">
            {isClarification ? (
              <Button
                type="button"
                className="rounded-full bg-[#173029] text-[#d9ff81] hover:bg-[#294b40]"
                disabled={disabled || answer.trim().length === 0}
                onClick={() =>
                  void decide(() =>
                    onApprove(approval.id, {
                      answer: answer.trim(),
                      note: note.trim() || undefined,
                    })
                  )
                }
              >
                {pending || submitted ? (
                  <Loader2
                    className="mr-2 size-4 animate-spin"
                    aria-hidden="true"
                  />
                ) : (
                  <Check className="mr-2 size-4" aria-hidden="true" />
                )}
                Submit answer
              </Button>
            ) : (
              <Button
                type="button"
                className="rounded-full bg-[#173029] text-[#d9ff81] hover:bg-[#294b40]"
                disabled={disabled}
                onClick={() =>
                  void decide(() =>
                    onApprove(approval.id, {
                      note: note.trim() || undefined,
                    })
                  )
                }
              >
                {pending || submitted ? (
                  <Loader2
                    className="mr-2 size-4 animate-spin"
                    aria-hidden="true"
                  />
                ) : (
                  <Check className="mr-2 size-4" aria-hidden="true" />
                )}
                Approve
              </Button>
            )}
            <Button
              type="button"
              variant="outline"
              className="rounded-full border-red-300 bg-white font-semibold text-red-700 hover:bg-red-50 hover:text-red-800"
              disabled={disabled}
              onClick={() =>
                void decide(() =>
                  onReject(approval.id, note.trim() || undefined)
                )
              }
            >
              <X className="mr-2 size-4" aria-hidden="true" />
              Reject
            </Button>
          </div>
        </div>
      )}
    </article>
  );
}
