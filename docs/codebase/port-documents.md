# Admin-maintained port documents

Official tariffs and regulations (scales of rates, notifications) that the chat agent reads under `/ports/<terminal>/`. They are the evidence behind every charge, so the Markdown must match the official PDF exactly. They are transcribed by hand, never by an LLM API at runtime or upload time.

See [Mooring and pilotage](../glossary/mooring-and-pilotage.md) for how the agent counts operations and handles ambiguous billing units. Keep general estimating rules in the agent instructions (`src/lib/prompts.ts`), port-specific ones in that port's [estimating notes](#estimating-notes), and preserve the original wording in the transcriptions.

[Berthing location and lighthouse dues](../glossary/port-call-charges.md) apply across port folders. National schedules live directly under `data/ports/`. Loading the workspace mounts them once alongside the port folders. Only folders are offered as ports.

## Layout

```
data/ports/<terminal-slug>/
  <doc>.pdf               original, as published (SHA-256 recorded in the Markdown header)
  <doc>.md                hand transcription, mounted for the agent
  <doc>.p<page>-<n>.jpg   meaningful images from the PDF (logos, photos, stamps, image-drawn tables), linked from <doc>.md
  estimating-notes.md     optional: Berthwise's own notes on applying this terminal's documents, mounted for the agent
```

`src/lib/maritime/ports.ts` pins every mounted `.md` by SHA-256 (`PORT_ASSET_MANIFEST`). Only `.md` files are bundled into the agent routes (`next.config.ts`).

Terminals still on unverified legacy copies (no original yet): `bpcl-cargo-jetty`, `bpcl-liquid-cargo-jetty`, `ictpl`, `konkan-lng-ltd`, `ranpar-finolex`, `redi`, `mumbai-cruise-terminal`. The `bpcl-cargo-jetty` copy is an empty file, so the agent has no tariff for that port.

Terminals with only part of a schedule:

| Folder | What it has | What is missing |
| --- | --- | --- |
| `visakhapatnam` | Port dues, pilotage and berth hire as published in April 2023, from photographs | The rest of the schedule, and any later rates |
| `haldia-kolkata` | Port dues, pilotage and berth hire, from undated scans | The rest of the schedule, and the dates the rates apply to |
| `dighi` | The fuel surcharge on pilotage from 16 June 2026 | The tariff itself |
| `mundra` | The full tariff | The fuel surcharge on pilotage, which the port sets by separate notice |

## Estimating notes

`estimating-notes.md` is the one file in a terminal folder that Berthwise writes rather than transcribes. It tells the agent how that terminal's documents apply: which charges depend on the berthing location, how pilotage, towage and mooring are bundled, and what to assume where a document is silent. The agent instructions tell it to read the file before pricing anything at that terminal and to treat it as part of its instructions.

- Write one only when a terminal needs guidance that the general rules in `src/lib/prompts.ts` do not give. Mumbai, JNPA, Jaigarh, Ranpar-Finolex and the seven ports added in December 2026 have one today.
- State structure and assumptions, never rates. Rates are read from the transcriptions, so a note cannot go stale when a tariff is re-issued with new figures.
- Name charges in plain words, without the document's item or section numbers. The agent keeps those out of its replies, and notes that use them pull them back in.
- The business rules come from the glossary. When a rule changes, update the glossary first and then the notes that apply it.
- The file is pinned in `PORT_ASSET_MANIFEST` like every mounted document, so update its SHA-256 there after each edit (`sha256sum data/ports/<terminal>/estimating-notes.md`). `tests/maritime/port-assets.test.ts` fails on a mismatch.
- The notes stay internal, like the transcriptions. `convex/lib/publicChat.ts` scrubs the file name from answers.

## Markdown conventions

