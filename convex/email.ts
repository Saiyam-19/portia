import { Resend } from "@convex-dev/resend";
import { ConvexError, v } from "convex/values";
import { components } from "./_generated/api";
import { internalMutation } from "./_generated/server";
import { consumeBudget } from "./lib/chat";

// The key comes from the RESEND_API_KEY deployment variable, required in convex.config.ts.
const resend = new Resend(components.resend, { testMode: false });

/** Automated mail only. Addresses at berthwise.in itself belong to employees. */
const FROM = "Berthwise <no-reply@app.berthwise.in>";

const EMAILS = {
  verify: {
    subject: "Confirm your email for Berthwise",
    title: "Confirm your email",
    body: "Open the link to confirm this address and sign in to Berthwise. It works for 24 hours.",
    button: "Confirm email",
    note: "If you didn’t ask for a Berthwise account, ignore this email and don’t open the link.",
  },
  signup: {
    subject: "Finish creating your Berthwise account",
    title: "Confirm your email",
    body: "Open the link to confirm this address, then choose your name and password. It works for 24 hours.",
    button: "Create my account",
    note: "If you didn’t ask for a Berthwise account, ignore this email. No account is created unless you open the link and finish.",
  },
  invite: {
    subject: "You’re invited to be a Berthwise admin",
    title: "Set up your admin account",
    body: "A Berthwise admin gave this address access. Open the link to choose your name and password. It works for 24 hours. To sign in you’ll also need an access code, so ask them for one.",
    button: "Set up my account",
    note: "If you weren’t expecting this, ignore this email.",
  },
  reset: {
    subject: "Reset your Berthwise password",
    title: "Choose a new password",
    body: "Open the link to choose a new password. It works once, within an hour. You’ll be signed out everywhere else.",
    button: "Choose a new password",
    note: "If you didn’t ask for this, ignore this email. Your password stays the same.",
  },
  exists: {
    subject: "You already have a Berthwise account",
    title: "You already have an account",
    body: "Someone, probably you, tried to sign up with this address, but it already has an account. Sign in instead. If you don’t know the password, choose “Forgot password?” there.",
    button: "Sign in",
    note: "If this wasn’t you, ignore this email. Nothing has changed.",
  },
} as const;

type Kind = keyof typeof EMAILS;

function render(kind: Kind, url: string) {
  const { title, body, button, note } = EMAILS[kind];
  const href = url.replaceAll("&", "&amp;").replaceAll('"', "&quot;");
  return {
    text: `${title}\n\n${body}\n\n${url}\n\n${note}\n`,
    html: `<!doctype html>
<html lang="en"><body style="margin:0;background:#f7f5ec;padding:40px 16px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif;color:#23251f">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:440px;text-align:left">
<tr><td style="padding:0 4px 20px;font-family:Georgia,'Times New Roman',serif;font-size:20px">Berthwise</td></tr>
<tr><td style="background:#ffffff;border:1px solid #e6e3d6;border-radius:14px;padding:28px">
<h1 style="margin:0 0 10px;font-size:19px;line-height:1.3;font-weight:600">${title}</h1>
<p style="margin:0 0 22px;font-size:14px;line-height:1.6">${body}</p>
<a href="${href}" style="display:inline-block;background:#23251f;color:#ffffff;text-decoration:none;font-size:14px;font-weight:500;padding:10px 18px;border-radius:9px">${button}</a>
<p style="margin:22px 0 0;font-size:12px;line-height:1.6;color:#6d6f66">Button not working? Copy this link into your browser:<br><a href="${href}" style="color:#6d6f66;word-break:break-all">${href}</a></p>
</td></tr>
<tr><td style="padding:16px 4px 0;font-size:12px;line-height:1.6;color:#6d6f66">${note}</td></tr>
</table></td></tr></table></body></html>`,
  };
}

/** Queues an account email. Past the address's limit it is dropped, and the caller is never told. */
export const send = internalMutation({
  args: { to: v.string(), kind: v.union(v.literal("verify"), v.literal("signup"), v.literal("invite"), v.literal("reset"), v.literal("exists")), url: v.string() },
  returns: v.null(),
  handler: async (ctx, { to, kind, url }) => {
    try {
      await consumeBudget(ctx, `email:${to.toLowerCase()}`, "email");
    } catch (error) {
      if (!(error instanceof ConvexError) || error.data.code !== "THROTTLED") throw error;
      console.warn(`[email] ${kind} not sent: too many to this address`);
      return null;
    }
    await resend.sendEmail(ctx, { from: FROM, to, subject: EMAILS[kind].subject, ...render(kind, url) });
    return null;
  },
});
