'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { useMutation, useQuery } from 'convex/react'
import type { FunctionReturnType } from 'convex/server'
import { PanelRightClose, PanelRightOpen, RotateCcw, Undo2 } from 'lucide-react'
import { publishSite } from '@/app/(app)/dashboard/actions'
import { api } from '../../../../convex/_generated/api'
import { Button, Spinner, Tooltip } from '@/components/berthwise/ui/button'
import { ScrollArea } from '@/components/berthwise/ui/scroll-area'
import { Select, SelectContent, SelectItem, SelectSeparator, SelectTrigger, SelectValue } from '@/components/ui/select'
import type { Permission } from '@/lib/permissions'
import { DEFAULT_CONTENT, SITE_SECTIONS, type SiteContent } from '@/lib/site/content'
import { SITE_PART_IDS, SITE_PARTS, type SitePart } from '@/lib/site/sections'
import { cn } from '@/lib/utils'
import { showSection } from './navigation'
import { errorText, FormError, HeaderActions, Modal, selectList, selectOption } from './parts'
import { errorsOf, FieldErrors, Fields } from './site-fields'
import { MediaLibrary, UploadButton } from './site-media'
import { SitePreview } from './site-preview'

type Saved = FunctionReturnType<typeof api.site.editor>
type Edits = { [K in SitePart]?: SiteContent[K] }

const SAVE_AFTER = 600
const isPart = (id: string | null): id is SitePart => SITE_PART_IDS.some(part => part === id)

export default function SiteSettings({ permissions }: { permissions: readonly Permission[] }) {
  const saved = useQuery(api.site.editor, {})
  if (!saved) return <div role="status" aria-label="Loading" className="grid h-full place-items-center text-ink-3"><Spinner className="size-4" /></div>
  return <SiteEditor saved={saved} canEdit={permissions.includes('site:edit')} canPublish={permissions.includes('site:publish')} />
}

/** The draft with this admin's unsaved typing over it, saved a moment after each change. */
function useDraft(saved: Saved) {
  const saveDraft = useMutation(api.site.saveDraft)
  const discardDraft = useMutation(api.site.discardDraft)
  const [edits, setEdits] = useState<Edits>({})
  const [error, setError] = useState('')
  const waiting = useRef(new Map<SitePart, { value: object; timer: ReturnType<typeof setTimeout> }>())

  const forget = useCallback((part: SitePart, value?: object) => setEdits(now => {
    if (value && now[part] !== value) return now // typed over since
    const { [part]: _, ...rest } = now
    return rest
  }), [])

  const save = useCallback(async (part: SitePart) => {
    const change = waiting.current.get(part)
    if (!change) return
    clearTimeout(change.timer)
    waiting.current.delete(part)
    // What isn't valid yet stays on screen, marked, until it is.
    if (!SITE_SECTIONS[part].safeParse(change.value).success) return
    try { await saveDraft({ section: part, value: JSON.stringify(change.value) }); forget(part, change.value); setError('') }
    catch (cause) { setError(errorText(cause)) }
  }, [saveDraft, forget])

  const saveAll = useCallback(() => Promise.all([...waiting.current.keys()].map(save)), [save])
  useEffect(() => () => void saveAll(), [saveAll])

  const change = (part: SitePart, value: object) => {
    clearTimeout(waiting.current.get(part)?.timer)
    waiting.current.set(part, { value, timer: setTimeout(() => void save(part), SAVE_AFTER) })
    setEdits(now => ({ ...now, [part]: value }))
  }
  const discard = async (part: SitePart) => {
    clearTimeout(waiting.current.get(part)?.timer)
    waiting.current.delete(part)
    try { await discardDraft({ section: part }); forget(part); setError('') } catch (cause) { setError(errorText(cause)) }
  }

  const content = useMemo<SiteContent>(() => ({ ...saved.draft, ...edits }), [saved.draft, edits])
  const invalid = SITE_PART_IDS.filter(part => edits[part] && !SITE_SECTIONS[part].safeParse(edits[part]).success)
  // An edit is dropped once it is in the saved draft, so any left over are still on their way.
  const saving = Object.keys(edits).length > 0
  return { content, edits, invalid, saving, error, change, discard, saveAll }
}

