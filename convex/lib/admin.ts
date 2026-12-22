import { components } from "../_generated/api";
import type { Doc } from "../_generated/dataModel";
import type { ActionCtx, MutationCtx, QueryCtx } from "../_generated/server";
import { PERMISSIONS, type Permission } from "../../src/lib/permissions";
import { currentOwner, fail } from "./chat";

export type Admin = { row: Doc<"admins">; permissions: Permission[] };

export async function permissionsOf(ctx: QueryCtx | MutationCtx, role: Doc<"admins">["role"]): Promise<Permission[]> {
  if (role === "master") return PERMISSIONS.map(permission => permission.id);
  return role ? (await ctx.db.get(role))?.permissions ?? [] : [];
}

/** The signed-in admin, or null for anyone else, including an admin whose access was removed. */
export async function currentAdmin(ctx: QueryCtx | MutationCtx): Promise<Admin | null> {
  const userId = await currentOwner(ctx);
  const row = userId && await ctx.db.query("admins").withIndex("by_user", q => q.eq("userId", userId)).unique();
  return row && row.role ? { row, permissions: await permissionsOf(ctx, row.role) } : null;
}

export async function requirePermission(ctx: QueryCtx | MutationCtx, permission: Permission): Promise<Admin> {
  const admin = await currentAdmin(ctx);
  if (!admin?.permissions.includes(permission)) fail("FORBIDDEN", "Your role doesn’t allow this.");
  return admin;
}

/** Signs an account out everywhere, effective on its next request. */
export async function endSessions(ctx: MutationCtx | ActionCtx, userId: string) {
  await ctx.runMutation(components.betterAuth.adapter.deleteMany, {
    input: { model: "session", where: [{ field: "userId", value: userId }] },
    paginationOpts: { cursor: null, numItems: 1000 },
  });
}
