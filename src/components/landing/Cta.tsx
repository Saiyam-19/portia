"use client";

import { useState } from "react";
import type { SiteContent } from "@/lib/site/content";
import { Button } from "./Button";
import { LogoMark } from "./Logo";
import { Photo } from "./Photo";
import { Rich } from "./Rich";

/** Lassie's closing card: full-bleed photo, white mark, headline and a frosted email field. */
export function Cta({ content }: { content: SiteContent["closing"] }) {
  const [sent, setSent] = useState(false);
  return (
    <section className="cta" id="access">
      <div className="cta-card">
        <Photo className="cta-photo" image={content.photo} sizes="100vw" />
        <div className="cta-body">
          <LogoMark className="cta-mark" aria-hidden="true" />
          <h2 className="cta-title">
            <Rich>{content.title}</Rich>
          </h2>
          <form
            className="cta-form"
            onSubmit={(e) => {
              e.preventDefault();
              // No backend yet: acknowledge locally.
              e.currentTarget.reset();
              setSent(true);
            }}
          >
            <input
              type="email"
              name="email"
              required
              autoComplete="email"
              aria-label="Your email"
              placeholder={sent ? content.thanks : content.placeholder}
              disabled={sent}
              data-1p-ignore
            />
            <Button type="submit" variant="light" disabled={sent}>
              {content.button}
            </Button>
          </form>
        </div>
      </div>
    </section>
  );
}
