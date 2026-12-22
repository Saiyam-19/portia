import { getCurrentUser } from '@/lib/auth/server'
import { errorResponse, guard, json } from '@/lib/chat/http'
import { readSourceFile, sourceFiles } from '@/lib/maritime/source-files'

/** The port documents behind Settings > Source Files: the list, or one file. Read-only by design. */
export async function GET(request: Request, context: { params: Promise<{ path?: string[] }> }) {
  const rejected = guard(request, { mutation: false })
  if (rejected) return rejected
  try {
    if (!(await getCurrentUser())?.permissions.includes('sources:view')) return json({ error: 'Not found' }, 404)
    const { path } = await context.params
    if (!path) return json(await sourceFiles())
    const file = await readSourceFile(path.join('/'))
    if (!file) return json({ error: 'Not found' }, 404)
    return new Response(file.stream, { headers: {
      'content-type': file.type, 'content-length': String(file.size), 'content-disposition': 'inline',
      'cache-control': 'private, no-store', 'x-content-type-options': 'nosniff', 'cross-origin-resource-policy': 'same-origin',
    } })
  } catch (error) { return errorResponse(error) }
}
