import type { MutationCtx } from "../_generated/server";
import { ACCESS_CODE } from "../../src/lib/access-code";
import { fail } from "./chat";

/** Keyed with the server secret, so a leaked table can't be used to guess a short code. */
export async function hashCode(code: string): Promise<string> {
  const bytes = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", bytes.encode(process.env.PORTIA_SERVER_SECRET), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const digest = await crypto.subtle.sign("HMAC", key, bytes.encode(code));
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
}

export async function insertCode(ctx: MutationCtx, label: string, code: string) {
  const trimmed = code.trim();
  if (trimmed.length < ACCESS_CODE.min || trimmed.length > ACCESS_CODE.max) {
    fail("INVALID_INPUT", `The access code must be ${ACCESS_CODE.min} to ${ACCESS_CODE.max} characters.`);
  }
  const codeHash = await hashCode(trimmed);
  if (await ctx.db.query("accessCodes").withIndex("by_hash", q => q.eq("codeHash", codeHash)).unique()) {
    fail("CONFLICT", "That code is already in use. Choose another.");
  }
  await ctx.db.insert("accessCodes", { label, codeHash, pass: crypto.randomUUID(), createdAt: Date.now() });
}
