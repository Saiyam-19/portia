# Landing page content

Admins change the landing page's copy and images under Settings > Site Assets. Edits are saved as a draft and go live when someone with `site:publish` publishes them.

## What is editable

`src/lib/site/content.ts` is the single definition. Each part of the page has a zod schema and a default, and everything else follows from them: the landing components' props, the editor's form and Convex's checks. To make something editable, add a field with its default there and use it in the component.

- Longer copy keeps its line breaks and turns `*asterisks*` into italics (`Rich.tsx`).
- `src/lib/site/sections.ts` lists the parts, their names and where they sit on the page.
- The animated product demos (harbour, "how it works" fragments, the journey's panel and proforma) are code. An admin can choose which demo a card shows, but not what it says.

## Storage and publishing

`siteContent` in Convex has a row for each part that differs from its default, holding `draft`, `published` or both as JSON. Content equal to the default isn't stored, so later changes to the defaults still reach the page. A stored part that no longer fits its schema falls back to the default.

`/` is static. Publishing runs `publishSite` (`src/app/(app)/dashboard/actions.ts`), which expires the cached content so the next visit rebuilds the page. The page also refreshes itself every five minutes. If Convex can't be reached, a build uses the defaults and a running site keeps its last good page.

## Images

1. The browser uploads the original (JPEG, PNG or WebP, up to 20 MB) straight to Convex storage.
2. `POST /api/site-media` runs `src/lib/site/optimise.bun.ts`, which uses Bun's image API to make WebP copies 160, 560, 960 and 1920 px wide, never larger than the original.
3. The copies go to storage and into `siteMedia`, and the original is deleted. Drafts accept only these images and the built-in ones under `public/media`.

The server runs on Node, so step 2 starts Bun as a separate process. On Vercel the binary comes from the optional dependency `@oven/bun-linux-x64`, which `next.config.ts` adds to that one route. Keep its version the same as `packageManager`. Elsewhere it falls back to `bun` on the PATH.

An image can't be deleted while the page or its draft uses it.

## Preview

The editor frames `/site-preview`, the real landing page showing the draft. It is only served to admins who can edit or publish. The editor sends it each change with `postMessage` (`src/lib/site/preview.ts`), before anything is saved. Links out of the page and form submissions do nothing there.
