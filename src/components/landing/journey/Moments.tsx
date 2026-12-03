"use client";

import Image from "next/image";
import type { ReactNode } from "react";
import { Icon } from "../agents/icons";
import { Segmented } from "./kit/Segmented";
import { inr, JAIGARH, TOTAL } from "./data";

/*
 * The satellite beside each rail row: one small object that pays off that row's beat, and plays
 * once, the first time its row lights up (`on`).
 */

/** A highlight laid behind the words, sweeping in from the left. */
const Mark = ({ i, children }: { i: number; children: ReactNode }) => (
  <mark className="jm-hl" style={{ "--i": i } as React.CSSProperties}>
    {children}
  </mark>
);

/** 1. The nomination email, its three facts picked out. */
function Mail({ on }: { on: boolean }) {
  return (
    <div className="jm jm-mail" data-on={on || undefined}>
      <div className="jm-mail-from">
        <span className="jm-mail-ic">
          <Icon name="mail" />
        </span>
        <span className="jm-bar" style={{ width: 92 }} />
        <span className="jm-mail-time">09:14</span>
      </div>
      <b className="jm-mail-subject">Nomination: MV Ocean Pioneer</b>
      <p>
        Please arrange for <Mark i={0}>IMO 9321483</Mark> to call at Mumbai, <Mark i={1}>Indira Dock</Mark>, ETA 14 Dec, about{" "}
        <Mark i={2}>48 hours</Mark> alongside.
      </p>
      <span className="jm-bar" style={{ width: "62%" }} />
    </div>
  );
}

/** 2. A clause from the port's scale of rates, the slab Berthwise used marked. */
function Rates({ on }: { on: boolean }) {
  return (
    <div className="jm jm-rates" data-on={on || undefined}>
      <small>Mumbai Port Authority · Scale of rates</small>
      <b className="jm-rates-title">§4 Pilotage</b>
      <div className="jm-rates-row">
        <span>Up to 30,000 GRT</span>
        <span>₹42,100</span>
      </div>
      <div className="jm-rates-row jm-rates-hit">
        <span>30,001 to 60,000 GRT</span>
        <span>₹48,650</span>
      </div>
      <div className="jm-rates-row">
        <span className="jm-bar" style={{ width: 104 }} />
        <span className="jm-bar" style={{ width: 52 }} />
      </div>
      <span className="jm-rates-tag">Used for pilotage, in and out</span>
    </div>
  );
}

/** 3. Two ports, the cheaper one chosen. */
function Compare({ on }: { on: boolean }) {
  const port = (name: string, amount: number) => (
    <span className="jm-port">
      <span>{name}</span>
      <b>{inr(amount)}</b>
    </span>
  );
  return (
    <div className="jm jm-compare" data-on={on || undefined}>
      <Segmented className="jm-seg" items={[port("Mumbai", TOTAL), port("Jaigarh", JAIGARH)]} value={on ? 1 : 0} />
      <p className="jm-compare-note">
        <span className="jm-dot" />
        Jaigarh is {inr(TOTAL - JAIGARH)} lower for this call
      </p>
    </div>
  );
}

/** 4. Where the proforma goes. */
function Formats({ on }: { on: boolean }) {
  const items = [
    { img: "pdf", label: "PDF" },
    { img: "excel", label: "Excel" },
  ];
  return (
    <div className="jm jm-formats" data-on={on || undefined}>
      {items.map((f, i) => (
        <span key={f.label} className="jm-format" style={{ "--i": i } as React.CSSProperties}>
          <Image src={`/media/sources/${f.img}.webp`} alt="" width={36} height={36} />
          {f.label}
        </span>
      ))}
    </div>
  );
}

export function Moment({ index, on }: { index: number; on: boolean }) {
  if (index === 0) return <Mail on={on} />;
  if (index === 1) return <Rates on={on} />;
  if (index === 2) return <Compare on={on} />;
  return <Formats on={on} />;
}
