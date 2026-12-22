"use client";

import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import type { SiteContent } from "@/lib/site/content";
import { Rich } from "../Rich";
import { drive } from "./drive";
import { Moment } from "./Moments";
import { Panel } from "./Panel";
import { Proforma, type Work } from "./Proforma";
import { LINES } from "./data";
import { useReducedMotion } from "./kit/reduced-motion";
import "./Journey.css";

/*
 * One port call, start to finish: a reconstruction of Inflight's features journey (see drive.ts)
 * in Berthwise's palette. Laptop-wide screens get the pinned version; tablets, phones, short windows and
 * reduced motion get the stacked one (Inflight's own small-screen layout: each row's moment on a tile,
 * then the proforma), switched in CSS so the server render is right for both.
 */

const DESK = "(min-width: 1200px) and (min-height: 600px) and (prefers-reduced-motion: no-preference)";
const TICK = 620;
const SETTLE = 420;
const IDLE: Work = { phase: "idle", ticked: 0 };
const DONE: Work = { phase: "done", ticked: LINES.length };

type Copy = { content: SiteContent["journey"] };

/** In the order the panel and moments play them. Named, because Convex returns an object's keys sorted. */
const inOrder = ({ nomination, estimate, compare, proforma }: SiteContent["journey"]["steps"]) => [nomination, estimate, compare, proforma];

/** Berthwise checks the lines one by one, then calls the proforma ready. */
function useWork() {
  const [work, setWork] = useState<Work>(IDLE);
  const timers = useRef<number[]>([]);
  const stop = useCallback(() => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
  }, []);
  const run = useCallback(
    (on: boolean) => {
      stop();
      if (!on) return setWork(IDLE);
      setWork({ phase: "working", ticked: 0 });
      LINES.forEach((_, i) => timers.current.push(window.setTimeout(() => setWork({ phase: "working", ticked: i + 1 }), TICK * (i + 1))));
      timers.current.push(window.setTimeout(() => setWork({ phase: "done", ticked: LINES.length }), TICK * LINES.length + SETTLE));
    },
    [stop],
  );
  useEffect(() => stop, [stop]);
  return [work, run] as const;
}

const Lead = ({ content, id }: Copy & { id?: string }) => (
  <>
    <h2 id={id} className="jr-title">
      <Rich>{content.title}</Rich>
    </h2>
    <p className="jr-sub">
      <Rich>{content.sub}</Rich>
    </p>
  </>
);
const DarkLead = ({ content }: Copy) => (
  <>
    <h2 className="jr-dark-title">
      <Rich>{content.darkTitle}</Rich>
    </h2>
    <p className="jr-dark-sub">
      <Rich>{content.darkSub}</Rich>
    </p>
  </>
);

