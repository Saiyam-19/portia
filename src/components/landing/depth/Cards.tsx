"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Icon } from "../agents/icons";
import { LogoMark } from "../Logo";
import { useReducedMotion } from "../journey/kit/reduced-motion";

/*
 * The "how it works" cards: each a blurred, grainy sea (public/media/how, built by
 * assets/how/build.mjs) with one crisp fragment of the product on it,
 * and a caption under it (a bold lead, then the rest in grey). They cover what Berthwise knows and
 * how its agent works: ports, berths, vessels, asking, staying current. Pricing is left to the
 * journey section further down. Each fragment plays a short beat once its card is mostly on
 * screen, and resets once it has left, so it plays again when the row comes back.
 *
 * Vessel and port figures are illustrative (MV Ocean Pioneer is the journey section's ship).
 */

/** Beat index: 0 until `on`, then one step at each time (ms) in `at`. Reset after `on` goes. */
function useBeats(on: boolean, at: readonly number[]) {
  const reduced = useReducedMotion();
  const [beat, setBeat] = useState(0);
  useEffect(() => {
    if (!on) {
      const id = setTimeout(() => setBeat(0), 400);
      return () => clearTimeout(id);
    }
    if (reduced) {
      setBeat(at.length);
      return;
    }
    const ids = at.map((t, i) => setTimeout(() => setBeat((b) => Math.max(b, i + 1)), t));
    return () => ids.forEach(clearTimeout);
  }, [on, reduced, at]);
  return beat;
}

// ── 1. Ports ─────────────────────────────────────────────────────────────
const PORTS = [
  ["INBOM", "Mumbai", "Major"],
  ["INNSA", "Nhava Sheva", "Major"],
  ["INMUN", "Mundra", "Private"],
  ["INPRT", "Paradip", "Major"],
  ["INVTZ", "Visakhapatnam", "Major"],
  ["INMAA", "Chennai", "Major"],
  ["INCOK", "Kochi", "Major"],
] as const;
const PORT_BEATS = [250, 400, 550, 700, 850, 1000, 1150] as const;
function Ports({ on }: { on: boolean }) {
  const beat = useBeats(on, PORT_BEATS);
  return (
    <div className="hw-frag hw-ports">
      <div className="hw-thead">
        <span>Port</span>
        <span>Authority</span>
        <span>Rates</span>
      </div>
      {PORTS.map(([code, name, kind], i) => (
        <div key={code} className="hw-trow">
          <span className="hw-port">
            <span className="hw-code">{code}</span>
            {name}
          </span>
          <span className="hw-kind" data-kind={kind}>
            {kind}
          </span>
          <span className="hw-tick" data-on={beat > i || undefined}>
            <Icon name="check" />
          </span>
        </div>
      ))}
    </div>
  );
}

