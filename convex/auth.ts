import { createClient, type GenericCtx } from "@convex-dev/better-auth";
import { convex } from "@convex-dev/better-auth/plugins";
import { requireRunMutationCtx } from "@convex-dev/better-auth/utils";
import { APIError, createAuthMiddleware, isAPIError } from "better-auth/api";
import { betterAuth } from "better-auth/minimal";
import type { BetterAuthOptions } from "better-auth/minimal";
import { v } from "convex/values";
import { components, internal } from "./_generated/api";
import type { DataModel } from "./_generated/dataModel";
import { mutation, query } from "./_generated/server";
import authConfig from "./auth.config";
import { ADMIN_HEADER, PROVISION_HEADER, basicAuthEnabled, hasServerSecret, isAllowedEmail, portiaEnabled } from "./lib/gate";
import { permissionsOf } from "./lib/admin";
import { consumeBudget, requireServer } from "./lib/chat";
import { vPermission } from "./validators";

const AUTH_BASE_PATH = "/api/auth";
const COOKIE_PREFIX = "portia-migration";
/** Where people use the app. Without its own address, that is the landing page's. */
const appUrl = process.env.APP_SITE_URL || process.env.SITE_URL;
const adminUrl = process.env.ADMIN_SITE_URL;

export const authComponent = createClient<DataModel>(components.betterAuth);

function assertAuthRequestAllowed(path: string, email: unknown): void {
  if (!portiaEnabled()) {
    throw new APIError("SERVICE_UNAVAILABLE", {
      message: "Portia is disabled.",
    });
  }
  if (path !== "/sign-up/email" && path !== "/sign-in/email") return;
  const normalized = typeof email === "string" ? email.trim().toLowerCase() : "";
  if (!normalized || !isAllowedEmail(normalized)) {
    throw new APIError("FORBIDDEN", {
      message: "This account is not allowed.",
    });
  }
}

/** Admin accounts belong to the admin address and all others to the app's, so one is never mailed from the other. */
async function belongsHere(ctx: GenericCtx<DataModel>, email: string, atAdmin: boolean): Promise<boolean> {
  const status: "none" | "active" | "removed" = await ctx.runQuery(internal.admin.adminStatus, { email: email.toLowerCase() });
  return status === (atAdmin ? "active" : "none");
}

