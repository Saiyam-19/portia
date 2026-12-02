"use client";

import { useEffect, useRef, useState } from "react";
import { gsap, prefersReducedMotion } from "@/lib/landing/motion";
import { saveDraft } from "@/lib/chat/draft";
import { Icon, type IconName } from "./icons";

/** Illustrative asks; the Mumbai figures match the design's Portia mock estimate. */
const PROMPTS = [
  "Port costs at Mumbai for 32,450 GRT, 48 hours",
  "Compare Mumbai and Jaigarh for 30,000 GRT",
  "Pilotage and towage at Paradip",
  "Estimate a call at Kandla for IMO 9321483",
  "Berth hire at Chennai, two days alongside",
];
const THANKS = "Opening Berthwise…";

/**
 * beUI's text cascade (beui.dev/components/motion/text-animation), in GSAP: the old letters roll
 * up and away at half the stagger while the new ones roll in from below, left to right, each
 * de-blurring as it lands. Old and new are independent layers, so proportional widths never jitter.
 */
function TextCascade({ text, className }: { text: string; className?: string }) {
  const root = useRef<HTMLSpanElement>(null);
  const shown = useRef<string | null>(null);

  useEffect(() => {
    const el = root.current;
    if (!el || shown.current === text) return;
    const first = shown.current === null;
    shown.current = text;

    const layer = document.createElement("span");
    layer.className = "cascade-layer";
    for (const ch of text) {
      const c = document.createElement("span");
      c.className = "cascade-char";
      c.textContent = ch === " " ? " " : ch;
      layer.append(c);
    }
    const old = [...el.children] as HTMLElement[];
    el.append(layer);
    if (first || prefersReducedMotion()) {
      old.forEach((o) => o.remove());
      return;
    }
    for (const o of old) {
      gsap.killTweensOf(o.children);
      gsap.to(o.children, {
        yPercent: -105,
        opacity: 0,
        filter: "blur(3px)",
        duration: 0.16,
        ease: "expo.out",
        stagger: 0.0125,
        onComplete: () => o.remove(),
      });
    }
    gsap.fromTo(
      layer.children,
      { yPercent: 105, opacity: 0, filter: "blur(3px)" },
      { yPercent: 0, opacity: 1, filter: "blur(0px)", duration: 0.55, ease: "expo.out", stagger: 0.025, clearProps: "filter" },
    );
  }, [text]);

  return <span ref={root} className={className} aria-hidden="true" />;
}

type Mode = "fast" | "thinking";
const MODES: { id: Mode; label: string; icon: IconName; hint: string }[] = [
  { id: "fast", label: "Fast", icon: "lightning", hint: "a quick estimate from the headline tariff" },
  { id: "thinking", label: "Thinking", icon: "brain", hint: "works through every tariff line, rebate and surcharge" },
];
/** What a port call arrives with: proforma DAs, ship particulars, tariff extracts, scans. */
const ACCEPT = ".pdf,.doc,.docx,.xls,.xlsx,.csv,.txt,image/*";

const IMAGE = /^(PNG|JPE?G|GIF|WEBP|HEIC|AVIF|TIFF?)$/;

type Attachment = { id: string; name: string; kind: string; size: string };

/** What the hero's composer opens with, so it reads as a call being prepared. Removable like any other. */
const SAMPLE_FILES: Attachment[] = [
  { id: "sample:particulars", name: "Ship particulars.pdf", kind: "PDF", size: "186 KB" },
  { id: "sample:orders", name: "Voyage orders.pdf", kind: "PDF", size: "94 KB" },
];

function attachment(file: File): Attachment {
  const dot = file.name.lastIndexOf(".");
  const kind = dot > 0 ? file.name.slice(dot + 1).toUpperCase().slice(0, 4) : "FILE";
  const kb = file.size / 1024;
  const size = kb < 1024 ? `${Math.max(1, Math.round(kb))} KB` : `${(kb / 1024).toFixed(1)} MB`;
  return { id: `${file.name}:${file.size}:${file.lastModified}`, name: file.name, kind, size };
}

/**
 * The hero's ask box: a full prompt composer whose placeholder cascades through example requests.
 * Attached files sit as cards over the field (it opens with two, as a call being prepared), and a
 * bar under it holds the attach button, the Fast / Thinking switch (the one choice users get; there
 * is no model picker) and send.
 */
