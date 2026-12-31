import "server-only";
import { fetchAction, fetchMutation, fetchQuery } from "convex/nextjs";
import { api } from "../../../convex/_generated/api";
import { serverConfig } from "../config";
import { clientIp } from "./admin";

/** Emails the link an account is created from: an admin's, or a customer's. */
export async function sendSignUpLink(email: string, admin: boolean): Promise<void> {
  const { convexUrl: url, serverSecret: secret } = serverConfig();
  await fetchMutation(api.signup.requestLink, { secret, email, admin, ip: await clientIp() }, { url });
}

/** The address a link was sent to, or null once it no longer works. */
export async function openSignUpLink(token: string): Promise<string | null> {
  const { convexUrl: url, serverSecret: secret } = serverConfig();
  return await fetchQuery(api.signup.openLink, { secret, token }, { url });
}

export async function completeSignUp(account: { token: string; name: string; password: string }): Promise<void> {
  const { convexUrl: url, serverSecret: secret } = serverConfig();
  await fetchAction(api.signup.complete, { secret, ...account }, { url });
}
