import { ConvexError, v } from "convex/values";
import { internal } from "./_generated/api";
import { action, internalMutation, internalQuery, mutation, query } from "./_generated/server";
import { looksLikeEmail } from "../src/lib/email";
import { adminByEmail, createAccount, hasAccount, readSignUpToken, signUpKind, signUpUrl } from "./lib/accounts";
import { consumeBudget, fail, requireServer } from "./lib/chat";
import { basicAuthEnabled, isAllowedEmail } from "./lib/gate";

const LINK_DEAD = "This link no longer works. Get a new one.";
const vKind = v.union(v.literal("customer"), v.literal("master"), v.literal("invited"));

/**
 * Emails the link an account is created from. Answers the same whether or not the address can have
 * one: the owner of an existing account is told by email.
 */
export const requestLink = mutation({
  args: { secret: v.string(), email: v.string(), admin: v.boolean(), ip: v.string() },
  returns: v.null(),
  handler: async (ctx, { secret, admin, ip, ...args }) => {
    requireServer(secret);
    await consumeBudget(ctx, `ip:${ip}`, "link");
    const email = args.email.trim().toLowerCase();
    if (!looksLikeEmail(email)) fail("INVALID_INPUT", "Enter a valid email address.");
    if (!isAllowedEmail(email)) fail("FORBIDDEN", "This email isn’t allowed here.");
    if (!admin && !basicAuthEnabled()) fail("FORBIDDEN", "Account creation is not enabled for this preview.");
    const kind = await signUpKind(ctx, { email, admin });
    if (kind) {
      await ctx.runMutation(internal.email.send, { to: email, kind: kind === "invited" ? "invite" : "signup", url: await signUpUrl({ email, admin }) });
    } else if (admin && await ctx.db.query("admins").first() === null) {
      // Only someone past the access code gets here, and the master admin's screen has nowhere else to go.
      fail("CONFLICT", "That address already has a Berthwise account. Use a different one for admin access.");
    } else if (!admin && await hasAccount(ctx, email) && !await adminByEmail(ctx, email)) {
      await ctx.runMutation(internal.email.send, { to: email, kind: "exists", url: `${process.env.APP_SITE_URL || process.env.SITE_URL}/login` });
    }
    return null;
  },
});

/** The address a link was sent to, or null once it has expired or can no longer make an account. */
export const openLink = query({
  args: { secret: v.string(), token: v.string() },
  returns: v.union(v.string(), v.null()),
  handler: async (ctx, { secret, token }) => {
    requireServer(secret);
    const link = await readSignUpToken(token);
    return link && await signUpKind(ctx, link) ? link.email : null;
  },
});

export const kindOf = internalQuery({
  args: { email: v.string(), admin: v.boolean() },
  returns: v.union(vKind, v.null()),
  handler: signUpKind,
});

/** Ties a new account to its admin row, unless someone else became the master or the invitation was withdrawn meanwhile. */
export const claimAdmin = internalMutation({
  args: { userId: v.string(), email: v.string(), kind: vKind },
  returns: v.null(),
  handler: async (ctx, { userId, email, kind }) => {
    const row = await adminByEmail(ctx, email);
    if (kind === "customer") {
      if (row) fail("CONFLICT", LINK_DEAD);
    } else if (kind === "master") {
      if (await ctx.db.query("admins").first()) fail("CONFLICT", "The master admin already exists. Sign in instead.");
      await ctx.db.insert("admins", { userId, email, role: "master" });
    } else {
      if (!row?.role || row.userId) fail("CONFLICT", LINK_DEAD);
      await ctx.db.patch(row._id, { userId });
    }
    return null;
  },
});

/** Creates the account a link was sent for. */
export const complete = action({
  args: { secret: v.string(), token: v.string(), name: v.string(), password: v.string() },
  returns: v.null(),
  handler: async (ctx, { secret, token, name, password }): Promise<null> => {
    requireServer(secret);
    const link = await readSignUpToken(token);
    const kind: "customer" | "master" | "invited" | null = link && await ctx.runQuery(internal.signup.kindOf, link);
    if (!link || !kind) throw new ConvexError({ code: "LINK_DEAD", message: LINK_DEAD });
    await createAccount(ctx, { name, email: link.email, password }, userId => ctx.runMutation(internal.signup.claimAdmin, { userId, email: link.email, kind }));
    return null;
  },
});