function Pinned({ content }: Copy) {
  const runway = useRef<HTMLDivElement>(null);
  const pin = useRef<HTMLDivElement>(null);
  const room = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLDivElement>(null);
  const lofi = useRef<HTMLDivElement>(null);
  const lofiBody = useRef<HTMLDivElement>(null);
  const rows = useRef<HTMLDivElement>(null);
  const zone = useRef<HTMLDivElement>(null);
  const darkHead = useRef<HTMLDivElement>(null);
  const doc = useRef<HTMLDivElement>(null);
  const slots = useRef<HTMLDivElement>(null);
  const fly = useRef<HTMLDivElement>(null);
  const [step, setStep] = useState(-1);
  const [reached, setReached] = useState(-1);
  const [work, runWork] = useWork();
  const flyers = useRef<HTMLElement[]>([]);

  useEffect(() => {
    const mq = matchMedia(DESK);
    let stop: (() => void) | null = null;
    const start = () => {
      stop?.();
      stop = null;
      if (!mq.matches) return;
      const refs = { runway, pin, room, stage, frame, lofi, lofiBody, rows, zone, darkHead, doc, slots, fly };
      const els = Object.fromEntries(Object.entries(refs).map(([k, r]) => [k, r.current])) as unknown as Parameters<typeof drive>[0];
      if (Object.values(els).some((e) => !e)) return;
      stop = drive(els, {
        step: (i) => {
          setStep(i);
          setReached((r) => Math.max(r, i));
        },
        work: runWork,
        flyers: (f) => (flyers.current = f),
      });
    };
    start();
    mq.addEventListener("change", start);
    return () => {
      mq.removeEventListener("change", start);
      stop?.();
    };
    // refs are stable objects; the engine is started once per media match.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [runWork]);

  // The flying cards are clones, outside React: tick them as the check reaches them.
  useEffect(() => {
    flyers.current.forEach((el, i) => el.querySelector(".jp-check")?.toggleAttribute("data-done", i < work.ticked));
  }, [work.ticked]);

  return (
    <div className="jr-desk">
      <div ref={runway} className="jr-runway">
        <div ref={pin} className="jr-pin">
          <div ref={room} className="jr-room" aria-hidden="true" />
          <div ref={stage} className="jr-stage" aria-hidden="true">
            <Panel step={step} reached={reached} />
          </div>
          <div ref={frame} className="jr-frame" data-orbit-target>
            <div className="jr-frame-bg" data-backdrop />
            <div className="jr-frame-bar" data-backdrop>
              <i />
              <i />
              <i />
            </div>
            <div className="jr-frame-body">
              <Lead id="jr-title" content={content} />
            </div>
            <svg className="jr-arrow" data-arrow aria-hidden="true">
              <mask id="jr-arrow-mask" maskUnits="userSpaceOnUse">
                <path data-reveal stroke="#fff" strokeWidth={8} fill="none" pathLength={1} strokeDasharray="1" strokeDashoffset="1" />
              </mask>
              <path data-line strokeDasharray="5 6" mask="url(#jr-arrow-mask)" />
              <path data-head style={{ opacity: 0 }} />
            </svg>
          </div>
          <div ref={lofi} className="jr-lofi" aria-hidden="true">
            <div ref={lofiBody} className="jr-lofi-body" />
          </div>
          <div className="jr-dark">
            <div ref={darkHead} className="jr-dark-head">
              <DarkLead content={content} />
            </div>
            <div ref={doc} className="jr-doc">
              <Proforma work={work} slotsRef={slots} />
            </div>
          </div>
          <div ref={fly} className="jr-fly" aria-hidden="true" />
        </div>
        <div ref={rows} className="jr-rows">
          <div className="jr-rows-lead" />
          {inOrder(content.steps).map((s, i) => (
            <div key={i} className="jr-row" data-row data-on={step === i || undefined}>
              <div className="jr-row-text">
                <h3 className="jr-row-title">{s.title}</h3>
                <p className="jr-row-body"><Rich>{s.body}</Rich></p>
                <div className="jr-moment">
                  <Moment index={i} on={reached >= i} />
                </div>
              </div>
            </div>
          ))}
        </div>
        <div ref={zone} className="jr-zone" />
        <div className="jr-tail" />
      </div>
    </div>
  );
}

function Stacked({ content }: Copy) {
  const steps = inOrder(content.steps);
  const root = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();
  const [observed, setSeen] = useState<boolean[]>(() => steps.map(() => false));
  const [running, runWork] = useWork();
  // Reduced motion shows every step and the finished proforma at once.
  const seen = reduced ? steps.map(() => true) : observed;
  const work = reduced ? DONE : running;

  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const items = [...el.querySelectorAll<HTMLElement>("[data-feature]")];
    const doc = el.querySelector<HTMLElement>("[data-doc]");
    if (reduced) return;
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (!e.isIntersecting) continue;
          io.unobserve(e.target);
          if (e.target === doc) runWork(true);
          else {
            const i = items.indexOf(e.target as HTMLElement);
            setSeen((s) => s.map((v, j) => v || j === i));
          }
        }
      },
      { threshold: 0.45 },
    );
    items.forEach((i) => io.observe(i));
    if (doc) io.observe(doc);
    return () => io.disconnect();
  }, [runWork, reduced]);

  return (
    <div ref={root} className="jr-stack">
      <header className="jr-stack-head">
        <Lead content={content} />
      </header>
      <ol className="jr-stack-list">
        {steps.map((s, i) => (
          <li key={i} className="jr-stack-item" data-feature data-on={seen[i] || undefined} style={{ "--i": i } as CSSProperties}>
            <div className="jr-tile">
              <Moment index={i} on={seen[i]} />
            </div>
            <div>
              <h3 className="jr-row-title">{s.title}</h3>
              <p className="jr-row-body"><Rich>{s.body}</Rich></p>
            </div>
          </li>
        ))}
      </ol>
      <div className="jr-stack-dark">
        <header className="jr-stack-dark-head">
          <DarkLead content={content} />
        </header>
        <div className="jr-stack-doc" data-doc>
          <Proforma work={work} lines />
        </div>
      </div>
    </div>
  );
}

export function Journey({ content }: Copy) {
  return (
    <div className="jr" id="journey" role="region" aria-label="One port call, start to finish">
      <Pinned content={content} />
      <Stacked content={content} />
    </div>
  );
}
