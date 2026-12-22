import { Suspense } from "react";
import AccessCodeForm from "@/components/auth/access-code-form";
import { AuthShell } from "@/components/auth/auth-shell";
import LoginForm from "@/components/auth/login-form";
import { hasAdminPass, onAdminSite } from "@/lib/auth/admin";
import { portiaEnabled, serverConfig } from "@/lib/config";

export const dynamic = "force-dynamic";

export default async function LoginPage() {
  const enabled = portiaEnabled();
  const admin = enabled && await onAdminSite();
  const locked = admin && !(await hasAdminPass());
  return (
    <AuthShell home={enabled && !admin ? serverConfig().siteUrl : "/"}>
      {locked ? <AccessCodeForm /> : enabled ? (
        <Suspense>
          <LoginForm admin={admin} basicSignup={!admin && process.env.PORTIA_AUTH_MODE === "basic"} />
        </Suspense>
      ) : (
        <div className="w-full max-w-sm">
          <h1 className="text-xl font-semibold tracking-tight text-ink">Sign-in is not available yet</h1>
          <p className="mt-1.5 text-[13px] text-ink-3">Account setup is still in progress.</p>
        </div>
      )}
    </AuthShell>
  );
}
