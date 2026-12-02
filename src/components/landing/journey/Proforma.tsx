"use client";

import type { Ref } from "react";
import { Icon } from "../agents/icons";
import { LogoMark } from "../Logo";
import { Count } from "./kit/Count";
import { Roll } from "./kit/Roll";
import { LineCard } from "./Panel";
import { inr, LINES } from "./data";

export type Work = { phase: "idle" | "working" | "done"; ticked: number };

/**
 * The proforma the charge lines land in. On the pinned journey its rows are empty slots the
 * flying cards are aimed at (`slotsRef`); stacked, it draws the lines itself.
 */
export function Proforma({ work, slotsRef, lines = false }: { work: Work; slotsRef?: Ref<HTMLDivElement>; lines?: boolean }) {
  const { phase, ticked } = work;
  const sum = LINES.slice(0, ticked).reduce((s, l) => s + l.amount, 0);
  const checking = LINES[Math.min(ticked, LINES.length - 1)];
  const status =
    phase === "done" ? "Every line matches its clause" : phase === "working" ? `Checking ${checking.doing} against ${checking.ref}` : "Waiting for lines";
  return (
    <div className="pf" data-phase={phase}>
      <div className="pf-head">
        <span className="pf-mark">
          <LogoMark />
        </span>
        <span className="pf-title">
          <b>Proforma disbursement account</b>
          <small>
            MV Ocean Pioneer · <span className="jp-mono">IMO 9321483</span> · Mumbai, Indira Dock · 48 h
          </small>
        </span>
        <span className="pf-badge" data-ready={phase === "done" || undefined}>
          <Roll variant="fade">{phase === "done" ? "Ready" : "Draft"}</Roll>
        </span>
      </div>
      <div ref={slotsRef} className="pf-slots">
        {LINES.map((l, i) => (
          <div key={l.name} className="pf-slot" data-slot>
            {lines && <LineCard line={l} done={i < ticked} style={{ "--m": 1 } as React.CSSProperties} />}
          </div>
        ))}
      </div>
      <div className="pf-total" data-on={ticked > 0 || undefined}>
        <span>Total, before GST</span>
        <b>
          <Count value={sum} format={inr} duration={700} />
        </b>
      </div>
      <div className="pf-status" data-show={phase !== "idle" || undefined}>
        <span className="pf-status-ic">
          <span className="pf-spin">
            <Icon name="loader" stroke={2.4} />
          </span>
          <span className="pf-ok">
            <Icon name="check" stroke={3} />
          </span>
        </span>
        <span className="pf-status-text">
          <Roll variant="fade">{status}</Roll>
        </span>
        <span className="pf-download">
          <Icon name="download" stroke={2.2} />
          Download PDF
        </span>
      </div>
    </div>
  );
}
