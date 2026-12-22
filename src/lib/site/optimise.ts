import 'server-only'
import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import path from 'node:path'
import { buffer, text } from 'node:stream/consumers'

/** Bun's own binary, from the optional dependency that puts it on the deployed server; `bun` on the PATH elsewhere. */
const BINARY = path.join(process.cwd(), 'node_modules', '@oven', 'bun-linux-x64', 'bin', 'bun')
const SCRIPT = path.join(process.cwd(), 'src', 'lib', 'site', 'optimise.bun.ts')
const TIMEOUT = 45_000

export type Version = { width: number; height: number; bytes: Uint8Array<ArrayBuffer> }

/** WebP copies of an image at each width the landing page needs, narrowest first. Null if it can't be read as one. */
export async function optimise(image: Uint8Array): Promise<Version[] | null> {
  // The image comes from a browser, so its decoder gets none of the server's secrets.
  const env = { NODE_ENV: process.env.NODE_ENV, PATH: process.env.PATH, HOME: '/tmp', TMPDIR: '/tmp' }
  const bun = spawn(existsSync(BINARY) ? BINARY : 'bun', ['--no-env-file', SCRIPT], { env, timeout: TIMEOUT, stdio: ['pipe', 'pipe', 'pipe'] })
  const ended = new Promise<number | null>((resolve, reject) => bun.on('error', reject).on('close', resolve))
  bun.stdin.on('error', () => {}) // it may stop reading early; the exit code says why
  bun.stdin.end(image)
  const [code, output, errors] = await Promise.all([ended, buffer(bun.stdout), text(bun.stderr)])
  if (code === 65) return null
  if (code !== 0) throw new Error(`Image optimiser stopped (${code}): ${errors.slice(0, 500)}`)

  const split = output.indexOf('\n')
  let at = split + 1
  const header = JSON.parse(output.subarray(0, split).toString()) as { width: number; height: number; length: number }[]
  return header.map(({ width, height, length }) => ({ width, height, bytes: new Uint8Array(output.subarray(at, at += length)) }))
}
