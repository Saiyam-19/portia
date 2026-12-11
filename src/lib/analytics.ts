import posthog from "posthog-js";
import type { ChatModel } from "@/lib/chat-model";

/** The landing page is the `(site)` route group, which owns only `/`; everything else is the app. */
export const surfaceOf = (pathname: string) => (pathname === "/" ? "landing" : "app");

/** The analytics contract: every named event and its properties. Never put user-typed text or PII here. */
type Events = {
  landing_cta_clicked: { destination: string };
  landing_prompt_submitted: { added_file_count: number }; // the composer opens with sample files; only the visitor's count
  user_signed_up: undefined;
  user_signed_in: undefined;
  conversation_started: { model: ChatModel; from_landing_draft: boolean; attachment_count: number };
};

// Calls are no-ops when PostHog never initialised (no token configured).
export function track<E extends keyof Events>(event: E, ...[properties]: Events[E] extends undefined ? [] : [Events[E]]) {
  if (posthog.__loaded) posthog.capture(event, properties);
}

export function identifyUser(user: { id: string; email: string; name: string }) {
  if (posthog.__loaded && posthog.get_distinct_id() !== user.id) posthog.identify(user.id, { email: user.email, name: user.name });
}

export function resetUser() {
  if (posthog.__loaded) posthog.reset();
}
