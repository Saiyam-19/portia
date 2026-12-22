import { Suspense } from "react";
import Link from "next/link";
import AccessCodeForm from "@/components/auth/access-code-form";
import LoginForm from "@/components/auth/login-form";
import { RetroDither } from "@/components/canvasui/RetroDither";
import { LogoMark } from "@/components/landing/Logo";
import { hasAdminPass, onAdminSite } from "@/lib/auth/admin";
import { portiaEnabled } from "@/lib/config";

export const dynamic = "force-dynamic";

const PHOTO = "/auth-bg.webp";

function Wordmark({ className }: { className?: string }) {
  return (
    <Link href="/" className={`flex w-fit items-center gap-2 ${className ?? ""}`}>
      <LogoMark className="h-6 w-auto" aria-hidden />
      <span className="text-[17px] font-semibold tracking-tight">Berthwise</span>
    </Link>
  );
}

export default async function LoginPage() {
  const enabled = portiaEnabled();
  const admin = enabled && await onAdminSite();
  const locked = admin && !(await hasAdminPass());
  return (
    <main className="app-root grid min-h-dvh bg-page lg:grid-cols-2">
      {/* The photo half: dithered to retro pixels under a lens that follows the cursor. */}
      <aside className="relative m-2 hidden overflow-hidden rounded-[14px] bg-black lg:block">
        <RetroDither src={PHOTO} style={{ position: "absolute", inset: 0 }}>
          {/* oxlint-disable-next-line nextjs/no-img-element -- a plain image is also what the effect paints from */}
          <img src={PHOTO} alt="" className="size-full object-cover" />
        </RetroDither>
        <Wordmark className="absolute top-6 left-6 z-10 text-white drop-shadow-[0_1px_8px_rgb(0_0_0/0.35)]" />
      </aside>

      <section className="flex flex-col px-6 py-8 sm:px-10">
        <Wordmark className="text-ink lg:hidden" />
        <div className="flex flex-1 items-center justify-center py-10">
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
        </div>
      </section>
    </main>
  );
}
