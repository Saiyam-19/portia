# Berthwise

Berthwise is a maritime port assistant for Indian ports and terminals. You ask it about port charges, berthing rules or pilotage, and it answers from the official tariffs and regulations. It works out charges with exact decimal arithmetic and shows only the user’s own consulted uploads under each response.

The marketing site is served at `/` and the app at `/dashboard`. `/chat` redirects to the app.

## Stack

| Layer | What it uses |
| --- | --- |
| Web app | Next.js 16 (App Router), React 19, Tailwind CSS 4, shadcn/Radix |
| Agent | [libfx](https://fx.sh/docs) durable sessions, a [just-bash](https://www.npmjs.com/package/just-bash) workspace for each conversation |
| Model | Claude Sonnet 5.6 at high effort, on Anthropic's API. There is no model choice, and the UI never names it |
| Backend | Convex: accounts (Better Auth), conversations, a display copy of each turn, memory, artifacts |
| File storage | UploadThing |
| Hosting | Vercel, with Vercel Workflow for durable turns |
| Tooling | bun, Turborepo TUI, TypeScript 7, oxlint, Vitest |

## Getting started

You need Node 24 and bun. `bun.lock` is the only lockfile. Installs only take package versions that are at least 5 days old (`minimumReleaseAge` in [bunfig.toml](bunfig.toml)).

1. Run `bun install`.
2. Copy [.env.example](.env.example) to `.env.local` and fill it in. Convex needs some of the same values in its own environment, as the file lists at the end.
3. Run `bun run dev:local` to use a local Convex deployment, or `bun run dev` to use your cloud dev deployment.

Both commands start Next (`http://localhost:3001`) and Convex together in Turborepo's TUI. The host and port are fixed so the auth's trusted origin can't drift.

The model is mocked by default (`PORTIA_MODEL_MODE=mock`). It's a scripted stream that exercises tools, forms, memory, caching and compaction without any network calls. Set `PORTIA_MODEL_MODE=live` for the real model. Live mode also needs `LLM_ALLOW_PAID=true` and `ANTHROPIC_API_KEY`. The model and its effort are set in `src/lib/agent/models.ts`. Chats and file conversion both use them; only chat titles come from a smaller model (`src/lib/agent/title.ts`).

### Scripts

| Command | What it does |
| --- | --- |
| `bun run dev:local` | Next and a local Convex deployment |
| `bun run dev` | Next and your cloud Convex dev deployment |
| `bun run seed:admin` | Sets the first access code ([admin site](#admin-site)) |
| `bun run typecheck` | TypeScript |
| `bun run lint` | oxlint ([.oxlintrc.json](.oxlintrc.json)) |
| `bun run test` | Vitest |
| `bun run build` | Production build |

## Repository layout

| Path | Contents |
| --- | --- |
| `src/app/(site)` | Marketing site, with its own root layout |
| `src/app/(app)` | The app: login, dashboard, chats, artifacts |
| `src/app/api` | Chat, streaming, cancel, libfx queue, uploads, auth |
| `src/lib/agent` | Agent, models, transport, bash workspace |
| `src/lib/maritime` | Charge calculator, estimate formulas, vessel lookup, port document loader |
| `src/lib/artifacts` | Upload conversion and storage |
| `src/lib/prompts.ts` | Every model prompt and starter question |
| `src/lib/site` | Landing page content: what admins can edit, its defaults, image optimising |
| `src/components/landing` | Landing page, including the animated harbour |
| `src/components/chat`, `dashboard`, `berthwise` | Chat workspace: messages, forms, composer, sidebar |
| `convex/` | Schema, functions, auth, rate limits |
| `data/ports/` | Official port documents, one folder per terminal |
| `scripts/ports/` | Tools for checking port documents against their PDFs |
| `docs/` | Project documentation |
| `tests/` | Vitest suites |

## How it works

### Agent

- **Sessions.** Each conversation is one libfx session (`src/lib/agent`). The session log is the source of truth for model history. Convex `turns` stores the display copy. Tools save vessel particulars and consulted sources as they become available. The rest of the message is saved when the turn ends. Turns stream to the browser as NDJSON. After a reload, `/api/chat/stream` reconnects by replaying the running turn.
- **Durability.** Locally, sessions live in `.fx/sessions`. On Vercel they run on Vercel Workflow, and `/api/libfx` takes the queue deliveries that continue a turn after a function stops ([vercel.json](vercel.json)). libfx allows one configuration per agent name in a process, so the agent is kept on `globalThis` (`src/lib/agent/server.ts`).
- **Tools.** The tools are:
  - `bash`, which runs in a workspace for the conversation with the port documents mounted read-only under `/ports`
  - `calculate_charge_batch`, for decimal arithmetic
  - `search_vessels` and `get_vessel`
  - `show_estimate`, which shows a card with the details a cost turns on and a formula for each charge. The browser reprices it on every edit, without the model
  - `update_estimate`, which changes a card's details when the user asks for that in words
  - `ask_user_input`, a form for what must be known before a card can exist, such as which port. Answers arrive as the next prompt.

  [docs/codebase/estimates.md](docs/codebase/estimates.md) describes the card.
- **Caching.** The system prompt and the tool list are identical on every request. Anything that varies (the date, memory, form answers, attachments) goes in a `<context>` block at the start of each user turn. History is therefore append-only, and every request reuses the cached prefix. The Anthropic adapter (`src/lib/agent/anthropic.ts`) sets the cache breakpoints and records cached-token usage. An error that comes back before any output is returned as an HTTP error, so libfx retries it.
- **Limits.** Each turn allows at most 24 model calls and expires after 15 minutes. A conversation can run one turn at a time, and each user has rolling request limits. Compaction runs at about 400k tokens (`PORTIA_CONTEXT_WINDOW` lowers this). After compaction, the next turn sends memory and notes again in full.

### Port documents

`data/ports/<terminal>/` holds each terminal's official tariffs and regulations: the original PDF, a Markdown transcription made by hand, and the meaningful images from the PDF. The agent uses `<!-- page N -->` markers to check rates. Internal document links stay private. Only user attachments appear in the Sources control. `src/lib/maritime/ports.ts` pins every mounted file by SHA-256. `scripts/ports/verify.ts` checks every number against the PDF's text layer.

Where two documents overlap, the newer one applies. See [docs/codebase/port-documents.md](docs/codebase/port-documents.md) for the conventions, how overlaps are reconciled, and which terminals are still waiting for their original PDFs. The documents are reference schedules, not live tariff feeds.

### Memory

Memory is a set of small Markdown files that the agent edits with bash. It is not pasted into the system prompt.

- `/memories/*.md` is shared across a user's conversations, and it only changes when the user asks. The limits are 32 files, 4 KiB each and 32 KiB in total.
- `/notes/current.md` holds a conversation's working notes and survives compaction.
- `/work` and `/tmp` are scratch space.

After each bash call, changes to `/memories` and `/notes` are committed to Convex with a version check, so concurrent conversations can't overwrite each other. A turn carries a full snapshot, only what changed, or nothing. There's no UI for memory: to change or clear it, the user asks Berthwise.

### Attachments and artifacts

Users upload files from the composer (paperclip, drag and drop, or paste), the right-hand Files sidebar, or `/dashboard/artifacts`. On that page they can preview, download, rename, replace and delete their files, and attach them to other chats. The Files sidebar groups uploads by type and supports search, preview, attachment to a draft, download, rename, replacement and deletion. Every conversation mounts its owner's files as read-only `/files/<artifact-id>.md`, so the agent can read a document that was never attached to that chat. The mount holds the 50 most recently updated files, plus any attached in the conversation. Attaching a file to a message points the agent at it.

- **Accepted types.** PDF, DOCX, XLSX, Markdown, UTF-8 text, CSV, JSON, PNG, JPEG, WebP and GIF.
- **Limits.** 16 MB per file, 4 files per message, 20 attached per conversation, 50 mounted per conversation, 256 KB per text view, and 100 PDF pages (10 for scanned PDFs). Upload batches have their own rolling limit (`PORTIA_UPLOADS_PER_MINUTE` and `_PER_HOUR`, 10 and 60 by default).
- **Conversion.** Text PDFs, Word files (keeping headings, lists and tables) and Excel files are converted locally. Images and scanned pages each go through one bounded model call. If a replacement fails to convert, the previous version stays in use.
- **Storage.** The browser encrypts originals before upload. The server encrypts Markdown views and checks ownership before serving either version. Set `UPLOADTHING_TOKEN` and a separate, stable `ARTIFACT_ENCRYPTION_KEY` on the Next server. Follow [file privacy and migration](docs/codebase/file-privacy.md) before rolling out to an existing installation.
- **Safety.** Chat answers show images as links and never load them, so a prompt injection can't leak data through an image URL. Deleting an artifact removes future access to it, but text that is already in a chat stays there.

### Authentication

Accounts use email and password through Better Auth on Convex. Passwords are 8 to 128 characters, and are typed twice when choosing one.

- **Creating an account.** Nobody can create an account before proving their address. Signing up takes only an email, and sends a link to `/sign-up`, where they choose a name and password. The link works for 24 hours, until the account exists. Its signed token holds the address, so nothing is stored before then (`convex/signup.ts`). The master admin and invited admins go through the same steps. Links are limited per IP address (`PORTIA_LINKS_PER_MINUTE` and `_PER_HOUR`, 5 and 30 by default).
- **Older unconfirmed accounts.** Someone whose account dates from before this and was never confirmed gets a confirmation link when they sign in with the right password. Opening it also signs in.
- **Forgotten passwords.** "Forgot password?" emails a link to `/reset-password`. It works once, within an hour, and ends every session. It also confirms the address.
- **Checking the address.** The sign-in screens check an email as it is typed (`checkEmail` in `convex/auth.ts`). Signing in needs an address with an account, signing up one without, and the admin site one with admin access, whether or not its account is set up yet. Any address will do for the master admin. Anyone can therefore learn whether an address has an account, but not that it belongs to an admin. Checks are limited per IP address (`PORTIA_CHECKS_PER_MINUTE` and `_PER_HOUR`, 20 and 120 by default); past that the form works without them.
- **Taken addresses.** Submitting a sign-up or reset still answers the same whether or not an address has an account, and emails its owner.

There are two modes:

- `PORTIA_AUTH_MODE=basic` lets anyone sign up.
- `PORTIA_AUTH_MODE=private` limits accounts to `PORTIA_ALLOWED_EMAILS`, and turns public sign-up off.

#### Addresses

The landing page, the app and the admin site are one deployment. `SITE_URL` is the landing page (`https://berthwise.in` in production). `APP_SITE_URL` is the app (`https://app.berthwise.in`, and `http://app.localhost:3001` locally): `/` opens the app there, and `/login`, `/sign-up`, `/reset-password` and `/dashboard` on any other address redirect to it. Without `APP_SITE_URL`, both share `SITE_URL`. The landing page passes a typed question to the app in the URL's fragment, because the two can't share browser storage (`src/lib/handoff.ts`).

#### Email

`convex/email.ts` sends account emails through Resend, using the `@convex-dev/resend` component. They come from `no-reply@app.berthwise.in`. Addresses at `berthwise.in` itself are for employees, never for automated mail. Convex needs `RESEND_API_KEY` and won't deploy without it. Each address gets at most 3 emails a minute and 10 an hour (`PORTIA_EMAILS_PER_MINUTE` and `_PER_HOUR`); any beyond that are dropped and logged.

#### Admin site

The admin site is this same app on its own address, `ADMIN_SITE_URL` (`http://admin.localhost:3001` locally, `https://admin.berthwise.in` in production). Leave it unset and there is no admin site.

- **Access codes.** `/login` on the admin address shows an access code screen. The sign-in form, and the sign-in endpoint behind it, only work after a right code. A browser stays past the screen for 12 hours or until its code is revoked. Attempts are limited per IP address (`PORTIA_ACCESS_PER_MINUTE` and `_PER_HOUR`, 5 and 30 by default).
- **Accounts.** Admin accounts can sign in only at the admin address, and all other accounts only at the public one. Convex enforces this, so calling its auth endpoint directly doesn't get around the code. Apart from the very first account, an admin account needs an invitation. Adding an admin in the settings lists the address and emails it a link, and the account exists once they open it and choose a password. If the link has expired, signing in or asking for a reset link sends a new one. A reset link asked for on the admin site leads back there, and needs the access code first.
- **First setup.** `bun run seed:admin` sets the first access code from `ACCESS_CODE`, and changes nothing once there is one. Whoever then enters that code first can create the master admin, from a link emailed to them, so do it right after deploying. Once that account exists the screen never comes back, and the master admin adds everyone else in the settings. In private mode, add the email to `PORTIA_ALLOWED_EMAILS` first.
- **Settings.** Admins open these from the account menu. A section shows only if the admin's role allows it, and Convex checks the permission again on every call (`src/lib/permissions.ts`).
  - *Site Assets* edits the landing page's copy and images as a draft, with a live preview, then publishes it. See [Landing page content](docs/codebase/site-content.md).
  - *Source Files* shows the port documents the agent reads, Markdown and originals, view-only.
  - *Access* manages admins, roles and access codes. The master admin can do everything and can't be changed. Nobody can change their own access or hand out a permission they don't have.
- **Lost codes.** Only keyed hashes are stored, so codes can't be read back. If every code is lost, or `PORTIA_SERVER_SECRET` changes, empty the `accessCodes` table and seed again.

To deploy, point the domains at the same Vercel project and set `SITE_URL`, `APP_SITE_URL` and `ADMIN_SITE_URL` in both Vercel (before the build, for Production only) and Convex. Then run the seed command against production.

The agent's Convex functions require `PORTIA_SERVER_SECRET`, and user functions require a live session from the owner. Browsers never see provider model names.

## Deployment

Vercel runs `convex deploy --cmd 'bun run build'` for production ([vercel.json](vercel.json)). The Next build runs first against the production Convex URLs, and then the Convex functions are typechecked and deployed, so a failed build deploys nothing. This needs a production `CONVEX_DEPLOY_KEY` in Vercel. Preview and development builds only build the frontend.

## Legacy names

The project was first called Portia, and some names still use it: the `PORTIA_*` environment variables, the `portia-migration` session cookie prefix, the npm package name and the Vercel project. They stay as they are because renaming them means changing every deployment's environment at the same time, and the cookie change would sign everyone out.
