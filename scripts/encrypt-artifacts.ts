// bun --conditions=react-server scripts/encrypt-artifacts.ts [--apply]
import type { FunctionReturnType } from 'convex/server'
import { ConvexHttpClient } from 'convex/browser'
import { api } from '../convex/_generated/api'
import { serverConfig } from '../src/lib/config'
import { deleteStoredFiles, isEncrypted, migrateObject, readStoredFile } from '../src/lib/artifacts/storage'

const { convexUrl, serverSecret: secret } = serverConfig()
const client = new ConvexHttpClient(convexUrl)
const apply = process.argv.includes('--apply')
let cursor: string | null = null
let pending = 0, migrated = 0, skipped = 0
console.log(apply ? 'Encrypting on' : 'Checking', new URL(convexUrl).hostname)
do {
  const page: FunctionReturnType<typeof api.artifacts.migrationPage> = await client.query(api.artifacts.migrationPage, { secret, cursor })
  for (const { id: artifactId, ownerId } of page.files) {
    const target = { secret, artifactId, ownerId }
    const file = await client.query(api.artifacts.forServer, target)
    if (!file.fileKey) continue
    if (file.fallback || !['ready', 'error'].includes(file.status)) { skipped++; continue }
    const legacy = !isEncrypted(file.fileKey) || (file.markdownKey && !isEncrypted(file.markdownKey))
    if (!legacy && !file.retiredKeys?.length) continue
    pending++
    if (!apply) continue
    if (legacy) {
      const original = isEncrypted(file.fileKey) ? file.fileKey : await migrateObject(ownerId, 'original', file.fileKey)
      const markdown = file.markdownKey && !isEncrypted(file.markdownKey)
        ? await migrateObject(ownerId, 'markdown', file.markdownKey) : file.markdownKey
      const saved = await client.mutation(api.artifacts.replaceLegacyKeys, {
        ...target, revision: file.revision, oldOriginal: file.fileKey, oldMarkdown: file.markdownKey, original, markdown,
      })
      if (!saved) { skipped++; continue }
    }
    const current = await client.query(api.artifacts.forServer, target)
    if (current.revision !== file.revision) { skipped++; continue }
    // Re-open using the persisted references before revoking the old links.
    await readStoredFile(ownerId, current.fileKey, 'original')
    if (current.markdownKey) await readStoredFile(ownerId, current.markdownKey, 'markdown')
    const keys = current.retiredKeys ?? []
    await deleteStoredFiles(keys)
    await client.mutation(api.artifacts.cleanedUp, { ...target, keys })
    migrated++
    console.log('Verified and retired old objects for', migrated, 'files')
  }
  cursor = page.next
} while (cursor)
console.log({ pending, migrated, skipped })
if (skipped) process.exitCode = 1
