import type { ActionCtx } from "../_generated/server";
import { looksLikeEmail } from "../../src/lib/email";
import { createAuth } from "../auth";
import { fail, label } from "./chat";
import { isAllowedEmail } from "./gate";

/**
 * Creates an account for the admin site and has `save` record it as an admin, or leaves nothing behind.
 * Someone vouches for the address, so it needs no confirmation email. The public sign-up can't be
 * used here, as it hides from its caller that an address is taken.
 */
export async function createAdminAccount(
  ctx: ActionCtx,
  args: { name: string; email: string; password: string },
  save: (account: { userId: string; email: string }) => Promise<unknown>,
) {
  const name = label(args.name, "The name");
  const email = args.email.trim().toLowerCase();
  if (!looksLikeEmail(email)) fail("INVALID_INPUT", "Enter a valid email address.");
  if (!isAllowedEmail(email)) fail("INVALID_INPUT", "This address isn’t on the deployment’s allowed list (PORTIA_ALLOWED_EMAILS).");
  const { internalAdapter, password: { hash } } = await createAuth(ctx).$context;
  if (await internalAdapter.findUserByEmail(email)) fail("CONFLICT", "That address already has a Berthwise account. Use a different one for admin access.");
  const passwordHash = await hash(args.password);
  const user = await internalAdapter.createUser({ name, email, emailVerified: true }, { method: "email-password" });
  try {
    await internalAdapter.linkAccount({ userId: user.id, providerId: "credential", accountId: user.id, password: passwordHash });
    await save({ userId: user.id, email });
  } catch (error) {
    await internalAdapter.deleteUser(user.id);
    throw error;
  }
}
