import { v } from "convex/values";
import { internal } from "./_generated/api";
import type { Doc } from "./_generated/dataModel";
import { action, internalMutation, internalQuery, mutation, query, type MutationCtx, type QueryCtx } from "./_generated/server";
import { authComponent, createAuth } from "./auth";
import { insertCode } from "./lib/accessCodes";
import { endSessions, permissionsOf, requirePermission, type Admin } from "./lib/admin";
import { fail } from "./lib/chat";
import { isAllowedEmail, PROVISION_HEADER } from "./lib/gate";
import { vPermission } from "./validators";
import type { Permission } from "../src/lib/permissions";

const MAX_NAME = 60;

function label(value: string, what: string) {
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > MAX_NAME) fail("INVALID_INPUT", `${what} must be 1 to ${MAX_NAME} characters.`);
  return trimmed;
}

/** Nobody can hand out, change or take away a permission they don't hold themselves. */
function requireHeld(me: Admin, permissions: readonly Permission[]) {
  if (!permissions.every(permission => me.permissions.includes(permission))) {
    fail("FORBIDDEN", "This involves a permission you don’t have yourself.");
  }
}

/** Another admin the caller may change: never the master admin, themselves, or someone who can do more. */
async function manageable(ctx: QueryCtx | MutationCtx, me: Admin, adminId: Doc<"admins">["_id"]) {
  const target = await ctx.db.get(adminId);
  if (!target) fail("NOT_FOUND", "That admin no longer exists.");
  if (target.role === "master") fail("FORBIDDEN", "The master admin can’t be changed.");
  if (target._id === me.row._id) fail("FORBIDDEN", "You can’t change your own access.");
  requireHeld(me, await permissionsOf(ctx, target.role));
  return target;
}

export const overview = query({
  args: {},
  returns: v.object({
    me: v.id("admins"),
    held: v.array(vPermission),
    admins: v.array(v.object({
      id: v.id("admins"), email: v.string(), name: v.string(),
      role: v.union(v.literal("master"), v.id("adminRoles"), v.null()), manageable: v.boolean(),
    })),
    roles: v.array(v.object({ id: v.id("adminRoles"), name: v.string(), permissions: v.array(vPermission), admins: v.number(), editable: v.boolean() })),
    codes: v.array(v.object({ id: v.id("accessCodes"), label: v.string(), createdAt: v.number(), lastUsedAt: v.union(v.number(), v.null()) })),
  }),
  handler: async ctx => {
    const me = await requirePermission(ctx, "access:manage");
    const [admins, roles, codes] = await Promise.all([
      ctx.db.query("admins").take(200), ctx.db.query("adminRoles").take(100), ctx.db.query("accessCodes").take(100),
    ]);
    const held = (permissions: readonly Permission[]) => permissions.every(permission => me.permissions.includes(permission));
    return {
      me: me.row._id,
      held: me.permissions,
      admins: await Promise.all(admins.map(async admin => ({
        id: admin._id, email: admin.email, role: admin.role,
        name: (await authComponent.getAnyUserById(ctx, admin.userId))?.name ?? "",
        manageable: admin.role !== "master" && admin._id !== me.row._id && held(roles.find(role => role._id === admin.role)?.permissions ?? []),
      }))),
      roles: roles.map(role => ({
        id: role._id, name: role.name, permissions: role.permissions,
        admins: admins.filter(admin => admin.role === role._id).length,
        editable: role._id !== me.row.role && held(role.permissions),
      })),
      codes: codes.map(code => ({ id: code._id, label: code.label, createdAt: code.createdAt, lastUsedAt: code.lastUsedAt ?? null })),
    };
  },
});

export const saveRole = mutation({
  args: { roleId: v.optional(v.id("adminRoles")), name: v.string(), permissions: v.array(vPermission) },
  returns: v.null(),
  handler: async (ctx, { roleId, ...args }) => {
    const me = await requirePermission(ctx, "access:manage");
    const name = label(args.name, "The role’s name");
    const permissions = [...new Set(args.permissions)];
    if (!permissions.length) fail("INVALID_INPUT", "Choose at least one permission.");
    requireHeld(me, permissions);
    const roles = await ctx.db.query("adminRoles").take(100);
    if (roles.some(role => role._id !== roleId && role.name.toLowerCase() === name.toLowerCase())) fail("CONFLICT", "A role with that name already exists.");
    if (!roleId) {
      if (roles.length >= 100) fail("CONFLICT", "There are already 100 roles. Delete one first.");
      await ctx.db.insert("adminRoles", { name, permissions });
      return null;
    }
    const role = roles.find(item => item._id === roleId);
    if (!role) fail("NOT_FOUND", "That role no longer exists.");
    if (role._id === me.row.role) fail("FORBIDDEN", "You can’t change your own role.");
    requireHeld(me, role.permissions);
    await ctx.db.patch(roleId, { name, permissions });
    return null;
  },
});

export const removeRole = mutation({
  args: { roleId: v.id("adminRoles") },
  returns: v.null(),
  handler: async (ctx, { roleId }) => {
    const me = await requirePermission(ctx, "access:manage");
    const role = await ctx.db.get(roleId);
    if (!role) return null;
    requireHeld(me, role.permissions);
    if (await ctx.db.query("admins").withIndex("by_role", q => q.eq("role", roleId)).first()) {
      fail("CONFLICT", "Admins still have this role. Give them another one first.");
    }
    await ctx.db.delete(roleId);
    return null;
  },
});

