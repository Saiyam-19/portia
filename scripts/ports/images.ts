#!/usr/bin/env bun
/**
 * Saves the images embedded in a port document's PDF next to it, once per image object.
 *
 *   bun scripts/ports/images.ts data/ports/<port>/<doc>.pdf
 *
 * Writes `<doc>.p<page>-<n>.<ext>` (first page the image appears on) in the PDF's original
 * encoding and prints each file with the pages it appears on. Soft masks are skipped.
 */
import { execFileSync } from "node:child_process";
import { mkdtempSync, readdirSync, renameSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

const pdf = process.argv[2];
if (!pdf?.endsWith(".pdf")) throw new Error("Usage: bun scripts/ports/images.ts <doc>.pdf");

const rows = execFileSync("pdfimages", ["-list", pdf], { encoding: "utf8" }).trim().split("\n").slice(2)
  .map(line => line.trim().split(/\s+/)).map(([page, num, type, width, height, , , , , , object]) => ({ page: Number(page), num: Number(num), type, size: `${width}×${height}`, object }));

const dir = mkdtempSync(path.join(tmpdir(), "port-images-"));
try {
  execFileSync("pdfimages", ["-all", pdf, path.join(dir, "img")]);
  const files = new Map(readdirSync(dir).map(name => [Number(/img-(\d+)\./.exec(name)![1]), name]));
  const kept = new Map<string, { file: string; pages: Set<number>; size: string }>();
  const perPage = new Map<number, number>();
  for (const row of rows) {
    if (row.type !== "image") continue;
    const seen = kept.get(row.object!);
    if (seen) { seen.pages.add(row.page); continue; }
    const n = (perPage.get(row.page) ?? 0) + 1;
    perPage.set(row.page, n);
    const source = files.get(row.num)!;
    const file = `${pdf.replace(/\.pdf$/, "")}.p${row.page}-${n}${path.extname(source)}`;
    renameSync(path.join(dir, source), file);
    kept.set(row.object!, { file, pages: new Set([row.page]), size: row.size });
  }
  for (const { file, pages, size } of kept.values()) console.log(`${path.basename(file)}\t${size}\tpages ${[...pages].join(",")}`);
} finally {
  rmSync(dir, { recursive: true, force: true });
}
