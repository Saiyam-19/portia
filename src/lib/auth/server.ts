import "server-only";
import { convexBetterAuthNextJs } from "@convex-dev/better-auth/nextjs";
import { api } from "../../../convex/_generated/api";
import { ADMIN_HEADER } from "../../../convex/lib/gate";
import { portiaEnabled, serverConfig } from "../config";
import { hasAdminPass, onAdminSite } from "./admin";

type Helpers = ReturnType<typeof convexBetterAuthNextJs>;
let cachedHelpers: Helpers | null = null;

/** Better Auth helpers bound to the signed-in user's cookies, for routes and server components. */
export function authHelpers(): Helpers {
  if (cachedHelpers) return cachedHelpers;
  const config = serverConfig();
  cachedHelpers = convexBetterAuthNextJs({
    convexUrl: config.convexUrl,
    convexSiteUrl: config.convexSiteUrl,
    basePath: "/api/auth",
    cookiePrefix: "portia-migration",
  });
  return cachedHelpers;
}

const disabled = () => new Response("Not found", { status: 404 });

/** On the admin site, signing in and asking for a reset link need a browser that has entered the access code. */
async function post(request: Request): Promise<Response> {
  const { handler } = authHelpers();
  if (!/\/(sign-(in|up)\/|request-password-reset$)/.test(new URL(request.url).pathname) || !(await onAdminSite())) return handler.POST(request);
  if (!(await hasAdminPass())) {
    return Response.json({ message: "The access code has changed or expired. Reload the page to enter it again." }, { status: 403 });
  }
  const headers = new Headers(request.headers);
  headers.set(ADMIN_HEADER, serverConfig().serverSecret);
  // Built from its parts: Next's request proxy can't be cloned with new Request(request).
  return handler.POST(new Request(request.url, { method: "POST", headers, body: await request.text() }));
}

export const authHandler = {
  GET: (request: Request) => portiaEnabled() ? authHelpers().handler.GET(request) : disabled(),
  POST: (request: Request) => portiaEnabled() ? post(request) : disabled(),
};

export async function getAuthToken(): Promise<string | undefined> {
  if (!portiaEnabled()) return undefined;
  return await authHelpers().getToken();
}

export async function isAuthenticated(): Promise<boolean> {
  if (!portiaEnabled()) return false;
  return await authHelpers().isAuthenticated();
}

export async function getCurrentUser() {
  if (!portiaEnabled()) return null;
  return authHelpers().fetchAuthQuery(api.auth.getCurrentUser, {});
}
