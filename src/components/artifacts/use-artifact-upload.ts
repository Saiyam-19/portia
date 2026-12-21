'use client'

import { useRef, useState } from 'react'
import { encryptFile } from '@/lib/artifacts/encryption'
import { useUploadThing } from '@/lib/artifacts/upload'
import { MAX_TURN_ATTACHMENTS, uploadError, type ArtifactRef } from '@/lib/artifacts/shared'

async function prepare(file: File) {
  const response = await fetch('/api/artifacts', { method: 'POST', cache: 'no-store' })
  if (!response.ok) throw new Error('Could not start secure upload. Check your session and retry.')
  const { salt, key }: { salt: string; key: number[] } = await response.json()
  const blob = await encryptFile(await file.arrayBuffer(), new Uint8Array(key))
  return {
    encrypted: new File([blob], `${salt}.bin`, { type: blob.type }),
    original: { name: file.name, size: file.size, mimeType: file.type, salt },
  }
}

export function useArtifactUpload() {
  const [error, setError] = useState('')
  const [progress, setProgress] = useState(0)
  const inFlight = useRef(false)
  const [busy, setBusy] = useState(false)
  const { startUpload } = useUploadThing('artifactUploader', {
    onUploadProgress: setProgress,
    onUploadError: error => setError(error.message || 'Upload failed. Try again.'),
  })
  const upload = async (files: File[], artifactId?: string): Promise<ArtifactRef[]> => {
    if (inFlight.current) return []
    setError(''); setProgress(0)
    if (!files.length) return []
    const invalid = files.length > MAX_TURN_ATTACHMENTS ? `Upload at most ${MAX_TURN_ATTACHMENTS} files at once.` : files.map(uploadError).find(Boolean)
    if (invalid) { setError(invalid); return [] }
    inFlight.current = true
    setBusy(true)
    try {
      const prepared = await Promise.all(files.map(prepare))
      const results = await startUpload(prepared.map(item => item.encrypted), {
        artifactId, originals: prepared.map(item => item.original),
      })
      const saved = results?.map(result => result.serverData) ?? []
      // A ready file can still carry an error: a failed replacement that kept the previous version.
      const failed = saved.find(file => file.status !== 'ready' || file.error)
      if (failed) setError(failed.error ?? 'Uploaded, but the text view is not ready. Retry from Artifacts.')
      return saved.filter(file => file.status === 'ready').map(({ id, name, mimeType, size, revision }) => ({ id, name, mimeType, size, revision }))
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Upload failed. Try again.')
      return []
    } finally { inFlight.current = false; setBusy(false) }
  }
  return { upload, busy, progress, error, setError }
}
