/**
 * Whether `url` is the named deployment's API (`cloud`) or HTTP actions (`site`)
 * address. A cloud deployment has exactly one of each. A local one
 * (`local-<team>-<project>`, from `convex dev` on this machine) serves both on
 * loopback ports, so any loopback http origin is accepted for it.
 */
export function isDeploymentUrl(deployment: string | undefined, url: string | undefined, kind: "cloud" | "site"): boolean {
  if (!deployment || !url) return false;
  if (deployment.startsWith("local-")) {
    return /^local-[a-z0-9_-]+$/.test(deployment) && /^http:\/\/(?:127\.0\.0\.1|localhost):\d+$/.test(url);
  }
  return /^[a-z0-9]+(?:-[a-z0-9]+)+$/.test(deployment) && url === `https://${deployment}.convex.${kind}`;
}

/** Shared explicit deployment/auth gate. */
export function portiaEnabled(): boolean {
  return process.env.PORTIA_ENABLED === "true" &&
    isDeploymentUrl(process.env.PORTIA_CONVEX_DEPLOYMENT, process.env.CONVEX_SITE_URL, "site");
}
export function requirePortiaEnabled(): void {
  if (!portiaEnabled()) throw new Error("Portia runtime is disabled or deployment configuration is invalid.");
}
export function basicAuthEnabled(): boolean { return process.env.PORTIA_AUTH_MODE === "basic"; }
function allowedEmails(): Set<string> {
  return new Set((process.env.PORTIA_ALLOWED_EMAILS ?? "").split(",").map(value => value.trim().toLowerCase()).filter(Boolean));
}
export function isAllowedEmail(email: unknown): boolean {
  if (!portiaEnabled()) return false;
  const normalized = typeof email === "string" ? email.trim().toLowerCase() : "";
  return Boolean(normalized && (basicAuthEnabled() ? !normalized.endsWith(".invalid") : allowedEmails().has(normalized)));
}
/** Both carry the server secret. The first permits creating an account directly, without a sign-up link. */
export const PROVISION_HEADER = "x-portia-provision-secret";
/** Set by the Next server on sign-ins at the admin address, once the browser has passed the access code. */
export const ADMIN_HEADER = "x-berthwise-admin-secret";
/** Constant-time comparison for the Next.js server's shared secret. */
export function hasServerSecret(supplied: string | null | undefined): boolean {
  const expected = process.env.PORTIA_SERVER_SECRET ?? "";
  if (expected.length < 32 || typeof supplied !== "string" || supplied.length !== expected.length) return false;
  let mismatch = 0;
  for (let index = 0; index < expected.length; index += 1) mismatch |= expected.charCodeAt(index) ^ supplied.charCodeAt(index);
  return mismatch === 0;
}