export function Composer() {
  const [value, setValue] = useState("");
  const [sent, setSent] = useState(false);
  const [i, setI] = useState(0);
  const [mode, setMode] = useState<Mode>("fast");
  const [files, setFiles] = useState<Attachment[]>(SAMPLE_FILES);
  const [dragging, setDragging] = useState(false);
  const field = useRef<HTMLTextAreaElement>(null);
  const picker = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (value || sent || prefersReducedMotion()) return;
    const id = window.setInterval(() => setI((n) => (n + 1) % PROMPTS.length), 3400);
    return () => window.clearInterval(id);
  }, [value, sent]);

  const add = (list: FileList | null) => {
    if (!list?.length) return;
    const next = [...list].map(attachment);
    setFiles((now) => [...now, ...next.filter((f) => !now.some((n) => n.id === f.id))]);
    field.current?.focus();
  };

  return (
    <form
      id="estimate"
      className={`composer input-glass${dragging ? " is-dragging" : ""}`}
      // The whole box is the field: a press on its padding (or its foot, under the hero's near
      // roofs) still lands the caret.
      onPointerDown={(e) => {
        if (e.target === e.currentTarget || !(e.target as HTMLElement).closest("button, textarea, input, label")) {
          e.preventDefault();
          field.current?.focus();
        }
      }}
      onDragOver={(e) => {
        if (sent || ![...e.dataTransfer.types].includes("Files")) return;
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={(e) => !e.currentTarget.contains(e.relatedTarget as Node) && setDragging(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragging(false);
        if (!sent) add(e.dataTransfer.files);
      }}
      onSubmit={(e) => {
        e.preventDefault();
        if (!value.trim()) {
          field.current?.focus();
          return;
        }
        // Carry the question into the app; signing in returns to /dashboard, which picks it up.
        // Attachments stay behind: the app's composer takes uploads once the user is signed in.
        saveDraft(value);
        setSent(true);
        // The app has its own root layout, so this is a full page load.
        window.location.assign(new URL("/dashboard", window.location.origin).href);
      }}
    >
      {files.length > 0 && (
        <ul className="composer-files" aria-label="Attached files">
          {files.map((f) => (
            <li key={f.id} className="composer-file">
              <Icon name={IMAGE.test(f.kind) ? "fileImage" : "fileText"} className="composer-file-icon" />
              <span className="composer-file-text">
                <span className="composer-file-name" title={f.name}>
                  {f.name}
                </span>
                <span className="composer-file-meta">
                  {f.kind}, {f.size}
                </span>
              </span>
              <button
                type="button"
                className="composer-file-remove"
                aria-label={`Remove ${f.name}`}
                onClick={() => setFiles((now) => now.filter((n) => n.id !== f.id))}
              >
                <Icon name="x" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <label className="sr-only" htmlFor="composer-input">
        Describe your port call
      </label>
      <div className="composer-field">
        <textarea
          ref={field}
          id="composer-input"
          name="prompt"
          rows={1}
          value={value}
          disabled={sent}
          // The visible placeholder is the cascade below; this one only keeps :placeholder-shown
          // working, and a long one would wrap on a phone and stretch the field to two lines.
          placeholder=" "
          enterKeyHint="send"
          autoComplete="off"
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              e.currentTarget.form?.requestSubmit();
            }
          }}
        />
        <TextCascade className="composer-placeholder" text={sent ? THANKS : PROMPTS[i]!} />
      </div>
      <div className="composer-bar">
        <button type="button" className="composer-tool" aria-label="Attach files" title="Attach files" disabled={sent} onClick={() => picker.current?.click()}>
          <Icon name="plus" />
        </button>
        <input
          ref={picker}
          type="file"
          multiple
          accept={ACCEPT}
          hidden
          tabIndex={-1}
          onChange={(e) => {
            add(e.target.files);
            e.target.value = "";
          }}
        />
        <fieldset className="composer-mode" disabled={sent} data-mode={mode}>
          <legend className="sr-only">Mode</legend>
          <span className="composer-mode-thumb" aria-hidden="true" />
          {MODES.map((m) => (
            <label key={m.id} className="composer-mode-option" title={`${m.label}: ${m.hint}`}>
              <input type="radio" name="mode" value={m.id} checked={mode === m.id} onChange={() => setMode(m.id)} className="sr-only" />
              <Icon name={m.icon} />
              <span className="sr-only">{m.label}</span>
            </label>
          ))}
        </fieldset>
        <button type="submit" className="composer-send" aria-label="Get estimate" disabled={sent}>
          <Icon name="arrowUp" />
        </button>
      </div>
    </form>
  );
}
