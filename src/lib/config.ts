import "server-only";
import { isDeploymentUrl } from "../../convex/lib/gate";

function isAppOrigin(url: string): boolean {
  const { origin, protocol, hostname } = new URL(url);
  const local = hostname === "127.0.0.1" || hostname === "localhost" || hostname.endsWith(".localhost");
  return origin === url && (protocol === "https:" || (protocol === "http:" && local));
}

/** Validated runtime configuration shared by auth, chat and agent routes. */
export function serverConfig() {
  const deployment = process.env.PORTIA_CONVEX_DEPLOYMENT;
  const convexUrl = process.env.NEXT_PUBLIC_CONVEX_URL;
  const convexSiteUrl = process.env.NEXT_PUBLIC_CONVEX_SITE_URL;
  const serverSecret = process.env.PORTIA_SERVER_SECRET;
  const siteUrl = process.env.SITE_URL;
  if (process.env.PORTIA_ENABLED !== "true" || !convexUrl || !convexSiteUrl ||
      !isDeploymentUrl(deployment, convexUrl, "cloud") || !isDeploymentUrl(deployment, convexSiteUrl, "site") ||
      !serverSecret || serverSecret.length < 32 || !siteUrl) {
    throw new Error("Portia runtime configuration is invalid.");
  }
  if (!isAppOrigin(siteUrl)) throw new Error("SITE_URL must be an explicit HTTPS origin or local development origin.");
  // Optional: without it the app shares SITE_URL with the landing page.
  const appUrl = process.env.APP_SITE_URL || siteUrl;
  if (!isAppOrigin(appUrl)) throw new Error("APP_SITE_URL must be an HTTPS or local development origin.");
  // Optional: without it there is no admin site.
  const adminUrl = process.env.ADMIN_SITE_URL || null;
  if (adminUrl && (!isAppOrigin(adminUrl) || adminUrl === siteUrl || adminUrl === appUrl)) {
    throw new Error("ADMIN_SITE_URL must be an HTTPS or local development origin other than SITE_URL and APP_SITE_URL.");
  }
  return { convexUrl, convexSiteUrl, serverSecret, siteUrl, adminUrl };
}

export function portiaEnabled(): boolean {
  try { serverConfig(); return true; } catch { return false; }
}
