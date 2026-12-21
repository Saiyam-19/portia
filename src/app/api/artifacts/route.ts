import { api } from '../../../../convex/_generated/api'
import { authHelpers } from '@/lib/auth/server'
import { errorResponse, guard, json } from '@/lib/chat/http'
import { newObjectKey } from '@/lib/artifacts/storage'

/** Fresh, single-object encryption material for direct uploads. No file lookup. */
export async function POST(request: Request) {
  const rejected = guard(request, { mutation: true })
  if (rejected) return rejected
  try {
    const { ownerId } = await authHelpers().fetchAuthQuery(api.artifacts.uploadTarget, {})
    const { salt, key } = newObjectKey(ownerId, 'original')
    return json({ salt, key: Array.from(key) })
  } catch (error) { return errorResponse(error) }
}
