import { createUploadthing, type FileRouter } from 'uploadthing/next';
import { UploadThingError, UTFiles } from 'uploadthing/server';
import { z } from 'zod';
import { api } from '../../../../convex/_generated/api';
import type { Id } from '../../../../convex/_generated/dataModel';
import { authHelpers } from '@/lib/auth/server';
import { trustedOrigin } from '@/lib/auth/origin';
import { artifactServer, processArtifact } from '@/lib/artifacts/server';
import { uploadError } from '@/lib/artifacts/shared';
import { ENVELOPE_BYTES } from '@/lib/artifacts/encryption';
import { deleteStoredFiles, encryptedRef } from '@/lib/artifacts/storage';

const f = createUploadthing();
export const fileRouter = {
  // The provider accepts power-of-two caps. Middleware enforces 16 MiB plus the GCM envelope.
  artifactUploader: f({ blob: { maxFileSize: '32MB', maxFileCount: 4 } }, { awaitServerData: true })
    .input(z.object({
      artifactId: z.string().optional(),
      originals: z.array(z.object({
        salt: z.string().regex(/^[a-f0-9]{32}$/), name: z.string().max(180), size: z.number().int(), mimeType: z.string().max(200),
      })).min(1).max(4),
    }))
    .middleware(async ({ req, input, files }) => {
      if (!trustedOrigin(req)) throw new UploadThingError('Forbidden');
      if (input.artifactId && files.length !== 1) throw new UploadThingError('Replace one file at a time.');
      const originals = files.map(file => {
        const original = input.originals.find(item => file.name === `${item.salt}.bin`);
        if (!original || file.size !== original.size + ENVELOPE_BYTES) throw new UploadThingError('Invalid encrypted file.');
        const error = uploadError(original);
        if (error) throw new UploadThingError(error);
        return original;
      });
      const target = await authHelpers().fetchAuthQuery(api.artifacts.uploadTarget, input.artifactId ? { artifactId: input.artifactId as Id<'artifacts'> } : {});
      const targets = target.artifactId ? [{ artifactId: target.artifactId, expectedRevision: target.expectedRevision }] : await authHelpers().fetchAuthMutation(api.artifacts.reserveUploads, { files: originals.map(({ name, mimeType, size }) => ({ name, mimeType, size })) });
      // UploadThing customIds are unique per object; replacing an artifact must not reuse the original's.
      const slots = targets.map((slot, index) => ({ ...slot, original: originals[index], uploadId: crypto.randomUUID() }));
      return { ownerId: target.ownerId, slots, [UTFiles]: files.map((file, index) => ({ ...file, customId: slots[index].uploadId })) };
    })
    .onUploadComplete(async ({ metadata, file }) => {
      const { client, secret } = artifactServer();
      const target = metadata.slots.find(slot => slot.uploadId === file.customId);
      if (!target) throw new UploadThingError('The upload does not belong to this request.');
      const result = await client.mutation(api.artifacts.registerUpload, {
        secret, ownerId: metadata.ownerId, artifactId: target.artifactId, expectedRevision: target.expectedRevision,
        name: target.original.name, mimeType: target.original.mimeType, size: target.original.size,
        fileKey: encryptedRef(target.original.salt, file.key),
      });
      if (!result) {
        await deleteStoredFiles([file.key]);
        throw new UploadThingError('The file was changed or deleted during upload. Please try again.');
      }
      if (result.started) await processArtifact(result.id, metadata.ownerId, result.revision);
      const saved = await client.query(api.artifacts.forServer, { secret, artifactId: result.id, ownerId: metadata.ownerId });
      return { id: saved._id as string, name: saved.name, mimeType: saved.mimeType, size: saved.size, revision: saved.revision, status: saved.status, error: saved.error ?? null };
    }),
} satisfies FileRouter;
export type UploadRouter = typeof fileRouter;