/** A null role removes access: the account is signed out and can't sign in, but keeps its chats. */
export const setAdminRole = mutation({
  args: { adminId: v.id("admins"), roleId: v.union(v.id("adminRoles"), v.null()) },
  returns: v.null(),
  handler: async (ctx, { adminId, roleId }) => {
    const me = await requirePermission(ctx, "access:manage");
    const target = await manageable(ctx, me, adminId);
    if (roleId) {
      if (!await ctx.db.get(roleId)) fail("NOT_FOUND", "That role no longer exists.");
      requireHeld(me, await permissionsOf(ctx, roleId));
    }
    await ctx.db.patch(adminId, { role: roleId });
    if (!roleId) await endSessions(ctx, target.userId);
    return null;
  },
});

export const createCode = mutation({
  args: { label: v.string(), code: v.string() },
  returns: v.null(),
  handler: async (ctx, args) => {
    await requirePermission(ctx, "access:manage");
    if ((await ctx.db.query("accessCodes").take(100)).length >= 100) fail("CONFLICT", "There are already 100 codes. Revoke one first.");
    await insertCode(ctx, label(args.label, "The label"), args.code);
    return null;
  },
});

export const revokeCode = mutation({
  args: { codeId: v.id("accessCodes") },
  returns: v.null(),
  handler: async (ctx, { codeId }) => {
    await requirePermission(ctx, "access:manage");
    if (!await ctx.db.get(codeId)) return null;
    // Without a code nobody could reach the sign-in form again.
    if ((await ctx.db.query("accessCodes").take(2)).length < 2) fail("CONFLICT", "This is the only access code. Create another before revoking it.");
    await ctx.db.delete(codeId);
    return null;
  },
});

// ── Accounts ─────────────────────────────────────────────────────────────────
// There is no email service, so a generated password is shown once to whoever made it, to pass on.

/** 20 characters without look-alikes, about 116 bits. */
function newPassword() {
  const alphabet = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const limit = 256 - (256 % alphabet.length);
  let password = "";
  while (password.length < 20) {
    for (const byte of crypto.getRandomValues(new Uint8Array(32))) {
      if (byte < limit && password.length < 20) password += alphabet[byte % alphabet.length];
    }
  }
  return password;
}

export const checkRole = internalQuery({
  args: { roleId: v.id("adminRoles") },
  returns: v.null(),
  handler: async (ctx, { roleId }) => {
    const me = await requirePermission(ctx, "access:manage");
    if (!await ctx.db.get(roleId)) fail("NOT_FOUND", "That role no longer exists.");
    requireHeld(me, await permissionsOf(ctx, roleId));
    return null;
  },
});

export const insertAdmin = internalMutation({
  args: { userId: v.string(), email: v.string(), roleId: v.id("adminRoles") },
  returns: v.null(),
  handler: async (ctx, { userId, email, roleId }) => {
    const me = await requirePermission(ctx, "access:manage");
    if (!await ctx.db.get(roleId)) fail("NOT_FOUND", "That role no longer exists.");
    requireHeld(me, await permissionsOf(ctx, roleId));
    await ctx.db.insert("admins", { userId, email, role: roleId });
    // Creating an account also signs it in; admin sessions only start behind an access code.
    await endSessions(ctx, userId);
    return null;
  },
});

export const addAdmin = action({
  args: { name: v.string(), email: v.string(), roleId: v.id("adminRoles") },
  returns: v.object({ password: v.string() }),
  handler: async (ctx, args): Promise<{ password: string }> => {
    await ctx.runQuery(internal.access.checkRole, { roleId: args.roleId });
    const name = label(args.name, "The name");
    const email = args.email.trim().toLowerCase();
    if (!isAllowedEmail(email)) fail("INVALID_INPUT", "This address isn’t on the deployment’s allowed list (PORTIA_ALLOWED_EMAILS).");
    const password = newPassword();
    const auth = createAuth(ctx);
    const { user } = await auth.api.signUpEmail({
      body: { name, email, password },
      headers: new Headers({ [PROVISION_HEADER]: process.env.PORTIA_SERVER_SECRET ?? "" }),
    }).catch((error: { body?: { code?: string; message?: string } }) => {
      if (error.body?.code?.startsWith("USER_ALREADY_EXISTS")) fail("CONFLICT", "That address already has a Berthwise account. Use a different one for admin access.");
      if (error.body?.message) fail("INVALID_INPUT", error.body.message);
      throw error;
    });
    try {
      await ctx.runMutation(internal.access.insertAdmin, { userId: user.id, email, roleId: args.roleId });
    } catch (error) {
      await (await auth.$context).internalAdapter.deleteUser(user.id);
      throw error;
    }
    return { password };
  },
});

export const manageableUser = internalQuery({
  args: { adminId: v.id("admins") },
  returns: v.string(),
  handler: async (ctx, { adminId }) =>
    (await manageable(ctx, await requirePermission(ctx, "access:manage"), adminId)).userId,
});

export const resetPassword = action({
  args: { adminId: v.id("admins") },
  returns: v.object({ password: v.string() }),
  handler: async (ctx, { adminId }): Promise<{ password: string }> => {
    const userId: string = await ctx.runQuery(internal.access.manageableUser, { adminId });
    const { password: { hash }, internalAdapter } = await createAuth(ctx).$context;
    const password = newPassword();
    await internalAdapter.updatePassword(userId, await hash(password));
    await endSessions(ctx, userId);
    return { password };
  },
});
