import type { Permission } from "@shared/agent/tools";

/**
 * Permission matrix (spec section 8.2). Agents cannot be granted
 * destructive tools in v1; the registry rejects them at registration.
 */

export interface PermissionRule {
  /** Approval required by default for this permission level. */
  approvalByDefault: boolean;
  /** Only a human with the reviewer role may approve. */
  reviewerOnly: boolean;
  /** Whether an agent may hold this permission at all in v1. */
  grantable: boolean;
}

export const PERMISSION_MATRIX: Record<Permission, PermissionRule> = {
  read: { approvalByDefault: false, reviewerOnly: false, grantable: true },
  external: {
    approvalByDefault: false,
    reviewerOnly: false,
    grantable: true,
  },
  write: { approvalByDefault: false, reviewerOnly: false, grantable: true },
  publish: { approvalByDefault: true, reviewerOnly: true, grantable: true },
  destructive: {
    approvalByDefault: true,
    reviewerOnly: true,
    grantable: false,
  },
};

export function isGrantable(permission: Permission): boolean {
  return PERMISSION_MATRIX[permission].grantable;
}
