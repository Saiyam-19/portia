import { Suspense } from "react";
import { AuthShell } from "@/components/auth/auth-shell";
import LoginForm from "@/components/auth/login-form";
import { hasAdminPass, needsMaster, onAdminSite } from "@/lib/auth/admin";
import { portiaEnabled, serverConfig } from "@/lib/config";

export const dynamic = "force-dynamic";

export default async function LoginPage() {
  const enabled = portiaEnabled();
  const admin = enabled && await onAdminSite();
  const gate = !admin ? "open" : !(await hasAdminPass()) ? "code" : await needsMaster() ? "setup" : "open";
  return (
    <AuthShell home={enabled && !admin ? serverConfig().siteUrl : "/"}>
      {enabled ? (
        <Suspense>
          <LoginForm admin={admin} gate={gate} basicSignup={!admin && process.env.PORTIA_AUTH_MODE === "basic"} />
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
