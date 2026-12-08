#!/usr/bin/env bun
/**
 * Checks a hand-extracted port document against its original PDF, page by page.
 *
 *   bun scripts/ports/verify.ts data/ports/<port>/<doc>.md [--pages 3 | --pages 3-9]
 *
 * The Markdown (or a `<doc>.partN.md` slice of it, checked with --pages) sits next to `<doc>.pdf` and marks pages with `<!-- page N -->`. Text that
 * the PDF has no text layer for (scans, text inside images) goes between `<!-- visual -->`
 * and `<!-- /visual -->`; it is checked by eye, not here. A page held wholly in visual spans (a scan whose text layer is
 * OCR) is skipped. Where the text layer has text the page does not
 * print (white or clipped text), or prints differently, the document keeps what is printed and declares the
 * text layer's version as `<!-- text-layer: … -->`; it counts as matched and is listed in the output.
 *
 * Per page:
 *   - every number in the PDF text layer must appear in the Markdown as often, and nothing more (error);
 *   - words and symbols are compared the same way (warning: text-layer artefacts such as split words happen);
 *   - numbers that keep their multiset but leave the PDF's row-by-row order are listed, so a value moved
 *     to the wrong cell is looked at by eye (warning).
 * Exits non-zero when any page has a number error.
 */
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";

const [file, ...rest] = process.argv.slice(2);
if (!file?.endsWith(".md")) throw new Error("Usage: bun scripts/ports/verify.ts <doc>.md [--pages N[-M]]");
const pdf = file.replace(/(\.part\d+)?\.md$/, ".pdf");
if (!existsSync(pdf)) throw new Error(`Original not found: ${pdf}`);

/** Layout mode keeps table rows on one line and does not join words hyphenated across lines. Bullet glyphs are dropped. */
const pdftotext = (page: number) => {
  return execFileSync("pdftotext", ["-enc", "UTF-8", "-layout", "-f", `${page}`, "-l", `${page}`, pdf, "-"], { encoding: "utf8" }).replace(/(^|\s{2})[o•▪●◦➢✓-]\s/gm, "$1 ");
};
const pageCount = Number(/Pages:\s+(\d+)/.exec(execFileSync("pdfinfo", [pdf], { encoding: "utf8" }))?.[1]);
const [first, last] = rest[0] === "--pages" ? rest[1]!.split("-").map(Number) : [1, pageCount];
const range = Array.from({ length: (last ?? first!) - first! + 1 }, (_, i) => first! + i);

/** Markdown page bodies with markup and visually checked spans removed. */
const pages = new Map<number, string>();
const declared = new Map<number, string[]>();
/** Pages transcribed wholly by eye: a scan whose text layer is OCR, which is not the evidence. */
const scanned = new Set<number>();
for (const [, page, raw] of readFileSync(file, "utf8").matchAll(/<!-- page (\d+) -->([\s\S]*?)(?=<!-- page \d+ -->|$)/g)) {
  const body = raw!.replace(/<!-- visual -->[\s\S]*?<!-- \/visual -->/g, " ");
  if (raw!.includes("<!-- visual -->") && !body.replace(/<!--[\s\S]*?-->|\s/g, "")) scanned.add(Number(page));
  declared.set(Number(page), [...body.matchAll(/<!-- text-layer: ([\s\S]*?) -->/g)].map(match => match[1]!));
  pages.set(Number(page), body
    .replace(/<!-- text-layer: ([\s\S]*?) -->/g, " $1 ")
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
    .replace(/<br\s*\/?>/gi, " ")
    .replace(/<\/?[a-z][^>]*>/gi, " ")
    .replace(/\\([\\`*_{}[\]()#+\-.!|<>~])/g, "$1")
    .replace(/^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)*\|?\s*$/gm, " "));
}

const NUMBER = /\d+(?:[.,]\d+)*/g;
const numbers = (text: string) => text.match(NUMBER) ?? [];
const words = (text: string) => text.replace(NUMBER, " ").toLowerCase().match(/\p{L}+|[%₹$€£@&]/gu) ?? [];
function difference(expected: string[], actual: string[]) {
  const counts = new Map<string, number>();
  for (const token of expected) counts.set(token, (counts.get(token) ?? 0) + 1);
  for (const token of actual) counts.set(token, (counts.get(token) ?? 0) - 1);
  const missing = [...counts].filter(([, n]) => n > 0).map(([t, n]) => n > 1 ? `${t} ×${n}` : t);
  const extra = [...counts].filter(([, n]) => n < 0).map(([t, n]) => n < -1 ? `${t} ×${-n}` : t);
  return { missing, extra };
}
/** Tokens of `a` outside a longest common subsequence with `b`. */
function outOfOrder(a: string[], b: string[]) {
  const table = Array.from({ length: a.length + 1 }, () => new Uint16Array(b.length + 1));
  for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--)
    table[i]![j] = a[i] === b[j] ? table[i + 1]![j + 1]! + 1 : Math.max(table[i + 1]![j]!, table[i]![j + 1]!);
  const stray: string[] = [];
  for (let i = 0, j = 0; i < a.length;) {
    if (j < b.length && a[i] === b[j]) { i++; j++; }
    else if (j < b.length && table[i]![j + 1]! >= table[i + 1]![j]!) j++;
    else stray.push(a[i++]!);
  }
  return stray;
}

let errors = 0;
const unmarked = range.filter(page => !pages.has(page));
if (unmarked.length) { console.log(`✗ no page marker for pages ${unmarked.join(",")}`); errors++; }
for (const page of range) {
  const source = pdftotext(page), body = pages.get(page) ?? "";
  if (!source.replace(/\s/g, "")) { console.log(`· page ${page}: no text layer, visual check only`); continue; }
  if (scanned.has(page)) { console.log(`· page ${page}: transcribed by eye (text layer ignored), visual check only`); continue; }
  const n = difference(numbers(source), numbers(body)), w = difference(words(source), words(body));
  const order = n.missing.length || n.extra.length ? [] : outOfOrder(numbers(body), numbers(source));
  const ok = !n.missing.length && !n.extra.length;
  if (!ok) errors++;
  const notes = [
    n.missing.length && `  ✗ numbers missing: ${n.missing.join(" ")}`,
    n.extra.length && `  ✗ numbers extra:   ${n.extra.join(" ")}`,
    w.missing.length && `  ! words missing:   ${w.missing.join(" ")}`,
    w.extra.length && `  ! words extra:     ${w.extra.join(" ")}`,
    declared.get(page)?.length && `  · declared text layer: ${declared.get(page)!.join(" | ")}`,
    order.length && `  ! order differs from the PDF rows (check by eye): ${order.join(" ")}`,
  ].filter(Boolean);
  console.log(`${ok ? (notes.length ? "!" : "✓") : "✗"} page ${page}: ${numbers(source).length} numbers, ${words(source).length} words`);
  for (const note of notes) console.log(note);
}
process.exit(errors ? 1 : 0);
