import { RetroDither } from "@/components/canvasui/RetroDither";
import { LogoMark } from "@/components/landing/Logo";

const PHOTO = "/auth-bg.webp";

function Wordmark({ href, className }: { href: string; className: string }) {
  return (
    // A plain link: the landing page has its own root layout and, in production, its own address.
    <a href={href} className={`flex w-fit items-center gap-2 ${className}`}>
      <LogoMark className="h-6 w-auto" aria-hidden />
      <span className="text-[17px] font-semibold tracking-tight">Berthwise</span>
    </a>
  );
}

/** The sign-in screens: a photo half, and the form. `home` is where the wordmark leads. */
export function AuthShell({ home, children }: { home: string; children: React.ReactNode }) {
  return (
    <main className="app-root grid min-h-dvh bg-page lg:grid-cols-2">
      {/* The photo half: dithered to retro pixels under a lens that follows the cursor. */}
      <aside className="relative m-2 hidden overflow-hidden rounded-[14px] bg-black lg:block">
        <RetroDither src={PHOTO} style={{ position: "absolute", inset: 0 }}>
          {/* oxlint-disable-next-line nextjs/no-img-element -- a plain image is also what the effect paints from */}
          <img src={PHOTO} alt="" className="size-full object-cover" />
        </RetroDither>
        <Wordmark href={home} className="absolute top-6 left-6 z-10 text-white drop-shadow-[0_1px_8px_rgb(0_0_0/0.35)]" />
      </aside>

      <section className="flex flex-col px-6 py-8 sm:px-10">
        <Wordmark href={home} className="text-ink lg:hidden" />
        <div className="flex flex-1 items-center justify-center py-10">{children}</div>
      </section>
    </main>
  );
}
