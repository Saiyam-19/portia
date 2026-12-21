import { api } from '../../../../../convex/_generated/api';
import { authHelpers } from '@/lib/auth/server';
import { errorResponse, guard, json } from '@/lib/chat/http';
import { artifactServer, processArtifact } from '@/lib/artifacts/server';
import { deleteStoredFiles, readStoredMarkdown, readStoredFile } from '@/lib/artifacts/storage';

export const runtime = 'nodejs';
export const maxDuration = 300;
type Context = { params: Promise<{ id: string }> };

export async function GET(request: Request, context: Context) {
  const rejected = guard(request, { mutation: false });
  if (rejected) return rejected;
  try {
    const { id } = await context.params;
    const target = await authHelpers().fetchAuthQuery(api.artifacts.get, { artifactId: id });
    const { client, secret } = artifactServer();
    const file = await client.query(api.artifacts.forServer, { secret, ownerId: target.ownerId, artifactId: target.id });
    if (file.status === 'deleting') return json({ error: 'This file is being deleted.' }, 404);
    if (!file.fileKey) return json({ error: 'The upload has not finished. Replace the file from Artifacts if it was interrupted.' }, 409);
    if (new URL(request.url).searchParams.get('view') === 'markdown') {
      if (!file.markdownKey || file.status !== 'ready') return json({ error: file.error ?? 'This file is still processing.' }, 409);
      return new Response(await readStoredMarkdown(file.ownerId, file.markdownKey), { headers: { 'content-type': 'text/markdown; charset=utf-8', 'cache-control': 'private, no-store', 'x-content-type-options': 'nosniff' } });
    }
    const bytes = await readStoredFile(file.ownerId, file.fileKey, 'original');
    return new Response(bytes, { headers: {
      'content-type': 'application/octet-stream',
      'content-disposition': `attachment; filename*=UTF-8''${encodeURIComponent(file.name).replace(/['()*]/g, char => '%' + char.charCodeAt(0).toString(16))}`,
      'cache-control': 'private, no-store',
      'x-content-type-options': 'nosniff',
      'cross-origin-resource-policy': 'same-origin',
    } });
  } catch (error) { return errorResponse(error); }
}

export async function DELETE(request: Request, context: Context) {
  const rejected = guard(request, { mutation: true });
  if (rejected) return rejected;
  try {
    const target = await authHelpers().fetchAuthMutation(api.artifacts.beginDelete, { artifactId: (await context.params).id });
    const { client, secret } = artifactServer();
    const file = await client.query(api.artifacts.forServer, { secret, artifactId: target.artifactId, ownerId: target.ownerId });
    await deleteStoredFiles([...(file.retiredKeys ?? []), file.fileKey, file.markdownKey,
      file.fallback?.fileKey, file.fallback?.markdownKey].filter((key): key is string => !!key));
    await client.mutation(api.artifacts.finishDelete, { secret, artifactId: target.artifactId, ownerId: target.ownerId, revision: target.revision });
    return json({ deleted: true });
  } catch (error) { return errorResponse(error); }
}

export async function POST(request: Request, context: Context) {
  const rejected = guard(request, { mutation: true });
  if (rejected) return rejected;
  try {
    const target = await authHelpers().fetchAuthMutation(api.artifacts.retry, { artifactId: (await context.params).id });
    await processArtifact(target.artifactId, target.ownerId, target.revision);
    return json({ retried: true });
  } catch (error) { return errorResponse(error); }
}
