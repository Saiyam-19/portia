"use client";

import { useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { Icon } from "../agents/icons";
import { LogoMark } from "../Logo";
import { Roll } from "./kit/Roll";
import { inr, JAIGARH, LINES, TOTAL, type Line } from "./data";

/*
 * The Berthwise web app at laptop size, in its dark theme: an icon rail, the conversation, and a
 * side pane holding the call's estimate (and later its proforma lines, which fly into the proforma
 * document). `reached` is the furthest step seen, so content never rewinds in view; `step` only
 * decides where the thread sits and which pane tab is open.
 */

/** One charge as a card. Its look follows `--m` (0 dark panel card, 1 a row on paper), set in flight. */
export function LineCard({ line, done, style }: { line: Line; done?: boolean; style?: CSSProperties }) {
  return (
    <div className="jp-line" data-line style={style}>
      <span className="jp-check" data-done={done || undefined}>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M20 6 9 17l-5-5" pathLength={1} />
        </svg>
      </span>
      <div className="jp-line-main">
        <div className="jp-line-top">
          <span>{line.name}</span>
          <b>{inr(line.amount)}</b>
        </div>
        <div className="jp-line-meta">
          <span className="jp-ref">{line.ref}</span>
          <span>{line.basis}</span>
        </div>
      </div>
    </div>
  );
}

const By = ({ children }: { children: ReactNode }) => (
  <div className="jp-by" data-lofi>
    <span className="jp-mark">
      <LogoMark />
    </span>
    Berthwise
    <span className="jp-by-note">{children}</span>
  </div>
);

function Block({ at, reached, children }: { at: number; reached: number; children: ReactNode }) {
  return (
    <div className="jp-block" data-at={at} data-shown={reached >= at || undefined}>
      {children}
    </div>
  );
}

const User = ({ children, lofi }: { children: ReactNode; lofi?: boolean }) => (
  <div className="jp-user">
    <p data-lofi={lofi || undefined}>{children}</p>
  </div>
);

const RAIL = ["message", "file", "book", "anchor"] as const;
const READ = [
  ["Vessel", "MV Ocean Pioneer · IMO 9321483"],
  ["Port", "Mumbai"],
  ["Berth", "Indira Dock"],
  ["Alongside", "About 48 hours"],
] as const;
const VESSEL = [
  ["Type", "Bulk carrier"],
  ["Gross tonnage", "32,450 GRT"],
  ["Net tonnage", "18,966 NRT"],
  ["Length overall", "228 m"],
] as const;

export function Panel({ step, reached }: { step: number; reached: number }) {
  const at = Math.max(0, step);
  const seen = Math.max(0, reached);
  const priced = seen >= 1;
  const tab = at >= 3 ? 1 : 0;
  const feed = useRef<HTMLDivElement>(null);
  const view = useRef<HTMLDivElement>(null);
  const tabs = useRef<HTMLDivElement>(null);
  const [offset, setOffset] = useState(0);
  const [thumb, setThumb] = useState<{ x: number; w: number } | null>(null);

  // Like the app's own thread, the feed keeps the current step's last message at the foot of the
  // view, history above it; never past the step's first message.
  useLayoutEffect(() => {
    const f = feed.current;
    const v = view.current;
    if (!f || !v) return;
    const fit = () => {
      const blocks = [...f.querySelectorAll<HTMLElement>(`[data-at="${at}"]`)];
      const first = blocks[0];
      const lastB = blocks[blocks.length - 1];
      if (!first || !lastB) return setOffset(0);
      const end = lastB.offsetTop + lastB.offsetHeight + 28 - v.clientHeight;
      setOffset(Math.max(0, Math.min(end, first.offsetTop - 20)));
    };
    fit();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, [at]);

  useLayoutEffect(() => {
    const t = tabs.current?.querySelectorAll<HTMLElement>(".jp-tab")[tab];
    if (t) setThumb({ x: t.offsetLeft, w: t.offsetWidth });
  }, [tab]);

  return (
    <div className="jp" data-panel>
      <nav className="jp-rail" data-lofi>
        <span className="jp-logo">
          <LogoMark />
        </span>
        {RAIL.map((n, i) => (
          <span key={n} className="jp-rail-btn" data-on={i === 0 || undefined}>
            <Icon name={n} />
          </span>
        ))}
        <span className="jp-avatar" />
      </nav>

      <section className="jp-chat">
        <header className="jp-chat-head">
          <span className="jp-chat-title" data-lofi>
            <b>MV Ocean Pioneer</b>
            <span>Mumbai, Indira Dock · 48 h alongside</span>
          </span>
        </header>
        <div ref={view} className="jp-feed-view">
          <div ref={feed} className="jp-feed" style={{ transform: `translate3d(0,${-offset}px,0)` }}>
            <Block at={0} reached={seen}>
              <User lofi>
                Nomination: MV Ocean Pioneer, IMO 9321483. Mumbai, Indira Dock, about 48 hours alongside.
              </User>
            </Block>
            <Block at={0} reached={seen}>
              <By>read the nomination</By>
              <dl className="jp-card jp-read" data-lofi>
                {READ.map(([k, v]) => (
                  <div key={k}>
                    <dt>{k}</dt>
                    <dd>{v}</dd>
                  </div>
                ))}
              </dl>
              <p className="jp-text" data-lofi>
                Found her: a <b>bulk carrier of 32,450 GRT</b>, 228 m overall. Her particulars are in the panel, and
                every estimate follows them if you change one.
              </p>
            </Block>

            <Block at={1} reached={seen}>
              <By>priced the call</By>
              <p className="jp-text" data-lofi>
                Five charges from Mumbai’s scale of rates come to <b>{inr(TOTAL)}</b> before GST. Towage is over a third
                of it.
              </p>
              <div className="jp-refs" data-lofi>
                {LINES.map((l) => (
                  <span key={l.ref} className="jp-ref">
                    {l.ref}
                  </span>
                ))}
              </div>
            </Block>

            <Block at={2} reached={seen}>
              <User>Compare with Jaigarh</User>
            </Block>
            <Block at={2} reached={seen}>
              <By>priced both schedules</By>
              <div className="jp-card jp-vs">
                <div className="jp-vs-row jp-vs-top">
                  <span>Same vessel, 48 h</span>
                  <b>Mumbai</b>
                  <b>Jaigarh</b>
                </div>
                <div className="jp-vs-row">
                  <span>Pilotage</span>
                  <span>₹97,300</span>
                  <span>₹84,100</span>
                </div>
                <div className="jp-vs-row">
                  <span>Towage</span>
                  <span>₹1,46,000</span>
                  <span>₹1,22,000</span>
                </div>
                <div className="jp-vs-row jp-vs-total">
                  <span>Total</span>
                  <b>{inr(TOTAL)}</b>
                  <b className="jp-best">{inr(JAIGARH)}</b>
                </div>
              </div>
            </Block>

            <Block at={3} reached={seen}>
              <User>Mumbai it is. Draft the proforma for the principal.</User>
            </Block>
            <Block at={3} reached={seen}>
              <By>drafted the proforma</By>
              <p className="jp-text">
                Five lines, each with the clause it came from. They’re in the <b>Proforma</b> tab, ready to check.
              </p>
            </Block>
          </div>
        </div>
        <div className="jp-composer" data-lofi>
          <span>Ask a follow-up…</span>
          <span className="jp-send">
            <Icon name="arrowUp" stroke={2.4} />
          </span>
        </div>
      </section>

      <aside className="jp-pane">
        <header className="jp-pane-head">
          <div ref={tabs} className="jp-tabs" data-lofi>
            <span className="jp-tab" data-on={tab === 0 || undefined}>
              <Icon name="calculator" />
              Estimate
            </span>
            <span className="jp-tab" data-on={tab === 1 || undefined}>
              <Icon name="file" />
              Proforma
            </span>
            {thumb && <span className="jp-thumb" style={{ transform: `translateX(${thumb.x}px)`, width: thumb.w }} />}
          </div>
        </header>
        <div className="jp-views">
          <div className="jp-view jp-est-view" data-on={tab === 0 || undefined}>
            <div className="jp-card jp-vessel" data-lofi>
              <div className="jp-card-head">
                <span className="jp-card-ic">
                  <Icon name="ship" />
                </span>
                <span>
                  <b>MV Ocean Pioneer</b>
                  <small className="jp-mono">IMO 9321483</small>
                </span>
              </div>
              <dl className="jp-kvs">
                {VESSEL.map(([k, v]) => (
                  <div key={k}>
                    <dt>{k}</dt>
                    <dd>{v}</dd>
                  </div>
                ))}
              </dl>
            </div>
            <div className="jp-card jp-est" data-lofi>
              <div className="jp-est-cap">
                <b>Charges</b>
                <span>Mumbai Port Authority</span>
              </div>
              {LINES.map((l, i) => (
                <div key={l.name} className="jp-est-row" style={{ "--i": i } as CSSProperties}>
                  <span>{l.name}</span>
                  <span className="jp-ref">{l.ref}</span>
                  <b data-priced={priced || undefined}>
                    <Roll align="end" delay={priced ? 500 + i * 90 : 0}>{priced ? inr(l.amount) : "Pricing…"}</Roll>
                  </b>
                </div>
              ))}
              <div className="jp-est-row jp-est-total">
                <span>Total, before GST</span>
                <b data-priced={priced || undefined}>
                  <Roll align="end" delay={priced ? 1000 : 0}>
                    {priced ? inr(TOTAL) : "—"}
                  </Roll>
                </b>
              </div>
            </div>
          </div>

          <div className="jp-view jp-pf" data-on={tab === 1 || undefined}>
            <div className="jp-pf-list" data-cards>
              {LINES.map((l) => (
                <LineCard key={l.name} line={l} />
              ))}
            </div>
            <div className="jp-pf-foot">
              <span className="jp-pf-btn">
                <Icon name="file" />
                Create proforma
              </span>
              <small>5 lines · {inr(TOTAL)} before GST</small>
            </div>
          </div>
        </div>
      </aside>
    </div>
  );
}