function SiteEditor({ saved, canEdit, canPublish }: { saved: Saved; canEdit: boolean; canPublish: boolean }) {
  const { content, edits, invalid, saving, error, change, discard, saveAll } = useDraft(saved)
  const at = useSearchParams().get('at')
  const library = at === 'media' && canEdit
  // The library has no place on the page, so the preview stays where it was.
  const [part, setPart] = useState<SitePart>('hero')
  if (isPart(at) && at !== part) setPart(at)
  const [preview, setPreview] = useState(() => window.matchMedia('(min-width: 1024px)').matches)
  const [publishing, setPublishing] = useState(false)
  const [uploadError, setUploadError] = useState('')
  const problem = (library && uploadError) || error
  const pending = SITE_PART_IDS.filter(id => edits[id] ?? saved.changed.includes(id))
  const errors = errorsOf(SITE_SECTIONS[part].safeParse(content[part]).error)
  const Collapse = preview ? PanelRightClose : PanelRightOpen

  return <div className="flex h-full">
    <HeaderActions>
      <p role="status" className="hidden text-[12.5px] text-ink-3 sm:block">{invalid.length ? 'Not saved: fix the marked fields' : error ? 'Not saved' : saving ? 'Saving…' : pending.length ? 'Draft saved' : 'Everything is live'}</p>
      {canPublish && <Button size="sm" variant="primary" disabled={!pending.length || invalid.length > 0} onClick={() => setPublishing(true)}>Publish</Button>}
      <Tooltip label={preview ? 'Hide preview' : 'Show preview'} side="bottom" align="end"><Button variant="ghost" size="icon-sm" aria-label="Preview" aria-pressed={preview} onClick={() => setPreview(!preview)}><Collapse /></Button></Tooltip>
    </HeaderActions>

    <div className={cn('min-w-0 flex-1', preview && 'max-lg:hidden lg:max-w-[26rem] xl:max-w-[30rem]')}>
      <ScrollArea className="h-full"><div className="mx-auto max-w-2xl px-5 pt-5 pb-12">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
          <Select value={library ? 'media' : part} onValueChange={id => showSection('site', id)}>
            <SelectTrigger aria-label="Section to edit" className="min-w-44 text-[13px] font-medium"><SelectValue /></SelectTrigger>
            <SelectContent position="popper" align="start" className={selectList}>
              {SITE_PART_IDS.map(id => <SelectItem className={selectOption} key={id} value={id}>
                {SITE_PARTS[id].title}
                {pending.includes(id) && <><span aria-hidden className="size-1.5 rounded-full bg-accent" /><span className="sr-only">(changed)</span></>}
              </SelectItem>)}
              {canEdit && <><SelectSeparator /><SelectItem className={selectOption} value="media">Image library</SelectItem></>}
            </SelectContent>
          </Select>
          {library ? <UploadButton label="Upload" multiple onError={setUploadError} /> : canEdit && <div className="flex gap-1">
            {pending.includes(part) && <Button size="xs" variant="ghost" leading={<Undo2 />} onClick={() => void discard(part)}>Discard changes</Button>}
            {(edits[part] ?? saved.customised.includes(part)) && <Button size="xs" variant="ghost" leading={<RotateCcw />} onClick={() => change(part, DEFAULT_CONTENT[part])}>Use original</Button>}
          </div>}
        </div>
        {problem && <div className="mb-4"><FormError>{problem}</FormError></div>}
        {library ? <MediaLibrary /> : <>
          <FieldErrors value={errors}>
            <fieldset key={part} aria-label={SITE_PARTS[part].title} disabled={!canEdit} className="min-w-0">
              <Fields schema={SITE_SECTIONS[part]} value={content[part]} onChange={value => change(part, value as object)} />
            </fieldset>
          </FieldErrors>
          <p className="mt-6 text-[12px] leading-[18px] text-ink-3">{canEdit ? 'In the larger boxes, Enter starts a new line and *asterisks* make italics.' : 'Your role can publish changes but not make them.'}</p>
        </>}
      </div></ScrollArea>
    </div>
    {preview && <div className="min-w-0 flex-1 border-line lg:border-s"><SitePreview content={content} part={part} /></div>}

    <PublishDialog open={publishing} onOpenChange={setPublishing} parts={pending} publish={async () => { await saveAll(); await publishSite() }} />
  </div>
}

function PublishDialog({ open, onOpenChange, parts, publish }: { open: boolean; onOpenChange: (open: boolean) => void; parts: SitePart[]; publish: () => Promise<void> }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [shown, setShown] = useState(parts)
  // Publishing empties the list; keep what it said while the dialog closes.
  if (open && !busy && parts.length && parts.join() !== shown.join()) setShown(parts)
  return <Modal open={open} onOpenChange={onOpenChange} title="Publish to the landing page?" description={`Visitors will see the changes to: ${shown.map(part => SITE_PARTS[part].title).join(', ')}.`}>
    <div className="mt-4 flex flex-col gap-3">
      <FormError>{error}</FormError>
      <div className="flex justify-end gap-2"><Button size="sm" onClick={() => onOpenChange(false)}>Cancel</Button><Button size="sm" variant="primary" loading={busy} onClick={async () => {
        setBusy(true); setError('')
        try { await publish(); onOpenChange(false) } catch { setError('Publishing didn’t finish. Check the page, then try again.') } finally { setBusy(false) }
      }}>Publish</Button></div>
    </div>
  </Modal>
}
