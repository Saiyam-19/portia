# Admin-maintained port documents

Official tariffs and regulations (scales of rates, notifications) that the chat agent reads under `/ports/<terminal>/`. They are the evidence behind every charge, so the Markdown must match the official PDF exactly. They are transcribed by hand, never by an LLM API at runtime or upload time.

## Layout

```
data/ports/<terminal-slug>/
  <doc>.pdf               original, as published (SHA-256 recorded in the Markdown header)
  <doc>.md                hand transcription, mounted for the agent
  <doc>.p<page>-<n>.jpg   meaningful images from the PDF (logos, photos, stamps, image-drawn tables), linked from <doc>.md
```

`src/lib/maritime/ports.ts` pins every mounted `.md` by SHA-256 (`PORT_ASSET_MANIFEST`). Only `.md` files are bundled into the agent routes (`next.config.ts`).

Terminals still on unverified legacy copies (no original yet): `bpcl-cargo-jetty`, `bpcl-liquid-cargo-jetty`, `ictpl`, `konkan-lng-ltd`, `ranpar-finolex`, `redi`, `mumbai-cruise-terminal`.

## Markdown conventions

- `# title` and a `>` provenance block (issuer, source URL, retrieval date, original file, page count, SHA-256), then `<!-- page N -->` at the start of every PDF page. The agent cites these pages.
- Verbatim text: typos, number formatting and wording of the original are kept. GFM tables; `<br>` within a cell; `〃` where a merged cell continues across rows or columns; HTML tables when headers cannot be flattened.
- `<!-- visual -->…<!-- /visual -->`: text the PDF has no text layer for (scans, numbers or words drawn as images), checked by eye.
- `<!-- text-layer: … -->`: text the PDF's text layer contains but the page does not print, or prints differently. The visible Markdown keeps what is printed.
- The loader strips the `visual` and `text-layer` markers before mounting, so the agent sees only the document text and page markers.

## Adding or replacing a document

1. Put the official PDF in the terminal folder as `<doc>.pdf`.
2. `bun scripts/ports/images.ts data/ports/<terminal>/<doc>.pdf` extracts its images. Delete those that are only single glyphs (₹, a digit) once their content is transcribed.
3. Transcribe `<doc>.md` page by page from renders (`pdftoppm`) and the text layer (`pdftotext -layout`).
4. `bun scripts/ports/verify.ts data/ports/<terminal>/<doc>.md` must exit 0. It fails on any number that differs from the PDF text layer on a page. It also warns about word differences and numbers out of row order, and each warning must be explained.
5. Have an independent reader compare every table cell with the rendered pages. The verifier cannot see a value in the wrong column when the page's numbers still match.
6. Remove the superseded document, update `PORT_ASSET_MANIFEST` and the counts in `tests/maritime/port-assets.test.ts`.
