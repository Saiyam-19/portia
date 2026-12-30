import { v } from "convex/values";
import { api, internal } from "./_generated/api";
import { action, internalMutation, internalQuery, mutation, query } from "./_generated/server";
import { createAdminAccount } from "./lib/accounts";
import { insertCode, hashCode } from "./lib/accessCodes";
import { consumeBudget, fail, requireServer } from "./lib/chat";

/** Trades an access code for the pass the admin site keeps in a cookie. Null when the code is wrong. */
export const unlock = mutation({
  args: { secret: v.string(), code: v.string(), ip: v.string() },
  returns: v.union(v.string(), v.null()),
  handler: async (ctx, { secret, code, ip }) => {
    requireServer(secret);
    await consumeBudget(ctx, `ip:${ip}`, "access");
    const codeHash = await hashCode(code.trim());
    const row = await ctx.db.query("accessCodes").withIndex("by_hash", q => q.eq("codeHash", codeHash)).unique();
    if (!row) return null;
    await ctx.db.patch(row._id, { lastUsedAt: Date.now() });
    return row.pass;
  },
});

/** False once the code that gave the pass is revoked, so its browsers must enter another. */
export const passValid = query({
  args: { secret: v.string(), pass: v.string() },
  returns: v.boolean(),
  handler: async (ctx, { secret, pass }) => {
    requireServer(secret);
    return await ctx.db.query("accessCodes").withIndex("by_pass", q => q.eq("pass", pass)).unique() !== null;
  },
});

/** For the sign-in hook: whether an address belongs to an admin, and to one who still has access. */
export const adminStatus = internalQuery({
  args: { email: v.string() },
  returns: v.union(v.literal("none"), v.literal("active"), v.literal("removed")),
  handler: async (ctx, { email }) => {
    const admin = await ctx.db.query("admins").withIndex("by_email", q => q.eq("email", email)).unique();
    if (!admin) return "none" as const;
    return admin.role ? "active" as const : "removed" as const;
  },
});

/** Whether nobody has claimed the admin site yet. Admin rows are never deleted, so once false it stays false. */
export const needsMaster = query({
  args: { secret: v.string() },
  returns: v.boolean(),
  handler: async (ctx, { secret }) => {
    requireServer(secret);
    return await ctx.db.query("admins").first() === null;
  },
});

export const saveMaster = internalMutation({
  args: { userId: v.string(), email: v.string() },
  returns: v.null(),
  handler: async (ctx, { userId, email }) => {
    if (await ctx.db.query("admins").first()) fail("CONFLICT", "The master admin already exists. Sign in instead.");
    await ctx.db.insert("admins", { userId, email, role: "master" });
    return null;
  },
});

/** Makes the first person past the access code the master admin. Everyone after is added in the settings. */
export const createMaster = action({
  args: { secret: v.string(), name: v.string(), email: v.string(), password: v.string() },
  returns: v.null(),
  handler: async (ctx, { secret, password, ...args }) => {
    if (!await ctx.runQuery(api.admin.needsMaster, { secret })) fail("CONFLICT", "The master admin already exists. Sign in instead.");
    if (password.length < 8 || password.length > 128) fail("INVALID_INPUT", "The password must be 8 to 128 characters.");
    await createAdminAccount(ctx, { ...args, password }, account => ctx.runMutation(internal.admin.saveMaster, account));
    return null;
  },
});

/** Sets the first access code (scripts/seed-admin.ts). Once there is a code, it changes nothing. */
export const seed = mutation({
  args: { secret: v.string(), accessCode: v.string() },
  returns: v.boolean(),
  handler: async (ctx, { secret, accessCode }) => {
    requireServer(secret);
    if (await ctx.db.query("accessCodes").first()) return false;
    await insertCode(ctx, "Default", accessCode);
    return true;
  },
});
