import { v } from "convex/values";
import { internalQuery, mutation, query } from "./_generated/server";
import { insertCode, hashCode } from "./lib/accessCodes";
import { consumeBudget, requireServer } from "./lib/chat";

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

/** For the sign-in hook: whether an address belongs to an admin, and to one with an account and access. */
export const adminStatus = internalQuery({
  args: { email: v.string() },
  returns: v.union(v.literal("none"), v.literal("active"), v.literal("invited"), v.literal("removed")),
  handler: async (ctx, { email }) => {
    const admin = await ctx.db.query("admins").withIndex("by_email", q => q.eq("email", email)).unique();
    if (!admin) return "none" as const;
    if (!admin.role) return "removed" as const;
    return admin.userId ? "active" as const : "invited" as const;
  },
});

/** Whether nobody has claimed the admin site yet. The master admin’s row is never deleted, so once false it stays false. */
export const needsMaster = query({
  args: { secret: v.string() },
  returns: v.boolean(),
  handler: async (ctx, { secret }) => {
    requireServer(secret);
    return await ctx.db.query("admins").first() === null;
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
