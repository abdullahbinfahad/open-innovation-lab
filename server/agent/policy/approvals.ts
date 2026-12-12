import type { ApprovalRecord, AgentStore } from "../store/types";

/**
 * Approval decisions (spec sections 7.1, 8.2, Task T10).
 * Approve and reject are idempotent: deciding an already-decided
 * approval returns the existing record unchanged, so a double click
 * or a retried request cannot execute a tool twice.
 */

export interface ApprovalDecision {
  approval: ApprovalRecord;
  /** True only for the call that actually recorded the decision. */
  changed: boolean;
}

export async function decideApproval(
  store: AgentStore,
  approvalId: string,
  decision: "approved" | "rejected",
  decidedBy: string,
  note?: string,
  now = new Date()
): Promise<ApprovalDecision | undefined> {
  const approval = await store.getApproval(approvalId);
  if (!approval) return undefined;
  if (approval.status !== "pending") {
    return { approval, changed: false };
  }
  if (approval.expiresAt && approval.expiresAt <= now) {
    await store.updateApproval(approvalId, { status: "expired" });
    return {
      approval: { ...approval, status: "expired" },
      changed: false,
    };
  }
  const patch: Partial<ApprovalRecord> = {
    status: decision,
    decidedBy,
    decidedAt: now,
    note: note ?? null,
  };
  await store.updateApproval(approvalId, patch);
  return { approval: { ...approval, ...patch }, changed: true };
}

export function isExpired(approval: ApprovalRecord, now = new Date()) {
  return (
    approval.status === "pending" &&
    approval.expiresAt !== null &&
    approval.expiresAt <= now
  );
}