// ── 2. Berths ────────────────────────────────────────────────────────────
const BERTHS = [
  ["Indira Dock", "9.1 m alongside", true],
  ["Ballard Pier Ext.", "8.2 m alongside", false],
  ["Prince's Dock", "6.7 m alongside", false],
] as const;
const BERTH_BEATS = [350, 650, 950] as const;
function Berths({ on }: { on: boolean }) {
  const beat = useBeats(on, BERTH_BEATS);
  return (
    <div className="hw-frag hw-berths">
      <div className="hw-vfield">
        <span className="hw-vname">MV Ocean Pioneer</span>
        <span className="hw-vmeta">8.6 m draught, 228 m</span>
        <span className="hw-vbtn">
          <Icon name="ship" />
        </span>
      </div>
      <div className="hw-blist">
        {BERTHS.map(([name, depth, fits], i) => (
          <div key={name} className="hw-berth">
            <span className="hw-bname">{name}</span>
            <span className="hw-bdepth">{depth}</span>
            <span className="hw-fit" data-fits={fits || undefined} data-on={beat > i || undefined}>
              <Icon name={fits ? "check" : "x"} />
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

// ── 3. Vessels ───────────────────────────────────────────────────────────
const QUERY = "Ocean Pio";
// IMO numbers with valid check digits.
const SUGGEST = [
  ["MV Ocean Pioneer", "9321483", "Bulk carrier, 32,450 GT"],
  ["Ocean Pioneer II", "9584114", "Tanker, 29,870 GT"],
  ["Pacific Pioneer", "9407639", "Container ship, 41,200 GT"],
] as const;
const VESSEL_BEATS = [...Array.from(QUERY, (_, i) => 300 + i * 90), 300 + QUERY.length * 90 + 250, 300 + QUERY.length * 90 + 900];
function Vessels({ on }: { on: boolean }) {
  const beat = useBeats(on, VESSEL_BEATS);
  const typed = Math.min(beat, QUERY.length);
  const listed = beat > QUERY.length;
  const picked = beat > QUERY.length + 1;
  return (
    <div className="hw-frag hw-vessels">
      <div className="hw-search" data-typing={(on && !listed) || undefined}>
        <Icon name="search" />
        <span className="hw-typed">{QUERY.slice(0, typed)}</span>
        {!typed && <span className="hw-ph">Vessel name or IMO</span>}
      </div>
      <div className="hw-suggest" data-on={listed || undefined}>
        {SUGGEST.map(([name, imo, meta], i) => (
          <div key={imo} className="hw-sug" data-picked={(picked && i === 0) || undefined} style={{ ["--i" as string]: i }}>
            <span className="hw-sug-icon">
              <Icon name="ship" />
            </span>
            <span className="hw-sug-text">
              <span className="hw-sug-name">{name}</span>
              <span className="hw-sug-meta">
                <span className="hw-mono">IMO {imo}</span> · {meta}
              </span>
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

// ── 4. Ask ───────────────────────────────────────────────────────────────
const ASK_BEATS = [300, 900, 1300, 1600] as const;
function Ask({ on }: { on: boolean }) {
  const beat = useBeats(on, ASK_BEATS);
  return (
    <div className="hw-frag hw-ask">
      <div className="hw-q" data-on={beat >= 1 || undefined}>
        Where else on the west coast could she discharge?
      </div>
      <div className="hw-a" data-on={beat >= 2 || undefined}>
        <span className="hw-a-who">
          <LogoMark className="hw-a-mark" />
          Berthwise
        </span>
        <p>
          <b>Mundra, Jaigarh and Kandla</b> all take her 8.6 m draught and 228 m length. Shall I estimate each?
        </p>
        <div className="hw-chips" data-on={beat >= 3 || undefined}>
          <span className="hw-chip" data-pressed={beat >= 4 || undefined}>
            Estimate all three
          </span>
          <span className="hw-chip">Only Mundra</span>
          <span className="hw-chip hw-chip-quiet">Custom reply</span>
        </div>
      </div>
    </div>
  );
}

// ── 5. Kept current ──────────────────────────────────────────────────────
const NOTES = [
  ["Paradip Port Authority", "Port dues revised, §2", "Today"],
  ["Jawaharlal Nehru Port Authority", "Berth hire revised, §6", "14 Sep"],
  ["Cochin Port Authority", "New pilotage slab, §4", "2 Sep"],
  ["Deendayal Port Authority", "Vessel charges revised, §3", "21 Aug"],
  ["Kamarajar Port", "Berth hire revised, §5", "9 Aug"],
] as const;
const NOTE_BEATS = [500] as const;
function Current({ on }: { on: boolean }) {
  const beat = useBeats(on, NOTE_BEATS);
  return (
    <div className="hw-frag hw-notes" data-on={beat >= 1 || undefined}>
      {NOTES.map(([who, what, when], i) => (
        <div key={who} className="hw-note" style={{ ["--i" as string]: i }}>
          <span className="hw-note-icon">
            <Icon name="book" />
          </span>
          <span className="hw-note-text">
            <span className="hw-note-who">{who}</span>
            <span className="hw-note-what">{what}</span>
          </span>
          <span className="hw-note-when">{when}</span>
        </div>
      ))}
    </div>
  );
}

const CARDS: { key: string; lead: string; body: string; Frag: (p: { on: boolean }) => ReactNode }[] = [
  { key: "ports", lead: "Every Indian port.", body: "Major and private, each with the scale of rates in force today.", Frag: Ports },
  { key: "berths", lead: "Berths, depths and limits.", body: "Every berth’s depth and length, checked against your vessel.", Frag: Berths },
  { key: "vessels", lead: "Any vessel, by name or IMO.", body: "Pick her from the register; her tonnage, length and type come with her.", Frag: Vessels },
  { key: "ask", lead: "Ask in plain words.", body: "Berthwise answers from the tariffs it holds, and asks before it acts.", Frag: Ask },
  { key: "current", lead: "Kept current.", body: "When a port revises its rates, Berthwise reads the new schedule and tells you what changed.", Frag: Current },
];

// The card's width: 1.25 × clamp(260px, 41svh, 368px) (Depth.css --cw). The photos load eagerly, at
// low priority: inside the clipped slide, lazy loading would wait until a card was on screen, and
// the photo would pop in as it arrived.
const SIZES = "(max-width: 767px) 340px, 460px";

function Card({ lead, body, kind, Frag }: { lead: string; body: string; kind: string; Frag: (p: { on: boolean }) => ReactNode }) {
  const ref = useRef<HTMLElement>(null);
  const [on, setOn] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    // Mostly on screen, horizontally too: the row is moved by transform, which the observer sees.
    const io = new IntersectionObserver(([e]) => setOn(!!e && e.intersectionRatio >= 0.6), { threshold: [0, 0.6, 1] });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return (
    <article ref={ref} className="hw-card">
      <div className="hw-ground" data-kind={kind} aria-hidden="true">
        <picture className="hw-photo">
          <source type="image/avif" srcSet={`/media/how/${kind}-560.avif 560w, /media/how/${kind}-960.avif 960w`} sizes={SIZES} />
          <source type="image/webp" srcSet={`/media/how/${kind}-560.webp 560w, /media/how/${kind}-960.webp 960w`} sizes={SIZES} />
          <img src={`/media/how/${kind}-960.webp`} alt="" width={960} height={768} decoding="async" fetchPriority="low" draggable={false} />
        </picture>
        <Frag on={on} />
      </div>
      <p className="hw-cap">
        <b>{lead}</b> {body}
      </p>
    </article>
  );
}

export function HowCards() {
  return (
    <>
      {CARDS.map((c) => (
        <Card key={c.key} kind={c.key} lead={c.lead} body={c.body} Frag={c.Frag} />
      ))}
    </>
  );
}
