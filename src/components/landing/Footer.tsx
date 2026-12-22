"use client";

import { useEffect, useRef } from "react";
import type { SiteContent } from "@/lib/site/content";
import { ButtonLink } from "./Button";
import { LogoMark } from "./Logo";
import { Rich } from "./Rich";

/** Lassie's footer panel: closing line + CTA, link columns, and a mono colophon. */
export function Footer({ content }: { content: SiteContent["footer"] }) {
  return (
    <footer className="footer" id="footer">
      <div className="footer-lead">
        <p className="footer-title">
          <Rich>{content.title}</Rich>
        </p>
        <ButtonLink href="/login?tab=signup">{content.button}</ButtonLink>
      </div>
      <div className="footer-side">
        <div className="footer-links">
          {content.columns.map((col, i) => (
            <dl key={i}>
              <dt>{col.title}</dt>
              {col.links.map(({ label, href }, j) => (
                <dd key={j}>
                  <a href={href}>{label}</a>
                </dd>
              ))}
            </dl>
          ))}
        </div>
        <div className="footer-colophon">
          <LogoMark className="footer-mark" role="img" aria-label="Berthwise" />
          <p>
            <Rich>{content.colophon}</Rich>
          </p>
        </div>
      </div>
    </footer>
  );
}

/** Lassie's oversized wordmark, fixed under the page and revealed below the footer. Sized to span 96% of the viewport. */
export function FooterWordmark() {
  const text = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const el = text.current;
    if (!el) return;
    const fit = () => {
      el.style.fontSize = "100px";
      el.style.fontSize = `${(100 * window.innerWidth * 0.96) / el.offsetWidth}px`;
    };
    fit();
    document.fonts.ready.then(fit);
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, []);
  return (
    <div className="wordmark" aria-hidden="true">
      <span ref={text}>Berthwise</span>
    </div>
  );
}
