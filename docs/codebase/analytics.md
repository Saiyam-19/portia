# Product analytics (PostHog)

One PostHog project (US Cloud, id in `posthog.json`) covers the landing page and the app. They are one Next.js deployment on two addresses, `berthwise.in` and `app.berthwise.in`. PostHog's cookie covers both, so a visitor keeps one anonymous id from the landing page through sign-in.

## Setup

- `src/instrumentation-client.ts` starts `posthog-js` before the page is interactive. It needs only `NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN`. Without it, development reports an error and production sends nothing. It stays off in the site editor's preview (`/site-preview`), which isn't a visit, and on `/sign-up` and `/reset-password`, whose addresses hold a secret token.
- Every event gets a `surface` property: `landing` for `/` (the `(site)` route group), `app` for everything else (`surfaceOf` in `src/lib/analytics.ts`).
- Traffic goes through our origin at `/ahoy/*`, which `next.config.ts` rewrites to PostHog, so ad blockers don't drop it. `skipTrailingSlashRedirect` stops Next.js from 308-redirecting PostHog's trailing-slash paths. Move to PostHog's managed proxy once Berthwise has its own domain.

## Identity

- `SessionGate` calls `identifyUser` with the Convex user id on sign-in and on every reload, with email and name as person properties. This merges the visitor's anonymous history, landing page included, into their person.
- Both sign-out paths call `resetUser`, so the next visitor in that browser starts anonymous.

## Events

`src/lib/analytics.ts` holds the contract. `track()` only accepts these events and their properties. Never send user-typed text or PII as event properties.

| Event | Where | Properties |
| --- | --- | --- |
| `landing_cta_clicked` | A landing link into the app (`Handoff`) | `destination` |
| `landing_prompt_submitted` | Hero composer sent | `added_file_count` (the composer's sample files excluded) |
| `user_signed_up` | Sign-up link asked for, before the address is confirmed or the account exists; also when it already has an account | none |
| `user_signed_in` | Sign-in form, on success. Not sent when creating an account or a confirmation link signs in | none |
| `conversation_started` | New chat from the dashboard | `from_landing_draft`, `attachment_count` |

Pageviews, page leaves, clicks, web vitals and session replay are captured automatically.