- `# title` and a `>` provenance block (issuer, source URL, retrieval date, original file, page count, SHA-256), then `<!-- page N -->` at the start of every PDF page. The agent uses page markers to check rates. The loader removes provenance headers from the model workspace. Keep the originals, paths and publisher links internal. Chat sources are limited to user uploads.
- Verbatim text: typos, number formatting and wording of the original are kept. GFM tables; `<br>` within a cell; `〃` where a merged cell continues across rows or columns; HTML tables when headers cannot be flattened. A backtick that the PDF prints for a missing rupee glyph is written `₹` (`jnpa-sor-2026-05` keeps the backtick).
- `<!-- visual -->…<!-- /visual -->`: text the PDF has no text layer for (scans, numbers or words drawn as images), checked by eye. A scanned page whose text layer is only OCR is wrapped whole, and the verifier then skips it. A span never crosses a page marker.
- `<!-- text-layer: … -->`: text the PDF's text layer contains but the page does not print, or prints differently. The visible Markdown keeps what is printed.
- `<!-- omitted: REASON -->…<!-- /omitted -->`: a passage that a newer or more specific document duplicates or contradicts. It stays transcribed, so the file still matches its PDF. REASON names the document and page that apply, for whoever maintains the transcription. The agent never sees REASON, because file names, pages and section numbers stay out of model context. It sees a generic note in the passage's place: "another document in this folder covers this subject and takes precedence" when REASON names another `.md` file, and "this document repeats or replaces it elsewhere" otherwise. Name the replacing file in REASON whenever it is a different document, since that is what selects the note. A span never crosses a page marker.
- The loader replaces `omitted` spans and strips the `visual` and `text-layer` markers before mounting, so the agent sees only the document text and page markers.
- For a scan, only the non-text content is kept as an image (a logo, seal or signature, cropped with `pdftoppm -x -y -W -H` when the PDF embeds the whole page as one image). Full-page scans stay in the PDF.

## Overlaps between documents

Each terminal's documents are reviewed together for duplication, contradiction and chronology before they are mounted. Where two official documents overlap, the newer or more specific one is kept and the other passage is marked `omitted`.

| Document | Decision |
| --- | --- |
| India S.O. 3641(E), lighthouse dues | The copy received on 31 December 2026 is the same file as ours. Use `/ports/lighthouse-dues.md` across Indian ports. Several legacy “Lighterage” tables repeat this levy. The Hindi text layer is hidden because the same notification appears in English on page 2. The PDF text layer orders the first two rates before their row numbers. The rendered table confirms ₹7.50 for NT and ₹85 for TEU. |
| Mumbai berth hire amendment circular TM/Z-1/09 (15 May 2026) | Not kept. Its §2.17 Composite Berth Hire tables and note 1 (iv) are reproduced in `mumbai-sor-2026-05` p.21–22, the SOR updated on 09-05-2026. |
| `mumbai-berthing-policy-2020` | Kept. Four passages are omitted against `mumbai-sor-2026-05`: §17 penal berth hire and §21 coastal priority berthing (duplicates); §18 shifting for Port convenience (the SOR's p.12–13 definition replaces it); and §29(ii) cruise ousting-priority remission (the SOR's §2.17 note 8 gives cruise vessels no exemption). |
| `jnpa-berthing-guidelines-2026-06` | Kept. The p.3 Coastal Berth (NSDT-CB) block of the 29 Dec 2025 circular is omitted, because the circular of 8 June 2026 on p.1 replaces it (draft 9.2 m → 10 m). |
| `mumbai-pilotage-2024-03`, `jaigarh-berthing-policy-2022-08` | Kept whole. No overlap with the tariffs. |
| `jnpa-sor-2026-05` §8 (MbPA port dues for JNPA) | Kept. These are 18% of `mumbai-sor-2026-05` §2.16 and agree to the 4th decimal. |
| Kandla, Mundra, New Mangalore, Paradip, Visakhapatnam, Haldia–Kolkata and Dighi documents received on 31 December 2026 | Kept whole. We held nothing for these ports, so they replace and overlap nothing. |

`jsw-jnpt-liquid-sor-2024-11` states its charges apply "till 31st March 2025". It is still the latest published edition, so it stays.

## Adding or replacing a document

1. Put the official PDF in the terminal folder as `<doc>.pdf`.
2. `bun scripts/ports/images.ts data/ports/<terminal>/<doc>.pdf` extracts its images. Delete those that are only single glyphs (₹, a digit) once their content is transcribed.
3. Transcribe `<doc>.md` page by page from renders (`pdftoppm`) and the text layer (`pdftotext -layout`). For a long PDF, a script can draft the tables from the text layer; every page still needs checking by eye, because stacked cells lose which label goes with which rate.
4. `bun scripts/ports/verify.ts data/ports/<terminal>/<doc>.md` must exit 0. It fails on any number that differs from the PDF text layer on a page. It also warns about word differences and numbers out of row order, and each warning must be explained.
5. Have an independent reader compare every table cell with the rendered pages. The verifier cannot see a value in the wrong column when the page's numbers still match.
6. Remove the superseded document, update `PORT_ASSET_MANIFEST`, the names in `src/lib/berthwise/ports.ts` and the counts in `tests/maritime/port-assets.test.ts`.
