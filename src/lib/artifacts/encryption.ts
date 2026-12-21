// Shared by the browser (originals) and the server (text views and migrations).
export const ENVELOPE_BYTES = 12 + 16 // AES-GCM IV and authentication tag

export async function encryptFile(bytes: ArrayBuffer, key: Uint8Array<ArrayBuffer>) {
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const aes = await crypto.subtle.importKey('raw', key, 'AES-GCM', false, ['encrypt'])
  const ciphertext = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, aes, bytes)
  return new Blob([iv, ciphertext], { type: 'application/octet-stream' })
}
