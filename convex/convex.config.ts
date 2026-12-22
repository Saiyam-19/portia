import { defineApp } from "convex/server";
import { v } from "convex/values";
import betterAuth from "@convex-dev/better-auth/convex.config";
import resend from "@convex-dev/resend/convex.config.js";

// Required, so a deployment that couldn't send the emails sign-up depends on fails to deploy.
const app = defineApp({ env: { RESEND_API_KEY: v.string() } });
app.use(betterAuth);
app.use(resend);

export default app;
