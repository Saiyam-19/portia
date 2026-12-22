import { z } from 'zod'
import { authHelpers } from '@/lib/auth/server'
import { errorResponse, guard, json } from '@/lib/chat/http'
import { serverConfig } from '@/lib/config'
import { optimise } from '@/lib/site/optimise'
import { api } from '../../../../convex/_generated/api'
import type { Id } from '../../../../convex/_generated/dataModel'

export const maxDuration = 60

const Body = z.object({ file: z.string().min(1).max(100), name: z.string().min(1).max(300) })

/** Turns an image an admin just uploaded to Convex into the optimised versions the landing page uses. */
export async function POST(request: Request) {
  const rejected = guard(request, { mutation: true })
  if (rejected) return rejected
  const body = Body.safeParse(await request.json().catch(() => null))
  if (!body.success) return json({ error: 'Choose an image to upload.' }, 400)

  const { fetchAuthQuery, fetchAuthMutation } = authHelpers()
  const { serverSecret: secret } = serverConfig()
  const file = body.data.file as Id<'_storage'>
  const versions: { file: Id<'_storage'>; width: number; height: number }[] = []
  const drop = (files: Id<'_storage'>[]) => fetchAuthMutation(api.site.dropUpload, { secret, files }).catch(error => console.error('[site] upload left behind', error))
  try {
    const original = new Uint8Array(await (await fetched(await fetchAuthQuery(api.site.original, { file }))).arrayBuffer())
    const optimised = await optimise(original)
    if (!optimised) return json({ error: 'That file can’t be used. Choose a JPEG, PNG or WebP image.' }, 400)
    for (const { width, height, bytes } of optimised) {
      const url = await fetchAuthMutation(api.site.uploadUrl, {})
      const stored = await fetched(url, { method: 'POST', headers: { 'content-type': 'image/webp' }, body: bytes })
      versions.push({ file: (await stored.json() as { storageId: Id<'_storage'> }).storageId, width, height })
    }
    return json(await fetchAuthMutation(api.site.addMedia, { secret, name: body.data.name, versions, originalSize: original.length }))
  } catch (error) {
    await drop(versions.map(version => version.file))
    return errorResponse(error)
  } finally { await drop([file]) }
}

async function fetched(url: string, init?: RequestInit) {
  const response = await fetch(url, { ...init, cache: 'no-store' })
  if (!response.ok) throw new Error(`Storage answered ${response.status}`)
  return response
}
