import 'server-only';
import { hkdfSync, randomBytes } from 'node:crypto';
import { UTApi, UTFile } from 'uploadthing/server';
import { ArtifactError, MAX_FILE_BYTES, MAX_MARKDOWN_BYTES } from './shared';
import { encryptFile, ENVELOPE_BYTES } from './encryption';

type Kind = 'original' | 'markdown';

function uploadthing() {
  if (!process.env.UPLOADTHING_TOKEN) throw new ArtifactError('File uploads are not configured.');
  return new UTApi({ token: process.env.UPLOADTHING_TOKEN });
}

function objectKey(ownerId: string, kind: Kind, salt: string) {
  const master = process.env.ARTIFACT_ENCRYPTION_KEY;
  if (!master || !/^[a-f\d]{64}$/i.test(master)) throw new Error('Missing or invalid artifact encryption key.');
  return new Uint8Array(hkdfSync('sha256', Buffer.from(master, 'hex'), Buffer.from(salt, 'hex'), `berthwise:v1:${kind}:${ownerId}`, 32));
}

/** A client can only obtain a fresh key, never choose a stored object's salt. */
export function newObjectKey(ownerId: string, kind: Kind) {
  const salt = randomBytes(16).toString('hex');
  return { salt, key: objectKey(ownerId, kind, salt) };
}

export function encryptedRef(salt: string, storageKey: string) {
  return `v1:${salt}:${storageKey}`;
}

const ENCRYPTED = /^v1:([a-f0-9]{32}):([^:]+)$/;
export const isEncrypted = (ref: string) => ENCRYPTED.test(ref);

/** Bounded reads, including when the upstream omits Content-Length. */
async function download(key: string, limit: number) {
  const { ufsUrl } = await uploadthing().generateSignedURL(key, { expiresIn: 60 });
  const response = await fetch(ufsUrl, { cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(30_000) });
  if (!response.ok || !response.body) throw new ArtifactError('Could not read the stored file. Please retry.');
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > limit) throw new ArtifactError('Stored file exceeds the supported size.');
      chunks.push(value);
    }
  } finally { await reader.cancel().catch(() => undefined); }
  return new Uint8Array(Buffer.concat(chunks, size));
}

export async function readStoredFile(ownerId: string, ref: string, kind: Kind) {
  const match = ENCRYPTED.exec(ref);
  if (!match) throw new ArtifactError('File encryption migration required.');
  const limit = kind === 'original' ? MAX_FILE_BYTES : MAX_MARKDOWN_BYTES;
  const data = await download(match[2], limit + ENVELOPE_BYTES);
  const key = await crypto.subtle.importKey('raw', objectKey(ownerId, kind, match[1]), 'AES-GCM', false, ['decrypt']);
  return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: data.subarray(0, 12) }, key, data.subarray(12)));
}

export async function readStoredMarkdown(ownerId: string, ref: string) {
  return new TextDecoder('utf-8', { fatal: true }).decode(await readStoredFile(ownerId, ref, 'markdown'));
}

export async function storeEncrypted(ownerId: string, kind: Kind, bytes: ArrayBuffer) {
  const { salt, key } = newObjectKey(ownerId, kind);
  const blob = await encryptFile(bytes, key);
  const result = await uploadthing().uploadFiles(new UTFile([blob], `${salt}.bin`, { type: blob.type }));
  if (result.error || !result.data) throw new ArtifactError('Could not save the encrypted file. Please retry.');
  return encryptedRef(salt, result.data.key);
}

export async function migrateObject(ownerId: string, kind: Kind, legacyKey: string) {
  const bytes = await download(legacyKey, kind === 'original' ? MAX_FILE_BYTES : MAX_MARKDOWN_BYTES);
  const ref = await storeEncrypted(ownerId, kind, bytes.buffer);
  const copy = await readStoredFile(ownerId, ref, kind);
  if (!Buffer.from(bytes).equals(copy)) throw new Error('Encrypted copy verification failed.');
  return ref;
}

export async function deleteStoredFiles(keys: string[]) {
  if (!keys.length) return;
  const result = await uploadthing().deleteFiles([...new Set(keys.map(ref => ENCRYPTED.exec(ref)?.[2] ?? ref))]);
  if (!result.success) throw new ArtifactError('Could not delete the stored files. Please retry deletion.');
}
