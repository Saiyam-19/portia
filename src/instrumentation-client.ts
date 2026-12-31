import posthog from "posthog-js";
import { surfaceOf } from "@/lib/analytics";
import { PREVIEW_PATH } from "@/lib/site/preview";

// One PostHog project covers the landing page and the app: its cookie spans berthwise.in and its
// subdomains, so a visitor keeps one anonymous id through sign-in, where identify() ties it to their account.
const token = process.env.NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN;

if ([PREVIEW_PATH, "/sign-up", "/reset-password"].includes(window.location.pathname)) {
  // The site editor's preview is not a visit, and a sign-up or reset link's address holds its secret token.
} else if (token) {
  posthog.init(token, {
    api_host: "/ahoy", // our reverse proxy to PostHog US, see next.config.ts
    ui_host: "https://us.posthog.com",
    defaults: "2026-08-30",
    // Every event says which side of Berthwise it came from, so either one can be read on its own.
    before_send: (event) => {
      if (event) event.properties.surface = surfaceOf(window.location.pathname);
      return event;
    },
  });
} else if (process.env.NODE_ENV !== "production") {
  reportError(
    new Error(
      "NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN variable required by PostHog is missing or un-configured, this causes events to be silently missed. This error stops appearing once NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN is configured",
    ),
  );
}
