import { createHash } from "node:crypto";
import { TRPCError } from "@trpc/server";
import type { RunOwner } from "./runtime/types";

/**
 * Owner identity for agent runs. Signed-in users own runs as
 * user:<id> and the admin role is the reviewer role (owner is the
 * first reviewer). Guests use the same device-local identity as the
 * assistant workspace, hashed the same way as server/db.ts, so no
 * database row is needed for mock mode.
 */

export interface IdentityUser {
  id: number;
  role: string;
}

export function guestOwnerId(guestId: string): string {
  const digest = createHash("sha256")
    .update(guestId)
    .digest("hex")
    .slice(0, 48);
  return `guest:${digest}`;
}

export function resolveOwner(
  user: IdentityUser | null,
  guestId?: string
): RunOwner {
  if (user) {
    return {
      ownerId: `user:${user.id}`,
      ownerKind: "user",
      reviewer: user.role === "admin",
    };
  }
  if (guestId && /^[a-z0-9]{20,64}$/i.test(guestId)) {
    return {
      ownerId: guestOwnerId(guestId),
      ownerKind: "guest",
      reviewer: false,
    };
  }
  throw new TRPCError({
    code: "UNAUTHORIZED",
    message:
      "Open the Agent Console from this device to start a guest workspace.",
  });
}
