import "server-only";

/** Trust the configured public and admin origins, not Next's internal/proxied request URL. */
export function trustedOrigin(request: Request): string | null {
  try {
    if (!process.env.SITE_URL) return null;
    const origin = request.headers.get("origin");
    const expected = [process.env.SITE_URL, process.env.ADMIN_SITE_URL].filter(url => url).map(url => new URL(url!).origin);
    return origin && expected.includes(origin) ? origin : null;
  } catch {
    return null;
  }
}
