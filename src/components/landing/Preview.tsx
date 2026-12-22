"use client";

import { useEffect, useState } from "react";
import { goToHash } from "@/lib/landing/anchors";
import { markBooted } from "@/lib/landing/boot";
import type { SiteContent } from "@/lib/site/content";
import type { FromPreview, ToPreview } from "@/lib/site/preview";
import { SITE_PARTS } from "@/lib/site/sections";
import { Landing } from "./Landing";

/** The landing page inside the site editor: shows the draft as it is typed, and never leaves the page. */
export function Preview({ draft }: { draft: SiteContent }) {
  const [{ content, part }, show] = useState<Partial<ToPreview> & { content: SiteContent }>({ content: draft });
  useEffect(() => {
    document.documentElement.classList.remove("is-loading");
    markBooted();

    const receive = (e: MessageEvent<ToPreview>) => {
      if (e.origin !== window.location.origin || e.source !== window.parent || e.data?.type !== "site-preview") return;
      show(e.data);
    };
    const stay = (e: Event) => {
      const link = e.type === "click" && (e.target as Element).closest("a");
      if (e.type === "click" && (!link || link.getAttribute("href")?.startsWith("#"))) return;
      e.preventDefault();
      e.stopPropagation();
    };
    window.addEventListener("message", receive);
    document.addEventListener("click", stay, true);
    document.addEventListener("submit", stay, true);
    window.parent.postMessage("site-preview-ready" satisfies FromPreview, window.location.origin);
    return () => {
      window.removeEventListener("message", receive);
      document.removeEventListener("click", stay, true);
      document.removeEventListener("submit", stay, true);
    };
  }, []);
  // After the new content is laid out, so it lands where the part now is.
  // A change of screen size moves everything (sections are sized by its height too), so it goes there again.
  useEffect(() => {
    if (!part) return;
    const go = () => void goToHash(SITE_PARTS[part].anchor, { focus: false });
    go();
    let timer = 0;
    const onResize = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(go, 400);
    };
    window.addEventListener("resize", onResize);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("resize", onResize);
    };
  }, [part]);
  return <Landing content={content} preview />;
}