export const createAuthOptions = (ctx: GenericCtx<DataModel>) =>
  ({
    appName: "Plisto",
    baseURL: appUrl,
    trustedOrigins: adminUrl ? [adminUrl] : [],
    basePath: AUTH_BASE_PATH,
    secret: process.env.BETTER_AUTH_SECRET,
    database: authComponent.adapter(ctx),
    emailAndPassword: {
      enabled: true,
      requireEmailVerification: true,
      minPasswordLength: 8,
      maxPasswordLength: 128,
      revokeSessionsOnPasswordReset: true,
      sendResetPassword: async ({ user, token }, request) => {
        const atAdmin = hasServerSecret(request?.headers.get(ADMIN_HEADER));
        if (!await belongsHere(ctx, user.email, atAdmin)) return;
        // In the fragment, the token stays out of server logs and Referer headers.
        const url = `${atAdmin ? adminUrl : appUrl}/reset-password#token=${token}`;
        await requireRunMutationCtx(ctx).runMutation(internal.email.send, { to: user.email, kind: "reset", url });
      },
      // Opening the reset link proves the address just as the confirmation link does.
      onPasswordReset: async ({ user }) => {
        if (user.emailVerified) return;
        await requireRunMutationCtx(ctx).runMutation(components.betterAuth.adapter.updateOne, {
          input: { model: "user", where: [{ field: "_id", value: user.id }], update: { emailVerified: true } },
        });
      },
      // Sign-up answers the same for a taken address, so its owner is told by email.
      onExistingUserSignUp: async ({ user }) => {
        if (!await belongsHere(ctx, user.email, false)) return;
        await requireRunMutationCtx(ctx).runMutation(internal.email.send, { to: user.email, kind: "exists", url: `${appUrl}/login` });
      },
    },
    emailVerification: {
      sendOnSignIn: true,
      autoSignInAfterVerification: true,
      expiresIn: 24 * 60 * 60,
      sendVerificationEmail: async ({ user, url }) => {
        // The link signs in, which for an admin would skip the access code.
        if (!await belongsHere(ctx, user.email, false)) return;
        await requireRunMutationCtx(ctx).runMutation(internal.email.send, { to: user.email, kind: "verify", url });
      },
    },
    advanced: { cookiePrefix: COOKIE_PREFIX },
    rateLimit: { enabled: true, storage: "database", window: 60, max: 30, customRules: { "/convex/jwks": false, "/convex/token": { window: 60, max: 120 }, "/sign-in/email": { window: 60, max: 8 }, "/sign-up/email": { window: 60, max: 4 }, "/send-verification-email": { window: 60, max: 4 }, "/request-password-reset": { window: 60, max: 4 }, "/reset-password": { window: 60, max: 8 } } },
    hooks: {
      before: createAuthMiddleware(async (hookCtx) => {
        assertAuthRequestAllowed(hookCtx.path, hookCtx.body?.email);
        if (
          hookCtx.path === "/sign-up/email" && !basicAuthEnabled() &&
          !hasServerSecret(hookCtx.headers?.get(PROVISION_HEADER) ?? null)
        ) {
          throw new APIError("FORBIDDEN", {
            message: "Account provisioning is restricted.",
          });
        }
        // An admin account signs in at the admin address, behind the access code, and no other account
        // does. Checked here because this endpoint is also reachable directly on the Convex site URL.
        const atAdmin = hasServerSecret(hookCtx.headers?.get(ADMIN_HEADER));
        if (hookCtx.path === "/sign-up/email" && atAdmin) {
          throw new APIError("FORBIDDEN", { message: "Accounts can’t be created here." });
        }
        if (hookCtx.path === "/sign-in/email") {
          const email = String(hookCtx.body?.email).trim().toLowerCase();
          if (!await belongsHere(ctx, email, atAdmin)) {
            throw new APIError("UNAUTHORIZED", { code: "INVALID_EMAIL_OR_PASSWORD", message: "Invalid email or password" });
          }
          // Whoever added an admin vouched for the address. Accounts from before that was recorded need it set.
          const { internalAdapter } = hookCtx.context;
          if (atAdmin && (await internalAdapter.findUserByEmail(email))?.user.emailVerified === false) {
            await internalAdapter.updateUserByEmail(email, { emailVerified: true });
          }
        }
      }),
      // The made-up account returned for a taken address differs from a real one in its details.
      after: createAuthMiddleware(async (hookCtx) => {
        if (hookCtx.path === "/sign-up/email" && !isAPIError(hookCtx.context.returned)) return hookCtx.json({ status: true });
      }),
    },
    plugins: [
      convex({
        authConfig,
        options: { basePath: AUTH_BASE_PATH },
        jwt: { expirationSeconds: 15 * 60 },
      }),
    ],
  }) satisfies BetterAuthOptions;

export const createAuth = (ctx: GenericCtx<DataModel>) =>
  betterAuth(createAuthOptions(ctx));

const currentUserValidator = v.union(
  v.object({ id: v.string(), email: v.string(), name: v.string(), isAdmin: v.boolean(), permissions: v.array(vPermission) }),
  v.null(),
);

export const getCurrentUser = query({
  args: {},
  returns: currentUserValidator,
  handler: async (ctx) => {
    if (!portiaEnabled()) return null;
    const user = await authComponent.safeGetAuthUser(ctx);
    if (!user || !isAllowedEmail(user.email)) return null;
    const admin = await ctx.db.query("admins").withIndex("by_user", q => q.eq("userId", user._id)).unique();
    if (admin && !admin.role) return null;
    return { id: user._id, email: user.email, name: user.name, isAdmin: admin !== null, permissions: await permissionsOf(ctx, admin?.role ?? null) };
  },
});

/** Whether an address will do on a sign-in screen, checked as it is typed: null, or the problem to show. */
export const checkEmail = mutation({
  args: { secret: v.string(), email: v.string(), use: v.union(v.literal("admin"), v.literal("existing"), v.literal("new")), ip: v.string() },
  returns: v.union(v.string(), v.null()),
  handler: async (ctx, { secret, use, ip, ...args }) => {
    requireServer(secret);
    await consumeBudget(ctx, `ip:${ip}`, "check");
    const email = args.email.trim().toLowerCase();
    if (!isAllowedEmail(email)) return "This email isn’t allowed here.";
    if (use === "admin") {
      // Adding an admin creates the account and this entry together, so the entry answers for both.
      const admin = await ctx.db.query("admins").withIndex("by_email", q => q.eq("email", email)).unique();
      if (!admin) return "No admin account uses this email.";
      return admin.role ? null : "This email’s admin access was removed.";
    }
    // Admin accounts count here too. Told apart, they would give away who the admins are.
    const user: unknown = await ctx.runQuery(components.betterAuth.adapter.findOne, { model: "user", where: [{ field: "email", value: email }] });
    if (use === "new") return user ? "This email already has an account. Sign in instead." : null;
    return user ? null : "No account uses this email.";
  },
});
