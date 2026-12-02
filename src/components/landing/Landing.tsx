"use client";

import { useRef } from "react";
import { Agents } from "./agents/Agents";
import { Depth } from "./depth/Depth";
import { Cta } from "./Cta";
import { Faq } from "./Faq";
import { Footer, FooterWordmark } from "./Footer";
import { Hero, type HeroVariant } from "./Hero";
import { Journey } from "./journey/Journey";
import { Loader } from "./Loader";
import { Nav } from "./Nav";
import { Scrollbar } from "./Scrollbar";
import { SmoothScroll } from "./SmoothScroll";

export function Landing({ hero = "harbor" }: { hero?: HeroVariant }) {
  const sheet = useRef<HTMLDivElement>(null);
  return (
    <>
      <SmoothScroll />
      <Loader />
      <Scrollbar />
      <Nav dock={hero === "harbor"} />
      <FooterWordmark />
      <div className="shell">
        <Hero sheet={sheet} variant={hero} />
        <div ref={sheet} className="sheet">
          <Depth />
          <Agents>
            <Journey />
          </Agents>
          <Faq />
          <Cta />
          <Footer />
        </div>
      </div>
    </>
  );
}
