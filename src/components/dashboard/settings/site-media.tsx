'use client'

import { useEffect, useRef, useState } from 'react'
import { useMutation, useQuery } from 'convex/react'
import type { FunctionReturnType } from 'convex/server'
import { ConvexError } from 'convex/values'
import { ImagePlus, Images, Trash2, Upload } from 'lucide-react'
import { api } from '../../../../convex/_generated/api'
import { Button, Spinner } from '@/components/berthwise/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { DEFAULT_CONTENT, imagesIn, type SiteImage } from '@/lib/site/content'
import { SITE_PARTS } from '@/lib/site/sections'
import { cn } from '@/lib/utils'
import { errorText, FormError, Modal } from './parts'

const TYPES = ['image/jpeg', 'image/png', 'image/webp']
const MAX_SIZE = 20 * 1024 * 1024
const BUILT_IN = imagesIn(DEFAULT_CONTENT)

type Item = FunctionReturnType<typeof api.site.media>[number]

const problem = (message: string) => new ConvexError({ message })
const bytes = (size: number) => size < 1024 * 1024 ? `${Math.max(1, Math.round(size / 1024))} KB` : `${(size / 1024 / 1024).toFixed(1)} MB`

/** Sends an image to storage, has the server optimise it, and gives back the version the landing page uses. */
function useUpload() {
  const uploadUrl = useMutation(api.site.uploadUrl)
  return async (file: File) => {
    if (!TYPES.includes(file.type)) throw problem(`${file.name} can’t be used. Choose a JPEG, PNG or WebP image.`)
    if (file.size > MAX_SIZE) throw problem(`${file.name} is over 20 MB. Choose a smaller one.`)
    const stored = await fetch(await uploadUrl({}), { method: 'POST', headers: { 'content-type': file.type }, body: file })
    if (!stored.ok) throw problem(`${file.name} didn’t upload. Try again.`)
    const { storageId } = await stored.json() as { storageId: string }
    const response = await fetch('/api/site-media', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ file: storageId, name: file.name }) })
    const result = await response.json() as SiteImage | { error: string }
    if ('error' in result) throw problem(result.error)
    return result
  }
}

/** An upload button that shows its progress. `onDone` is always the latest one, as an upload can outlast a few edits. */
export function UploadButton({ label, multiple, onDone, onError }: { label: string; multiple?: boolean; onDone?: (image: SiteImage) => void; onError: (message: string) => void }) {
  const upload = useUpload()
  const input = useRef<HTMLInputElement>(null)
  const done = useRef(onDone)
  const [busy, setBusy] = useState(false)
  useEffect(() => { done.current = onDone })
  const send = async (files: File[]) => {
    setBusy(true); onError('')
    try {
      for (const file of files) {
        // On its own line: `onDone?.(await …)` would skip the upload when there is no `onDone`.
        const image = await upload(file)
        done.current?.(image)
      }
    } catch (cause) { onError(errorText(cause)) }
    finally { setBusy(false) }
  }
  return <>
    <Button size="sm" leading={<Upload />} loading={busy} onClick={() => input.current?.click()}>{busy ? 'Optimising…' : label}</Button>
    <input ref={input} type="file" hidden multiple={multiple} accept={TYPES.join()} onChange={event => { const files = [...event.target.files ?? []]; event.target.value = ''; if (files.length) void send(files) }} />
  </>
}

function Thumbnail({ image, className }: { image: SiteImage; className?: string }) {
  // Already optimised, and shown small; next/image would only re-encode it.
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={image.src} srcSet={image.srcSet} sizes="200px" alt="" loading="lazy" className={cn('size-full bg-inset', image.width === image.height ? 'object-contain p-2' : 'object-cover', className)} />
}

export function ImageField({ label, value, onChange }: { label: string; value: SiteImage; onChange: (image: SiteImage) => void }) {
  const [choosing, setChoosing] = useState(false)
  const [error, setError] = useState('')
  return <div role="group" aria-label={label}>
    <p className="mb-1.5 text-[12.5px] text-ink-2">{label}</p>
    <div className="flex flex-wrap items-center gap-3">
      <div className="h-16 w-24 shrink-0 overflow-hidden rounded-control shadow-hairline"><Thumbnail image={value} /></div>
      <div className="flex flex-wrap gap-1.5">
        <UploadButton label="Upload" onDone={onChange} onError={setError} />
        <Button size="sm" variant="ghost" leading={<Images />} onClick={() => setChoosing(true)}>Choose</Button>
      </div>
    </div>
    {error && <div className="mt-2"><FormError>{error}</FormError></div>}
    <Modal open={choosing} onOpenChange={setChoosing} title="Choose an image"><Choices current={value} onPick={image => { onChange(image); setChoosing(false) }} /></Modal>
  </div>
}

