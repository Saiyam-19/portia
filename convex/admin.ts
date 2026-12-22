import { v } from "convex/values";
import { components, internal } from "./_generated/api";
import { action, internalMutation, internalQuery, mutation, query, type MutationCtx } from "./_generated/server";
import { createAuth } from "./auth";
import { consumeBudget, currentOwner, fail, requireServer } from "./lib/chat";
import { PROVISION_HEADER } from "./lib/gate";
import { ACCESS_CODE } from "../src/lib/access-code";

/** Keyed with the server secret, so a leaked table can't be used to guess a short code. */
async function hashCode(code: string): Promise<string> {
  const bytes = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", bytes.encode(process.env.PORTIA_SERVER_SECRET), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const digest = await crypto.subtle.sign("HMAC", key, bytes.encode(code));
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
}

/** A new code always comes with a new pass, so browsers that entered the old one must enter the new one. */
async function saveCode(ctx: MutationCtx, code: string) {
  const trimmed = code.trim();
  if (trimmed.length < ACCESS_CODE.min || trimmed.length > ACCESS_CODE.max) {
    fail("INVALID_INPUT", `The access code must be ${ACCESS_CODE.min} to ${ACCESS_CODE.max} characters.`);
  }
  const next = { codeHash: await hashCode(trimmed), pass: crypto.randomUUID(), updatedAt: Date.now() };
  const row = await ctx.db.query("adminAccess").unique();
  if (row) await ctx.db.patch(row._id, next);
  else await ctx.db.insert("adminAccess", next);
}

/** Trades the access code for the pass the admin site keeps in a cookie. Null when the code is wrong. */
export const unlock = mutation({
  args: { secret: v.string(), code: v.string(), ip: v.string() },
  returns: v.union(v.string(), v.null()),
  handler: async (ctx, { secret, code, ip }) => {
    requireServer(secret);
    await consumeBudget(ctx, `ip:${ip}`, "access");
    const row = await ctx.db.query("adminAccess").unique();
    return row && row.codeHash === await hashCode(code.trim()) ? row.pass : null;
  },
});

export const passValid = query({
  args: { secret: v.string(), pass: v.string() },
  returns: v.boolean(),
  handler: async (ctx, { secret, pass }) => {
    requireServer(secret);
    return (await ctx.db.query("adminAccess").unique())?.pass === pass;
  },
});

export const setAccessCode = mutation({
  args: { code: v.string() },
  returns: v.null(),
  handler: async (ctx, { code }) => {
    const userId = await currentOwner(ctx);
    const admin = userId && await ctx.db.query("admins").withIndex("by_user", q => q.eq("userId", userId)).unique();
    if (!admin || admin.role !== "master") fail("FORBIDDEN", "Only the master admin can change the access code.");
    await saveCode(ctx, code);
    return null;
  },
});

export const isAdminEmail = internalQuery({
  args: { email: v.string() },
  returns: v.boolean(),
  handler: async (ctx, { email }) =>
    await ctx.db.query("admins").withIndex("by_email", q => q.eq("email", email)).unique() !== null,
});

export const masterEmail = internalQuery({
  args: {},
  returns: v.union(v.string(), v.null()),
  handler: async ctx => (await ctx.db.query("admins").first())?.email ?? null,
});

export const saveMaster = internalMutation({
  args: { userId: v.string(), email: v.string() },
  returns: v.null(),
  handler: async (ctx, { userId, email }) => {
    if (await ctx.db.query("admins").first()) fail("CONFLICT", "A master admin already exists.");
    await ctx.db.insert("admins", { userId, email, role: "master" });
    return null;
  },
});

export const saveDefaultCode = internalMutation({
  args: { code: v.string() },
  returns: v.boolean(),
  handler: async (ctx, { code }) => {
    if (await ctx.db.query("adminAccess").first()) return false;
    await saveCode(ctx, code);
    return true;
  },
});

/**
 * Creates the master admin and the first access code (scripts/seed-admin.ts). Safe to run again:
 * whatever already exists is left alone, so it never undoes a code the master admin has set.
 */
export const seed = action({
  args: { secret: v.string(), email: v.string(), password: v.string(), accessCode: v.string() },
  returns: v.object({ createdMaster: v.boolean(), createdCode: v.boolean() }),
  handler: async (ctx, args): Promise<{ createdMaster: boolean; createdCode: boolean }> => {
    requireServer(args.secret);
    const email = args.email.trim().toLowerCase();
    const existing: string | null = await ctx.runQuery(internal.admin.masterEmail, {});
    if (existing && existing !== email) fail("CONFLICT", `The master admin is already ${existing}.`);
    if (!existing) {
      const { api } = createAuth(ctx);
      const body = { email, password: args.password };
      const headers = new Headers({ [PROVISION_HEADER]: args.secret });
      // An existing account is promoted only if the seeded password opens it: sign-up is public in
      // basic mode, so someone else may have registered this address first.
      const { user } = await api.signUpEmail({ body: { ...body, name: "Admin" }, headers }).catch((error: { body?: { code?: string } }) => {
        if (!error.body?.code?.startsWith("USER_ALREADY_EXISTS")) throw error;
        return api.signInEmail({ body, headers });
      });
      // Admin sessions only ever start behind the access code, so drop any that already exist.
      await ctx.runMutation(components.betterAuth.adapter.deleteMany, {
        input: { model: "session", where: [{ field: "userId", value: user.id }] },
        paginationOpts: { cursor: null, numItems: 1000 },
      });
      await ctx.runMutation(internal.admin.saveMaster, { userId: user.id, email });
    }
    return { createdMaster: !existing, createdCode: await ctx.runMutation(internal.admin.saveDefaultCode, { code: args.accessCode }) };
  },
});
