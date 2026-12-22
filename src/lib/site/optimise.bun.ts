/// <reference types="bun" />
/**
 * Runs under Bun, for Bun.Image: src/lib/site/optimise.ts starts it as a separate process because
 * the server itself is Node. Reads an image on stdin and writes WebP copies of it, narrowest first:
 * a line of JSON with each one's size, then their bytes end to end.
 */
const WIDTHS = [160, 560, 960, 1920]
const input = await Bun.stdin.bytes()
const open = () => new Bun.Image(input, { autoOrient: true, maxPixels: 60_000_000 })

const versions: { width: number; height: number; bytes: Uint8Array }[] = []
try {
  const { format } = await open().metadata()
  if (!['jpeg', 'png', 'webp'].includes(format)) throw new Error(`Unsupported format: ${format}`)
  for (const wanted of WIDTHS) {
    const bytes = await open().resize(wanted, undefined, { fit: 'inside', withoutEnlargement: true }).webp({ quality: 80 }).bytes()
    const { width, height } = await new Bun.Image(bytes).metadata()
    versions.push({ width, height, bytes })
    if (width < wanted - 2) break // the original is no wider (resizing can round a pixel off)
  }
} catch (error) {
  console.error(error)
  process.exit(65) // EX_DATAERR: it isn't an image we can read
}

const header = versions.map(({ width, height, bytes }) => ({ width, height, length: bytes.length }))
await Bun.write(Bun.stdout, new Blob([JSON.stringify(header), '\n', ...versions.map(({ bytes }) => new Uint8Array(bytes))]))

export {}
