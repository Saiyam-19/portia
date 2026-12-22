/// <reference types="vite/client" />
import betterAuthTest from "@convex-dev/better-auth/test";
import { convexTest } from "convex-test";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { api, components, internal } from "../../convex/_generated/api";
import schema from "../../convex/schema";

const modules = import.meta.glob("../../convex/**/*.ts");
const secret = "s".repeat(40);

beforeEach(() => {
  vi.stubEnv("PORTIA_ENABLED", "true");
  vi.stubEnv("PORTIA_CONVEX_DEPLOYMENT", "brilliant-whale-380");
  vi.stubEnv("CONVEX_SITE_URL", "https://brilliant-whale-380.convex.site");
  vi.stubEnv("PORTIA_AUTH_MODE", "basic");
  vi.stubEnv("PORTIA_SERVER_SECRET", secret);
});
afterEach(() => vi.unstubAllEnvs());

it("lets only the master admin change the access code, which revokes earlier passes and limits guesses", async () => {
  const t = convexTest(schema, modules);
  betterAuthTest.register(t);
  const signedIn = async (email: string) => {
    const now = Date.now();
    const user = await t.mutation(components.betterAuth.adapter.create, { input: { model: "user", data: { name: "Test", email, emailVerified: false, createdAt: now, updatedAt: now } } });
    const session = await t.mutation(components.betterAuth.adapter.create, { input: { model: "session", data: { userId: user._id, token: crypto.randomUUID(), expiresAt: now + 3_600_000, createdAt: now, updatedAt: now } } });
    return { userId: user._id as string, client: t.withIdentity({ subject: user._id, sessionId: session._id }) };
  };
  const unlock = (code: string, ip = "1.1.1.1") => t.mutation(api.admin.unlock, { secret, code, ip });
  const master = await signedIn("master@example.com");
  const other = await signedIn("other@example.com");
  await t.mutation(internal.admin.saveMaster, { userId: master.userId, email: "master@example.com" });
  await t.mutation(internal.admin.saveDefaultCode, { code: "default-code" });

  const pass = (await unlock("default-code"))!;
  expect(await t.query(api.admin.passValid, { secret, pass })).toBe(true);
  await expect(other.client.mutation(api.admin.setAccessCode, { code: "hijacked" })).rejects.toThrow(/master admin/);
  await master.client.mutation(api.admin.setAccessCode, { code: "second-code" });
  expect(await t.query(api.admin.passValid, { secret, pass })).toBe(false);
  // Seeding again must not bring the default back.
  expect(await t.mutation(internal.admin.saveDefaultCode, { code: "default-code" })).toBe(false);
  expect(await unlock("default-code")).toBeNull();

  for (let guess = 0; guess < 5; guess++) await unlock("wrong", "2.2.2.2");
  await expect(unlock("second-code", "2.2.2.2")).rejects.toThrow(/limit reached/);
  expect(await unlock("second-code", "3.3.3.3")).not.toBeNull();
});
