import { ConvexError } from 'convex/values';
import type { Doc, Id } from '../_generated/dataModel';
import type { MutationCtx, QueryCtx } from '../_generated/server';
import { hasServerSecret, portiaEnabled } from './gate';
import { fail } from './chat';
import { MAX_MOUNTED_FILES } from '../../src/lib/artifacts/shared';

export function requireArtifactServer(secret: string) {
  if (!portiaEnabled() || !hasServerSecret(secret)) throw new ConvexError({ code: 'FORBIDDEN', message: 'Server access denied.' });
}
export async function ownedArtifact(ctx: QueryCtx | MutationCtx, id: Id<'artifacts'>, ownerId: string) {
  const file = await ctx.db.get(id);
  if (!file || file.ownerId !== ownerId) fail('NOT_FOUND', 'File not found.');
  return file;
}
/** Route-supplied ids are untrusted strings: a malformed one is simply not found. */
export function artifactIdFrom(ctx: QueryCtx | MutationCtx, raw: string): Id<'artifacts'> {
  const id = ctx.db.normalizeId('artifacts', raw);
  if (!id) fail('NOT_FOUND', 'File not found.');
  return id;
}
export function artifactRef(file: Doc<'artifacts'>) {
  return { id: file._id as string, name: file.name, mimeType: file.mimeType, size: file.size, revision: file.revision };
}
export function artifactView(file: Doc<'artifacts'>) {
  return { ...artifactRef(file), status: file.status, hasOriginal: !!file.fileKey, error: file.error ?? null, createdAt: file.createdAt, updatedAt: file.updatedAt };
}
/**
 * The files a conversation mounts under /files: its owner's newest uploads, so the agent can read a document
 * that was never attached to that chat. Files attached in the conversation come first, so newer uploads never
 * crowd them out of the limit.
 */
export async function mountedArtifacts(ctx: QueryCtx | MutationCtx, ownerId: string, attachedIds: Id<'artifacts'>[] = []) {
  const recent = await ctx.db.query('artifacts').withIndex('by_owner_and_updated_at', q => q.eq('ownerId', ownerId)).order('desc').take(MAX_MOUNTED_FILES);
  const attached = await Promise.all(attachedIds.filter(id => !recent.some(file => file._id === id)).map(id => ctx.db.get(id)));
  return [...attached, ...recent]
    .filter((file): file is Doc<'artifacts'> => !!file && file.ownerId === ownerId && file.status === 'ready' && !!file.markdownKey)
    .slice(0, MAX_MOUNTED_FILES);
}
