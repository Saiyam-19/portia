/// <reference types="vite/client" />
import betterAuthTest from "@convex-dev/better-auth/test";
import { convexTest } from "convex-test";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { api, components, internal } from "../../convex/_generated/api";
import schema from "../../convex/schema";
import type { Permission } from "../../src/lib/permissions";
import { DEFAULT_CONTENT } from "../../src/lib/site/content";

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

function setup() {
  const t = convexTest(schema, modules);
  betterAuthTest.register(t);
  return t;
}

async function signIn(t: ReturnType<typeof setup>, email: string) {
  const now = Date.now();
  const user = await t.mutation(components.betterAuth.adapter.create, { input: { model: "user", data: { name: "Test", email, emailVerified: false, createdAt: now, updatedAt: now } } });
  const session = await t.mutation(components.betterAuth.adapter.create, { input: { model: "session", data: { userId: user._id, token: crypto.randomUUID(), expiresAt: now + 3_600_000, createdAt: now, updatedAt: now } } });
  return { userId: user._id as string, client: t.withIdentity({ subject: user._id, sessionId: session._id }) };
}

it("opens the admin sign-in for any current code, stops when it is revoked, and limits guesses", async () => {
  const t = setup();
  const signedIn = (email: string) => signIn(t, email);
  const unlock = (code: string, ip = "1.1.1.1") => t.mutation(api.admin.unlock, { secret, code, ip });
  const master = await signedIn("master@example.com");
  const other = await signedIn("other@example.com");
  await t.mutation(internal.admin.saveMaster, { userId: master.userId, email: "master@example.com" });
  await t.mutation(api.admin.seed, { secret, accessCode: "default-code" });

  const pass = (await unlock("default-code"))!;
  expect(await t.query(api.admin.passValid, { secret, pass })).toBe(true);
  await expect(other.client.mutation(api.access.createCode, { label: "Mine", code: "hijacked" })).rejects.toThrow(/role/);
  const [first] = (await master.client.query(api.access.overview, {})).codes;
  await expect(master.client.mutation(api.access.revokeCode, { codeId: first.id })).rejects.toThrow(/only access code/);
  await master.client.mutation(api.access.createCode, { label: "Second", code: "second-code" });
  expect(await t.query(api.admin.passValid, { secret, pass })).toBe(true);
  await master.client.mutation(api.access.revokeCode, { codeId: first.id });
  expect(await t.query(api.admin.passValid, { secret, pass })).toBe(false);
  // Seeding again must not bring the default back.
  expect(await t.mutation(api.admin.seed, { secret, accessCode: "default-code" })).toBe(false);
  expect(await unlock("default-code")).toBeNull();

  for (let guess = 0; guess < 5; guess++) await unlock("wrong", "2.2.2.2");
  await expect(unlock("second-code", "2.2.2.2")).rejects.toThrow(/limit reached/);
  expect(await unlock("second-code", "3.3.3.3")).not.toBeNull();
});

it("makes only the first person to set up the admin site its master", async () => {
  const t = setup();
  const create = (email: string) => t.action(api.admin.createMaster, { secret, name: "Ann", email, password: "long enough" });
  await signIn(t, "customer@example.com");
  await expect(t.action(api.admin.createMaster, { secret: "wrong", name: "Ann", email: "a@example.com", password: "long enough" })).rejects.toThrow(/denied/);
  await expect(create("customer@example.com")).rejects.toThrow(/already has a Berthwise account/);
  expect(await t.query(api.admin.needsMaster, { secret })).toBe(true);
  const results = await Promise.allSettled([create("first@example.com"), create("second@example.com")]);
  expect(results.filter(result => result.status === "fulfilled")).toHaveLength(1);
  expect(await t.run(ctx => ctx.db.query("admins").collect())).toMatchObject([{ role: "master" }]);
  expect(await t.query(api.admin.needsMaster, { secret })).toBe(false);
});

