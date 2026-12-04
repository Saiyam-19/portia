"use client";

import { useEffect, useId, useRef, useState } from "react";

const ITEMS = [
  {
    q: "What does Berthwise do?",
    a: "Berthwise calculates itemised port cost estimates using the latest documented tariffs. Each estimate reflects your vessel’s size and the services you need. It generates customised Pro Forma Disbursement Account (PDA) sheets for agents, shipowners and charterers. Compare itemised estimates across ports and see how each charge was calculated.",
  },
  {
    q: "Currently which ports are covered?",
    a: "Berthwise supports ports across India, and we continue to add more region by region.",
  },
  {
    q: "What do I need to do to get an estimate?",
    a: "Select a port and enter your vessel’s IMO number, or enter the vessel details manually. Add your port call details, including cargo type and quantity, expected stay and the services you need.",
  },
  {
    q: "Where do rates come from?",
    a: "The standard tariffs are derived from the latest documented tariffs of the port. However, other miscellaneous service charges are averaged from the vendors providing service at the port.",
  },
];

function Chevron() {
  return (
    <svg viewBox="0 0 42 34" fill="none" aria-hidden="true">
      <path
        d="M13.9424 19.759C16.5148 18.269 18.6686 16.1521 20.2028 13.6058L20.3714 13.3255C20.5042 13.1051 20.7433 12.9706 21.0007 12.9706C21.258 12.9706 21.4964 13.1052 21.6293 13.3255L21.7979 13.6058C23.332 16.1521 25.486 18.269 28.0583 19.759L27.3225 21.0294C24.7831 19.5585 22.6221 17.5224 21.0007 15.0855C19.3792 17.5224 17.2184 19.5585 14.6789 21.0294L13.9424 19.759Z"
        fill="currentColor"
      />
    </svg>
  );
}

/** Lassie's FAQ: one answer open at a time, the whole card presses, the panel eases open over 200ms. */
export function Faq() {
  const [open, setOpen] = useState(-1);
  const id = useId();
  const list = useRef<HTMLDivElement>(null);

  // Room for the tallest answer up front, so opening one never shoves the footer.
  useEffect(() => {
    const el = list.current;
    if (!el) return;
    const fit = () => {
      el.style.minHeight = "";
      const shut = el.offsetHeight - (el.querySelector<HTMLElement>("[data-open] .faq-panel")?.offsetHeight ?? 0);
      const tallest = Math.max(...[...el.querySelectorAll(".faq-panel > div")].map((d) => d.scrollHeight));
      el.style.minHeight = `${shut + tallest}px`;
    };
    fit();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, []);
  return (
    <section id="faq" className="faq" aria-labelledby={`${id}-title`}>
      <h2 id={`${id}-title`} className="faq-title">
        FAQ
      </h2>
      <div ref={list} className="faq-list">
        {ITEMS.map(({ q, a }, i) => {
          const on = open === i;
          return (
            // The button carries keyboard and AT semantics; the card's click only widens the hit area.
            <div key={q} className="faq-item" data-open={on || undefined} onClick={() => setOpen(on ? -1 : i)}>
              <div className="faq-body">
                <button type="button" className="faq-q" aria-expanded={on} aria-controls={`${id}-${i}`}>
                  {q}
                </button>
                <div id={`${id}-${i}`} role="region" aria-label={q} className="faq-panel">
                  <div>
                    <p className="faq-a">{a}</p>
                  </div>
                </div>
              </div>
              <span className="faq-chevron">
                <Chevron />
              </span>
            </div>
          );
        })}
      </div>
    </section>
  );
}
