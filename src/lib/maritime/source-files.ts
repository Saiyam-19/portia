import 'server-only'
import { createReadStream } from 'node:fs'
import { readdir, stat } from 'node:fs/promises'
import path from 'node:path'
import { Readable } from 'node:stream'

const ROOT = path.join(process.cwd(), 'data', 'ports')
const TYPES: Record<string, string> = { '.md': 'text/markdown; charset=utf-8', '.pdf': 'application/pdf', '.jpg': 'image/jpeg', '.png': 'image/png' }

export type SourceFile = { path: string; size: number }

/** Every port document on disk: the originals, their Markdown transcriptions and the images taken from them. */
export async function sourceFiles(): Promise<SourceFile[]> {
  const entries = await readdir(ROOT, { recursive: true, withFileTypes: true })
  const files = entries.filter(entry => entry.isFile() && path.extname(entry.name) in TYPES)
  return Promise.all(files.map(async entry => {
    const file = path.join(entry.parentPath, entry.name)
    return { path: path.relative(ROOT, file).split(path.sep).join('/'), size: (await stat(file)).size }
  }))
}

/** One document's bytes, streamed. Null unless `name` is exactly a listed file, so no path can lead elsewhere. */
export async function readSourceFile(name: string) {
  const file = (await sourceFiles()).find(item => item.path === name)
  if (!file) return null
  return { ...file, type: TYPES[path.extname(name)], stream: Readable.toWeb(createReadStream(path.join(ROOT, name))) as ReadableStream<Uint8Array> }
}