it("keeps admins within the permissions they hold, and signs out one whose access is removed", async () => {
  const t = setup();
  const master = await signIn(t, "master@example.com");
  const manager = await signIn(t, "manager@example.com");
  const editor = await signIn(t, "editor@example.com");
  await t.mutation(internal.admin.saveMaster, { userId: master.userId, email: "master@example.com" });
  const saveRole = (client: typeof master.client, name: string, permissions: Permission[]) => client.mutation(api.access.saveRole, { name, permissions });
  await saveRole(master.client, "Manager", ["access:manage", "sources:view"]);
  await saveRole(master.client, "Editor", ["site:edit", "site:publish"]);
  await saveRole(master.client, "Reader", ["sources:view"]);
  const { roles } = await master.client.query(api.access.overview, {});
  const role = (name: string) => roles.find(item => item.name === name)!.id;
  await master.client.mutation(internal.access.insertAdmin, { userId: manager.userId, email: "manager@example.com", roleId: role("Manager") });
  await master.client.mutation(internal.access.insertAdmin, { userId: editor.userId, email: "editor@example.com", roleId: role("Editor") });
  // Adding an admin ends the sessions its sign-up created.
  expect(await manager.client.query(api.auth.getCurrentUser, {})).toBeNull();

  const again = async (userId: string) => {
    const now = Date.now();
    const session = await t.mutation(components.betterAuth.adapter.create, { input: { model: "session", data: { userId, token: crypto.randomUUID(), expiresAt: now + 3_600_000, createdAt: now, updatedAt: now } } });
    return t.withIdentity({ subject: userId, sessionId: session._id });
  };
  const asManager = await again(manager.userId);
  const asEditor = await again(editor.userId);
  const { admins } = await asManager.query(api.access.overview, {});
  const admin = (email: string) => admins.find(item => item.email === email)!.id;

  await expect(asEditor.query(api.access.overview, {})).rejects.toThrow(/role/);
  await expect(saveRole(asManager, "Publisher", ["site:publish"])).rejects.toThrow(/don’t have/);
  await expect(asManager.mutation(api.access.setAdminRole, { adminId: admin("manager@example.com"), roleId: role("Editor") })).rejects.toThrow(/own access/);
  await expect(asManager.mutation(api.access.setAdminRole, { adminId: admin("master@example.com"), roleId: null })).rejects.toThrow(/master admin/);
  await expect(asManager.mutation(api.access.setAdminRole, { adminId: admin("editor@example.com"), roleId: null })).rejects.toThrow(/don’t have/);
  await expect(master.client.mutation(api.access.removeRole, { roleId: role("Editor") })).rejects.toThrow(/still have this role/);

  await master.client.mutation(api.access.setAdminRole, { adminId: admin("editor@example.com"), roleId: null });
  expect(await asEditor.query(api.auth.getCurrentUser, {})).toBeNull();
  expect(await t.query(internal.admin.adminStatus, { email: "editor@example.com" })).toBe("removed");
});

it("keeps landing page edits as a draft until someone allowed to publishes them", async () => {
  const t = setup();
  const master = await signIn(t, "master@example.com");
  await t.mutation(internal.admin.saveMaster, { userId: master.userId, email: "master@example.com" });
  const withRole = async (email: string, permissions: Permission[]) => {
    const { userId, client } = await signIn(t, email);
    const role = await t.run(ctx => ctx.db.insert("adminRoles", { name: email, permissions }));
    await t.run(ctx => ctx.db.insert("admins", { userId, email, role }));
    return client;
  };
  const editor = await withRole("editor@example.com", ["site:edit"]);
  const publisher = await withRole("publisher@example.com", ["site:publish"]);
  const visitor = (await signIn(t, "visitor@example.com")).client;
  const save = (client: typeof editor, faq: object) => client.mutation(api.site.saveDraft, { section: "faq", value: JSON.stringify(faq) });
  const live = () => t.query(api.site.published, {});
  const faq = { ...DEFAULT_CONTENT.faq, title: "Questions" };

  for (const client of [publisher, visitor]) await expect(save(client, faq)).rejects.toThrow(/role/);
  await expect(visitor.query(api.site.editor, {})).rejects.toThrow(/role/);
  await expect(save(editor, { ...faq, items: [] })).rejects.toThrow();
  const photo = { ...DEFAULT_CONTENT.closing.photo, src: "https://elsewhere.example/photo.webp" };
  await expect(editor.mutation(api.site.saveDraft, { section: "closing", value: JSON.stringify({ ...DEFAULT_CONTENT.closing, photo }) })).rejects.toThrow(/deleted/);

  await save(editor, faq);
  expect(await live()).toEqual({});
  await expect(editor.mutation(api.site.publish, {})).rejects.toThrow(/role/);
  await publisher.mutation(api.site.publish, {});
  expect(JSON.parse((await live()).faq!)).toEqual(faq);

  await save(editor, DEFAULT_CONTENT.faq);
  await publisher.mutation(api.site.publish, {});
  expect(await live()).toEqual({});
});
