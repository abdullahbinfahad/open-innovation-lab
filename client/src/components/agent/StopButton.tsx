import { Button } from "@/components/ui/button";
import type { RunStatus } from "@shared/agent/runs";
import { Loader2, OctagonX } from "lucide-react";

type StopButtonProps = {
  status: RunStatus;
  pending: boolean;
  onStop: () => void;
};

const STOPPABLE: readonly RunStatus[] = [
  "queued",
  "running",
  "awaiting_approval",
];

export function StopButton({ status, pending, onStop }: StopButtonProps) {
  if (!STOPPABLE.includes(status)) return null;

  return (
    <Button
      type="button"
      variant="outline"
      className="rounded-full border-red-300 bg-white font-semibold text-red-700 hover:bg-red-50 hover:text-red-800"
      disabled={pending}
      onClick={onStop}
      aria-label="Stop this run"
    >
      {pending ? (
        <Loader2 className="mr-2 size-4 animate-spin" aria-hidden="true" />
      ) : (
        <OctagonX className="mr-2 size-4" aria-hidden="true" />
      )}
      {pending ? "Stopping..." : "Stop run"}
    </Button>
  );
}
