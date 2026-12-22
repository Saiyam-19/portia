import "server-only";

/** Trust the configured app and admin origins, not Next's internal/proxied request URL. */
export function trustedOrigin(request: Request): string | null {
  try {
    const appUrl = process.env.APP_SITE_URL || process.env.SITE_URL;
    if (!appUrl) return null;
    const origin = request.headers.get("origin");
    const expected = [appUrl, process.env.ADMIN_SITE_URL].filter(url => url).map(url => new URL(url!).origin);
    return origin && expected.includes(origin) ? origin : null;
  } catch {
    return null;
  }
}