function Choices({ current, onPick }: { current: SiteImage; onPick: (image: SiteImage) => void }) {
  const media = useQuery(api.site.media, {})
  if (!media) return <Loading />
  const groups = [{ title: 'Uploaded', images: media.map(({ image, name }) => ({ image, name })) }, { title: 'Original', images: BUILT_IN.map(image => ({ image, name: image.src.split('/').at(-1)! })) }]
  return <div className="mt-4 flex flex-col gap-4">{groups.map(({ title, images }) => images.length > 0 && <section key={title} aria-label={title}>
    <h4 className="mb-2 text-[12px] text-ink-3">{title}</h4>
    <ul className="grid grid-cols-3 gap-2">{images.map(({ image, name }) => <li key={image.src}>
      <button type="button" aria-label={name} title={name} aria-pressed={image.src === current.src} onClick={() => onPick(image)}
        className="block aspect-[4/3] w-full overflow-hidden rounded-control shadow-hairline transition-shadow hover:ring-2 hover:ring-line-strong aria-pressed:ring-2 aria-pressed:ring-accent"><Thumbnail image={image} /></button>
    </li>)}</ul>
  </section>)}</div>
}

const Loading = () => <div role="status" aria-label="Loading" className="grid h-24 place-items-center text-ink-3"><Spinner className="size-4" /></div>

/** Every uploaded image, whether or not the page uses it. */
export function MediaLibrary() {
  const media = useQuery(api.site.media, {})
  const [removing, setRemoving] = useState<Item | null>(null)
  return <div>
    {!media ? <Loading /> : !media.length ? <div className="grid place-items-center gap-2 rounded-xl px-6 py-12 text-center text-ink-3 shadow-hairline"><ImagePlus aria-hidden className="size-5" /><p className="text-[12.5px]">No uploads yet. JPEG, PNG and WebP images up to 20 MB work.</p></div>
      : <ul className="grid grid-cols-[repeat(auto-fill,minmax(11rem,1fr))] gap-3">{media.map(item => <li key={item.id} className="relative overflow-hidden rounded-xl bg-surface/60 shadow-hairline">
        <Tooltip>
          <TooltipTrigger asChild>
            <div tabIndex={0} role="group" aria-label={item.name} className="rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-inset">
              <div className="aspect-[4/3]"><Thumbnail image={item.image} /></div>
              {/* A span: the app's text wrapping for paragraphs would undo `truncate`. */}
              <span className={cn('block truncate px-3 py-2.5 text-[12.5px] leading-5 font-medium text-ink', !item.usedIn.length && 'pe-10')}>{item.name}</span>
            </div>
          </TooltipTrigger>
          <TooltipContent side="bottom" sideOffset={6} className="app-root block bg-(--tooltip-bg) px-2.5 text-[11.5px]! leading-[18px]! text-(--tooltip-fg)! shadow-overlay [&_svg]:hidden!">
            <span className="block font-medium break-all">{item.name}</span>
            <span className="block">{item.image.width} × {item.image.height}</span>
            <span className="block">{bytes(item.originalSize)} → {bytes(item.size)}</span>
            <span className="block">{item.usedIn.length ? `Used in ${item.usedIn.map(part => SITE_PARTS[part].title).join(', ')}` : 'Not used'}</span>
          </TooltipContent>
        </Tooltip>
        {!item.usedIn.length && <Button variant="ghost" size="icon-xs" aria-label={`Delete ${item.name}`} className="absolute end-2 bottom-2" onClick={() => setRemoving(item)}><Trash2 /></Button>}
      </li>)}</ul>}
    <RemoveImage item={removing} onClose={() => setRemoving(null)} />
  </div>
}

function RemoveImage({ item, onClose }: { item: Item | null; onClose: () => void }) {
  const remove = useMutation(api.site.removeMedia)
  const [last, setLast] = useState(item)
  const [error, setError] = useState('')
  if (item && item !== last) { setLast(item); setError('') }
  return <Modal open={item !== null} onOpenChange={open => { if (!open) onClose() }} title={`Delete “${last?.name}”?`} description="It can’t be recovered. You can upload it again.">
    <div className="mt-4 flex flex-col gap-3">
      <FormError>{error}</FormError>
      <div className="flex justify-end gap-2"><Button size="sm" onClick={onClose}>Cancel</Button><Button size="sm" variant="destructive" onClick={async () => {
        if (!last) return
        try { await remove({ mediaId: last.id }); onClose() } catch (cause) { setError(errorText(cause)) }
      }}>Delete</Button></div>
    </div>
  </Modal>
}
