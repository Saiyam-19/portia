import { signJWT, verifyJWT } from "better-auth/crypto";
import { components } from "../_generated/api";
import type { Doc } from "../_generated/dataModel";
import type { ActionCtx, MutationCtx, QueryCtx } from "../_generated/server";
import { createAuth } from "../auth";
import { fail, label } from "./chat";
import { basicAuthEnabled, isAllowedEmail } from "./gate";

const LINK_SECONDS = 24 * 60 * 60;

/** Which address a sign-up link was sent to, and whether it makes an admin account. */
export type SignUpLink = { email: string; admin: boolean };

const secret = () => process.env.BETTER_AUTH_SECRET ?? fail("FORBIDDEN", "Sign-up is not configured.");

/** The link that proves an address. In the fragment, its token stays out of server logs and Referer headers. */
export async function signUpUrl({ email, admin }: SignUpLink): Promise<string> {
  const site = admin ? process.env.ADMIN_SITE_URL : process.env.APP_SITE_URL || process.env.SITE_URL;
  // The claim's name keeps these apart from Better Auth's own tokens, signed with the same secret.
  return `${site}/sign-up#token=${await signJWT({ signUp: email, admin }, secret(), LINK_SECONDS)}`;
}

export async function readSignUpToken(token: string): Promise<SignUpLink | null> {
  const claims = await verifyJWT<{ signUp?: unknown; admin?: unknown }>(token, secret());
  return typeof claims?.signUp === "string" && typeof claims.admin === "boolean" ? { email: claims.signUp, admin: claims.admin } : null;
}

export async function hasAccount(ctx: QueryCtx | MutationCtx, email: string): Promise<boolean> {
  return await ctx.runQuery(components.betterAuth.adapter.findOne, { model: "user", where: [{ field: "email", value: email }] }) !== null;
}

export async function adminByEmail(ctx: QueryCtx | MutationCtx, email: string): Promise<Doc<"admins"> | null> {
  return await ctx.db.query("admins").withIndex("by_email", q => q.eq("email", email)).unique();
}

/**
 * What creating an account with this address would make: a customer, the master admin while there is no
 * admin yet, or the admin someone invited. Null when it can't have one.
 */
export async function signUpKind(ctx: QueryCtx | MutationCtx, { email, admin }: SignUpLink): Promise<"customer" | "master" | "invited" | null> {
  if (!isAllowedEmail(email) || await hasAccount(ctx, email)) return null;
  const row = await adminByEmail(ctx, email);
  if (!admin) return !row && basicAuthEnabled() ? "customer" : null;
  if (row) return row.role && !row.userId ? "invited" : null;
  return await ctx.db.query("admins").first() ? null : "master";
}

/** Creates an account for an address already proved by a link, and has `save` record it, or leaves nothing behind. */
export async function createAccount(
  ctx: ActionCtx,
  { email, password, ...args }: { name: string; email: string; password: string },
  save: (userId: string) => Promise<unknown>,
) {
  const name = label(args.name, "The name");
  if (password.length < 8 || password.length > 128) fail("INVALID_INPUT", "The password must be 8 to 128 characters.");
  const { internalAdapter, password: { hash } } = await createAuth(ctx).$context;
  const passwordHash = await hash(password);
  const user = await internalAdapter.createUser({ name, email, emailVerified: true }, { method: "email-password" });
  try {
    await internalAdapter.linkAccount({ userId: user.id, providerId: "credential", accountId: user.id, password: passwordHash });
    await save(user.id);
  } catch (error) {
    await internalAdapter.deleteUser(user.id);
    throw error;
  }
}
