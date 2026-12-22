import { createClient, type GenericCtx } from "@convex-dev/better-auth";
import { convex } from "@convex-dev/better-auth/plugins";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { betterAuth } from "better-auth/minimal";
import type { BetterAuthOptions } from "better-auth/minimal";
import { v } from "convex/values";
import { components, internal } from "./_generated/api";
import type { DataModel } from "./_generated/dataModel";
import { query } from "./_generated/server";
import authConfig from "./auth.config";
import { ADMIN_HEADER, PROVISION_HEADER, basicAuthEnabled, hasServerSecret, isAllowedEmail, portiaEnabled } from "./lib/gate";
import { permissionsOf } from "./lib/admin";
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
      requireEmailVerification: false,
      minPasswordLength: 8,
      maxPasswordLength: 128,
    },
    advanced: { cookiePrefix: COOKIE_PREFIX },
    rateLimit: { enabled: true, storage: "database", window: 60, max: 30, customRules: { "/convex/jwks": false, "/convex/token": { window: 60, max: 120 }, "/sign-in/email": { window: 60, max: 8 }, "/sign-up/email": { window: 60, max: 4 } } },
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
          const status: "none" | "active" | "removed" = await ctx.runQuery(internal.admin.adminStatus, { email });
          if (status !== (atAdmin ? "active" : "none")) {
            throw new APIError("UNAUTHORIZED", { code: "INVALID_EMAIL_OR_PASSWORD", message: "Invalid email or password" });
          }
        }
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
