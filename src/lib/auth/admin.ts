import "server-only";
import { fetchAction, fetchMutation, fetchQuery } from "convex/nextjs";
import { cookies, headers } from "next/headers";
import { api } from "../../../convex/_generated/api";
import { serverConfig } from "../config";

const PASS_COOKIE = "berthwise_admin_pass";
const PASS_SECONDS = 12 * 60 * 60;

/** Whether this request came in on the admin address (ADMIN_SITE_URL). */
export async function onAdminSite(): Promise<boolean> {
  const { adminUrl } = serverConfig();
  return adminUrl !== null && (await headers()).get("host") === new URL(adminUrl).host;
}

/** Whether this browser has entered the current access code. */
export async function hasAdminPass(): Promise<boolean> {
  const pass = (await cookies()).get(PASS_COOKIE)?.value;
  const { convexUrl: url, serverSecret: secret } = serverConfig();
  return pass ? await fetchQuery(api.admin.passValid, { secret, pass }, { url }) : false;
}

const clientIp = async () => (await headers()).get("x-forwarded-for")?.split(",")[0].trim() || "unknown";

/** Checks the access code and, when it is right, lets this browser through to the sign-in screen. */
export async function enterAccessCode(code: string): Promise<boolean> {
  const { convexUrl: url, serverSecret: secret } = serverConfig();
  const pass = await fetchMutation(api.admin.unlock, { secret, code, ip: await clientIp() }, { url });
  if (!pass) return false;
  (await cookies()).set(PASS_COOKIE, pass, {
    httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: PASS_SECONDS,
  });
  return true;
}

/** Whether the admin site still waits for its first account, the master admin's. */
export async function needsMaster(): Promise<boolean> {
  const { convexUrl: url, serverSecret: secret } = serverConfig();
  return await fetchQuery(api.admin.needsMaster, { secret }, { url });
}

export async function createMaster(account: { name: string; email: string; password: string }): Promise<void> {
  const { convexUrl: url, serverSecret: secret } = serverConfig();
  await fetchAction(api.admin.createMaster, { secret, ...account }, { url });
}

/** What is wrong with an address for a sign-in screen, or null when it will do. */
export async function checkAddress(email: string, use: "admin" | "existing" | "new"): Promise<string | null> {
  const { convexUrl: url, serverSecret: secret } = serverConfig();
  return await fetchMutation(api.auth.checkEmail, { secret, email, use, ip: await clientIp() }, { url });
}
