import { v } from "convex/values";
import { mutation, query, type MutationCtx, type QueryCtx } from "./_generated/server";
import { currentAdmin, requirePermission } from "./lib/admin";
import { fail, requireServer } from "./lib/chat";
import { vSiteImage, vSitePart } from "./validators";
import { DEFAULT_CONTENT, imagesIn, resolveContent, SITE_SECTIONS } from "../src/lib/site/content";
import type { SitePart } from "../src/lib/site/sections";

const MAX_UPLOAD = 20 * 1024 * 1024;

const row = (ctx: QueryCtx | MutationCtx, section: SitePart) =>
  ctx.db.query("siteContent").withIndex("by_section", q => q.eq("section", section)).unique();

const defaults = (section: SitePart) => JSON.stringify(SITE_SECTIONS[section].parse(DEFAULT_CONTENT[section]));

/** What visitors see: only the sections that differ from the defaults in src/lib/site/content.ts. */
export const published = query({
  args: {},
  returns: v.record(v.string(), v.string()),
  handler: async ctx => {
    const rows = await ctx.db.query("siteContent").collect();
    return Object.fromEntries(rows.flatMap(({ section, published }) => published === undefined ? [] : [[section, published]]));
  },
});

export const editor = query({
  args: {},
  handler: async ctx => {
    const admin = await currentAdmin(ctx);
    if (!admin?.permissions.some(permission => permission === "site:edit" || permission === "site:publish")) {
      fail("FORBIDDEN", "Your role doesn’t allow this.");
    }
    const rows = await ctx.db.query("siteContent").collect();
    const live = Object.fromEntries(rows.flatMap(({ section, published }) => published === undefined ? [] : [[section, published]]));
    const drafts = Object.fromEntries(rows.flatMap(({ section, draft }) => draft === undefined ? [] : [[section, draft]]));
    return {
      draft: resolveContent({ ...live, ...drafts }),
      /** Sections whose draft differs from what is live, and those that differ from the defaults. */
      changed: rows.filter(({ draft }) => draft !== undefined).map(({ section }) => section),
      customised: rows.filter(({ section, draft, published }) => (draft ?? published) !== defaults(section)).map(({ section }) => section),
    };
  },
});

export const saveDraft = mutation({
  args: { section: vSitePart, value: v.string() },
  returns: v.null(),
  handler: async (ctx, { section, value }) => {
    await requirePermission(ctx, "site:edit");
    const parsed = SITE_SECTIONS[section].safeParse(JSON.parse(value));
    if (!parsed.success) fail("INVALID_INPUT", parsed.error.issues[0]?.message ?? "That isn’t valid.");
    // Only the images the site ships with and the ones uploaded here.
    for (const { src } of imagesIn(parsed.data)) {
      if (/^\/media\/[\w/-]+\.webp$/.test(src)) continue;
      if (!await ctx.db.query("siteMedia").withIndex("by_src", q => q.eq("image.src", src)).unique()) fail("INVALID_INPUT", "That image has been deleted. Choose another one.");
    }
    const draft = JSON.stringify(parsed.data);
    const current = await row(ctx, section);
    if (draft === (current?.published ?? defaults(section))) {
      if (current) await clearDraft(ctx, section);
    } else if (current) await ctx.db.patch(current._id, { draft });
    else await ctx.db.insert("siteContent", { section, draft });
    return null;
  },
});

async function clearDraft(ctx: MutationCtx, section: SitePart) {
  const current = await row(ctx, section);
  if (!current) return;
  if (current.published === undefined) await ctx.db.delete(current._id);
  else await ctx.db.patch(current._id, { draft: undefined });
}

/** Puts a section's draft back to what is live. */
export const discardDraft = mutation({
  args: { section: vSitePart },
  returns: v.null(),
  handler: async (ctx, { section }) => {
    await requirePermission(ctx, "site:edit");
    await clearDraft(ctx, section);
    return null;
  },
});

