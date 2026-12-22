"use client";

import { useRef } from "react";
import type { SiteContent } from "@/lib/site/content";
import { Agents } from "./agents/Agents";
import { Depth } from "./depth/Depth";
import { Cta } from "./Cta";
import { Faq } from "./Faq";
import { Footer, FooterWordmark } from "./Footer";
import { Hero } from "./Hero";
import { Journey } from "./journey/Journey";
import { Handoff } from "./Handoff";
import { Loader } from "./Loader";
import { Nav } from "./Nav";
import { Scrollbar } from "./Scrollbar";
import { SmoothScroll } from "./SmoothScroll";

/** `preview`: inside the site editor, so without the loader or the way into the app. */
export function Landing({ content, preview = false }: { content: SiteContent; preview?: boolean }) {
  const sheet = useRef<HTMLDivElement>(null);
  return (
    <>
      <SmoothScroll />
      {!preview && <Loader />}
      {!preview && <Handoff />}
      <Scrollbar />
      <Nav content={content.nav} />
      <FooterWordmark />
      <div className="shell">
        <Hero content={content.hero} sheet={sheet} />
        <div ref={sheet} className="sheet">
          {/* Keyed by what they say: their effects split and measure the copy once, on mount. */}
          <Depth key={JSON.stringify(content.how)} content={content.how} />
          <Agents content={content.sources}>
            <Journey key={JSON.stringify(content.journey)} content={content.journey} />
          </Agents>
          <Faq content={content.faq} />
          <Cta content={content.closing} />
          <Footer content={content.footer} />
        </div>
      </div>
    </>
  );
}
