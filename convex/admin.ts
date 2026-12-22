import { v } from "convex/values";
import { internal } from "./_generated/api";
import { action, internalMutation, internalQuery, mutation, query } from "./_generated/server";
import { createAuth } from "./auth";
import { createVerifiedAccount } from "./lib/accounts";
import { insertCode, hashCode } from "./lib/accessCodes";
import { endSessions } from "./lib/admin";
import { consumeBudget, fail, requireServer } from "./lib/chat";
import { isAllowedEmail } from "./lib/gate";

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

export const masterEmail = internalQuery({
  args: {},
  returns: v.union(v.string(), v.null()),
  handler: async ctx => (await ctx.db.query("admins").withIndex("by_role", q => q.eq("role", "master")).unique())?.email ?? null,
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
    if (await ctx.db.query("accessCodes").first()) return false;
    await insertCode(ctx, "Default", code);
    return true;
  },
});

/**
 * Creates the master admin and the first access code (scripts/seed-admin.ts). Safe to run again:
 * whatever already exists is left alone, so it never undoes a change made in the settings.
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
      if (!isAllowedEmail(email)) fail("INVALID_INPUT", "This address isn’t on the deployment’s allowed list (PORTIA_ALLOWED_EMAILS).");
      let userId = (await createVerifiedAccount(ctx, { name: "Admin", email, password: args.password }))?.id;
      if (!userId) {
        // An existing account is promoted only if the seeded password opens it: sign-up is public in
        // basic mode, so someone else may have registered this address first.
        const { internalAdapter, password } = await createAuth(ctx).$context;
        userId = (await internalAdapter.findUserByEmail(email))!.user.id;
        const hash = (await internalAdapter.findCredentialAccount(userId))?.password;
        if (!hash || !await password.verify({ hash, password: args.password })) {
          fail("CONFLICT", "That address already has an account with a different password.");
        }
        await internalAdapter.updateUser(userId, { emailVerified: true });
      }
      // Admin sessions only ever start behind the access code, so drop any that already exist.
      await endSessions(ctx, userId);
      await ctx.runMutation(internal.admin.saveMaster, { userId, email });
    }
    return { createdMaster: !existing, createdCode: await ctx.runMutation(internal.admin.saveDefaultCode, { code: args.accessCode }) };
  },
});
