import type { ActionCtx } from "../_generated/server";
import { createAuth } from "../auth";

/**
 * Creates an account someone vouches for (an admin's), so it needs no confirmation email. Null when
 * the address is taken: the public sign-up can't be used here, as it hides that from its caller.
 */
export async function createVerifiedAccount(ctx: ActionCtx, { name, email, password }: { name: string; email: string; password: string }) {
  const { internalAdapter, password: { hash } } = await createAuth(ctx).$context;
  if (await internalAdapter.findUserByEmail(email)) return null;
  const passwordHash = await hash(password);
  const user = await internalAdapter.createUser({ name, email, emailVerified: true }, { method: "email-password" });
  await internalAdapter.linkAccount({ userId: user.id, providerId: "credential", accountId: user.id, password: passwordHash });
  return user;
}
