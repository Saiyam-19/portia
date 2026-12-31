import { ConvexError } from "convex/values";
import type { Doc, Id } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";
import { authComponent } from "../auth";
import { hasServerSecret, isAllowedEmail, portiaEnabled } from "./gate";
import { contentHash } from "./memory";

export function fail(code: string, message: string): never {
  throw new ConvexError({ code, message });
}

const MAX_NAME = 60;

export function label(value: string, what: string) {
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > MAX_NAME) fail("INVALID_INPUT", `${what} must be 1 to ${MAX_NAME} characters.`);
  return trimmed;
}

/** For functions the Next server calls without a user session: each call carries the server secret instead. */
export function requireServer(secret: string) {
  if (!portiaEnabled() || !hasServerSecret(secret)) fail("FORBIDDEN", "Server access denied.");
}

export async function currentOwner(ctx: QueryCtx | MutationCtx): Promise<string | null> {
  if (!portiaEnabled()) return null;
  const user = await authComponent.safeGetAuthUser(ctx);
  if (!user || !isAllowedEmail(user.email)) return null;
  return user._id;
}

export async function requireOwner(ctx: QueryCtx | MutationCtx): Promise<string> {
  const ownerId = await currentOwner(ctx);
  if (!ownerId) fail("UNAUTHENTICATED", "Sign in required.");
  return ownerId;
}

export async function ownedConversation(ctx: QueryCtx | MutationCtx, conversationId: Id<"conversations">, ownerId: string) {
  const conversation = await ctx.db.get(conversationId);
  if (!conversation || conversation.ownerId !== ownerId) fail("NOT_FOUND", "Conversation not found.");
  return conversation;
}

function budgetLimit(name: string, fallback: number, ceiling: number) {
  const value = Number(process.env[name]);
  return Number.isInteger(value) && value > 0 ? Math.min(value, ceiling) : fallback;
}

/** Atomic bounded rolling window. At most 120 timestamps/user/kind; deletion cannot reset usage. */
const BUDGETS = {
  run: { minute: ["PORTIA_RUNS_PER_MINUTE", 8, 20], hour: ["PORTIA_RUNS_PER_HOUR", 60, 120] },
  create: { minute: ["PORTIA_CREATES_PER_MINUTE", 6, 20], hour: ["PORTIA_CREATES_PER_HOUR", 30, 120] },
  /** Upload batches (up to four files each); separate so uploading never blocks starting a chat. */
  upload: { minute: ["PORTIA_UPLOADS_PER_MINUTE", 10, 30], hour: ["PORTIA_UPLOADS_PER_HOUR", 60, 120] },
  /** Admin access code attempts, counted per IP address. */
  access: { minute: ["PORTIA_ACCESS_PER_MINUTE", 5, 20], hour: ["PORTIA_ACCESS_PER_HOUR", 30, 120] },
  /** Addresses checked while typing on the sign-in screens, counted per IP address. */
  check: { minute: ["PORTIA_CHECKS_PER_MINUTE", 20, 60], hour: ["PORTIA_CHECKS_PER_HOUR", 120, 120] },
  /** Sign-up links asked for, counted per IP address. */
  link: { minute: ["PORTIA_LINKS_PER_MINUTE", 5, 20], hour: ["PORTIA_LINKS_PER_HOUR", 30, 120] },
  /** Account emails, counted per recipient, so nobody can flood someone else's inbox. */
  email: { minute: ["PORTIA_EMAILS_PER_MINUTE", 3, 20], hour: ["PORTIA_EMAILS_PER_HOUR", 10, 120] },
} as const;

export async function consumeBudget(ctx: MutationCtx, ownerId: string, kind: keyof typeof BUDGETS) {
  const limit = ([name, fallback, ceiling]: readonly [string, number, number]) => budgetLimit(name, fallback, ceiling);
  const minute = limit(BUDGETS[kind].minute);
  const hour = limit(BUDGETS[kind].hour);
  const now = Date.now();
  const row = await ctx.db.query("requestBudgets").withIndex("by_owner_and_kind", q => q.eq("ownerId", ownerId).eq("kind", kind)).unique();
  const timestamps = (row?.timestamps ?? []).filter(time => time > now - 3_600_000);
  if (timestamps.length >= hour || timestamps.filter(time => time > now - 60_000).length >= minute) {
    fail("THROTTLED", "Request limit reached. Please wait before trying again.");
  }
  timestamps.push(now);
  if (row) await ctx.db.patch(row._id, { timestamps });
  else await ctx.db.insert("requestBudgets", { ownerId, kind, timestamps });
}

export async function memoryHead(ctx: QueryCtx | MutationCtx, ownerId: string) {
  return await ctx.db.query("memoryHeads").withIndex("by_owner", q => q.eq("ownerId", ownerId)).unique();
}

export async function memoryFiles(ctx: QueryCtx | MutationCtx, ownerId: string) {
  return await ctx.db.query("memories").withIndex("by_owner_and_path", q => q.eq("ownerId", ownerId)).take(64);
}

export async function conversationNotes(ctx: QueryCtx | MutationCtx, conversationId: Id<"conversations">) {
  return await ctx.db.query("notes").withIndex("by_conversation", q => q.eq("conversationId", conversationId)).unique();
}

/**
 * Chooses what the next prompt says about saved memory. Memory never lives in the
 * system prompt: the first turn (or the first after compaction) carries a full
 * snapshot, later turns carry only changes made elsewhere. The model-facing
 * history therefore stays append-only and its cached prefix stays valid.
 */
export async function claimMemoryContext(ctx: MutationCtx, conversation: Doc<"conversations">) {
  const head = await memoryHead(ctx, conversation.ownerId);
  const files = (await memoryFiles(ctx, conversation.ownerId)).sort((a, b) => a.path.localeCompare(b.path));
  const digest = files.map(file => ({ path: file.path, hash: file.hash }));
  const full = conversation.nextOrder === 0 || conversation.memoryRefresh;
  const seen = new Map(conversation.memorySeen.map(entry => [entry.path, entry.hash]));
  const changed = full ? files : files.filter(file => seen.get(file.path) !== file.hash);
  const current = new Set(files.map(file => file.path));
  const removed = full ? [] : [...seen.keys()].filter(path => !current.has(path)).sort();
  const notes = conversation.memoryRefresh && conversation.nextOrder > 0
    ? (await conversationNotes(ctx, conversation._id))?.content || null
    : null;
  await ctx.db.patch(conversation._id, { memorySeen: digest, memoryRefresh: false });
  return {
    kind: full ? "full" as const : changed.length || removed.length ? "delta" as const : "none" as const,
    version: head?.version ?? 0,
    files: changed.map(file => ({ path: file.path, content: file.content })),
    removed,
    notes,
  };
}

/** Marks the latest digest for paths this conversation wrote itself, so they are not echoed back to it. */
export function seenAfterWrite(seen: Doc<"conversations">["memorySeen"], upserts: Array<{ path: string; content: string }>, deletes: string[]) {
  const map = new Map(seen.map(entry => [entry.path, entry.hash]));
  for (const file of upserts) map.set(file.path, contentHash(file.content));
  for (const path of deletes) map.delete(path);
  return [...map].map(([path, hash]) => ({ path, hash })).sort((a, b) => a.path.localeCompare(b.path));
}