/** Makes every draft live. The caller rebuilds the landing page afterwards. */
export const publish = mutation({
  args: {},
  returns: v.null(),
  handler: async ctx => {
    await requirePermission(ctx, "site:publish");
    for (const { _id, section, draft } of await ctx.db.query("siteContent").collect()) {
      if (draft === undefined) continue;
      if (draft === defaults(section)) await ctx.db.delete(_id);
      else await ctx.db.patch(_id, { draft: undefined, published: draft });
    }
    return null;
  },
});

export const media = query({
  args: {},
  handler: async ctx => {
    await requirePermission(ctx, "site:edit");
    const [items, rows] = await Promise.all([ctx.db.query("siteMedia").order("desc").take(500), ctx.db.query("siteContent").collect()]);
    return items.map(({ _id, _creationTime, name, image, size, originalSize }) => ({
      id: _id, addedAt: _creationTime, name, image, size, originalSize,
      usedIn: rows.filter(({ draft, published }) => `${draft}${published}`.includes(image.src)).map(({ section }) => section),
    }));
  },
});

/** Where the browser puts an original, and the server the optimised versions it makes of it. */
export const uploadUrl = mutation({
  args: {},
  returns: v.string(),
  handler: async ctx => {
    await requirePermission(ctx, "site:edit");
    return await ctx.storage.generateUploadUrl();
  },
});

/** A fresh upload's address, for the optimiser. */
export const original = query({
  args: { file: v.id("_storage") },
  returns: v.string(),
  handler: async (ctx, { file }) => {
    await requirePermission(ctx, "site:edit");
    const [stored, url] = await Promise.all([ctx.db.system.get("_storage", file), ctx.storage.getUrl(file)]);
    if (!stored || !url) fail("NOT_FOUND", "The upload didn’t arrive. Try again.");
    if (stored.size > MAX_UPLOAD) fail("INVALID_INPUT", "That image is over 20 MB. Choose a smaller one.");
    return url;
  },
});

/** Files an optimised image in the library. Only our server can: it is what vouches for the optimising. */
export const addMedia = mutation({
  args: {
    secret: v.string(), name: v.string(),
    versions: v.array(v.object({ file: v.id("_storage"), width: v.number(), height: v.number() })),
    originalSize: v.number(),
  },
  returns: vSiteImage,
  handler: async (ctx, { secret, name, versions, originalSize }) => {
    requireServer(secret);
    await requirePermission(ctx, "site:edit");
    const stored = await Promise.all(versions.map(async ({ file, width, height }) => {
      const url = await ctx.storage.getUrl(file);
      if (!url) fail("NOT_FOUND", "The optimised image went missing. Try again.");
      return { url, width, height, size: (await ctx.db.system.get("_storage", file))?.size ?? 0 };
    }));
    const largest = stored.at(-1);
    if (!largest) fail("INVALID_INPUT", "There is no image to add.");
    const image = { src: largest.url, srcSet: stored.map(({ url, width }) => `${url} ${width}w`).join(", "), width: largest.width, height: largest.height };
    await ctx.db.insert("siteMedia", { name: name.slice(0, 120), image, files: versions.map(({ file }) => file), size: largest.size, originalSize });
    return image;
  },
});

/** Clears an upload once it has been optimised, or when it couldn't be. */
export const dropUpload = mutation({
  args: { secret: v.string(), files: v.array(v.id("_storage")) },
  returns: v.null(),
  handler: async (ctx, { secret, files }) => {
    requireServer(secret);
    await requirePermission(ctx, "site:edit");
    const kept = new Set((await ctx.db.query("siteMedia").collect()).flatMap(item => item.files));
    for (const file of files) if (!kept.has(file)) await ctx.storage.delete(file);
    return null;
  },
});

export const removeMedia = mutation({
  args: { mediaId: v.id("siteMedia") },
  returns: v.null(),
  handler: async (ctx, { mediaId }) => {
    await requirePermission(ctx, "site:edit");
    const item = await ctx.db.get(mediaId);
    if (!item) return null;
    const rows = await ctx.db.query("siteContent").collect();
    if (rows.some(({ draft, published }) => `${draft}${published}`.includes(item.image.src))) {
      fail("CONFLICT", "The landing page or its draft still uses this image.");
    }
    for (const file of item.files) await ctx.storage.delete(file);
    await ctx.db.delete(mediaId);
    return null;
  },
});
