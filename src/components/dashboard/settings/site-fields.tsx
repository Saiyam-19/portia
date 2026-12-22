'use client'

import { createContext, use, useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react'
import { z } from 'zod'
import { FIELD } from '@/components/auth/field'
import { Button } from '@/components/berthwise/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { DEFAULT_CONTENT, type SiteImage } from '@/lib/site/content'
import { cn } from '@/lib/utils'
import { selectList, selectOption } from './parts'
import { ImageField } from './site-media'

/** What src/lib/site/content.ts says about a field besides its type. */
type Meta = {
  title?: string; description?: string; placeholder?: string; input?: 'lines' | 'image'
  item?: string; min?: number; max?: number; labels?: Record<string, string>
}
type FieldProps = { schema: z.ZodType; value: unknown; onChange: (value: unknown) => void; path: string; label?: string }

const metaOf = (schema: z.ZodType) => (schema.meta() ?? {}) as Meta
const fieldsOf = (schema: z.ZodObject) => Object.entries(schema.shape as Record<string, z.ZodType>)
const isGroup = (schema: z.ZodType) => schema instanceof z.ZodObject && metaOf(schema).input !== 'image'
const isLine = (schema: z.ZodType) => schema instanceof z.ZodString && metaOf(schema).input !== 'lines'

/** Messages by field path, such as `cards.2.lead`. */
export const FieldErrors = createContext<Record<string, string>>({})

export const errorsOf = (error: z.ZodError | undefined) => Object.fromEntries((error?.issues ?? []).map(issue => [issue.path.join('.'), issue.message]))

function blank(schema: z.ZodType): unknown {
  if (metaOf(schema).input === 'image') return DEFAULT_CONTENT.how.cards[0]?.image
  if (schema instanceof z.ZodObject) return Object.fromEntries(fieldsOf(schema).map(([key, field]) => [key, blank(field)]))
  if (schema instanceof z.ZodEnum) return schema.options[0]
  return schema instanceof z.ZodArray ? [] : ''
}

/** A form for any part of the landing page, laid out from its schema. */
export function Fields({ schema, value, onChange, path = '' }: { schema: z.ZodObject; value: object; onChange: (value: unknown) => void; path?: string }) {
  const values = value as Record<string, unknown>
  return <div className="flex flex-col gap-4">
    {fieldsOf(schema).map(([key, field]) => <Field key={key} schema={field} value={values[key]} path={path ? `${path}.${key}` : key} onChange={next => onChange({ ...values, [key]: next })} />)}
  </div>
}

function Field(props: FieldProps) {
  const { schema, value, onChange, path } = props
  const { title, description, input } = metaOf(schema)
  if (input === 'image') return <ImageField label={title ?? 'Image'} value={value as SiteImage} onChange={onChange} />
  if (schema instanceof z.ZodArray) return <ListField {...props} schema={schema} />
  if (schema instanceof z.ZodObject) return <Group title={title} description={description}>
    {/* A group of groups leaves the boxes to them. */}
    <div className={cn(!fieldsOf(schema).every(([, field]) => isGroup(field)) && 'rounded-xl bg-surface/60 p-3.5 shadow-hairline')}><Fields schema={schema} value={value as object} onChange={onChange} path={path} /></div>
  </Group>
  if (schema instanceof z.ZodEnum) return <ChoiceField {...props} />
  return <TextField {...props} />
}

function Group({ title, description, action, children }: { title?: string; description?: string; action?: ReactNode; children: ReactNode }) {
  return <fieldset className="min-w-0">
    <div className="mb-2 flex items-end justify-between gap-3">
      <div><legend className="text-[12.5px] font-medium text-ink">{title}</legend>{description && <p className="mt-0.5 text-[12px] leading-[18px] text-ink-3">{description}</p>}</div>
      {action}
    </div>
    {children}
  </fieldset>
}

/** `label` hides the visible label where the row already says what this is. */
function TextField({ schema, value, onChange, path, label }: FieldProps) {
  const id = useId()
  const error = use(FieldErrors)[path]
  const { title, input, placeholder } = metaOf(schema)
  const shared = {
    id, placeholder: placeholder ?? (label ? title : undefined), value: value as string, 'aria-label': label, 'aria-invalid': error ? true : undefined, 'aria-describedby': error ? `${id}-error` : undefined,
    onChange: (event: { target: { value: string } }) => onChange(event.target.value),
  }
  return <div className="min-w-0 flex-1">
    {!label && <label htmlFor={id} className="mb-1.5 block text-[12.5px] text-ink-2">{title}</label>}
    {input === 'lines'
      ? <textarea {...shared} rows={2} className={cn(FIELD, 'field-sizing-content block h-auto min-h-9 resize-none py-2 leading-5', error && 'ring-1 ring-red')} />
      : <input {...shared} autoComplete="off" className={cn(FIELD, error && 'ring-1 ring-red')} />}
    {error && <p id={`${id}-error`} className="mt-1 text-[12px] text-red">{error}</p>}
  </div>
}

function ChoiceField({ schema, value, onChange }: FieldProps) {
  const id = useId()
  const { title, labels = {} } = metaOf(schema)
  return <div>
    <label htmlFor={id} className="mb-1.5 block text-[12.5px] text-ink-2">{title}</label>
    <Select value={value as string} onValueChange={onChange}>
      <SelectTrigger id={id} className="w-full text-[13px]"><SelectValue /></SelectTrigger>
      <SelectContent position="popper" className={selectList}>{Object.entries(labels).map(([option, text]) => <SelectItem className={selectOption} key={option} value={option}>{text}</SelectItem>)}</SelectContent>
    </Select>
  </div>
}

function ListField({ schema, value, onChange, path }: FieldProps & { schema: z.ZodArray }) {
  const entry = schema.element as z.ZodType
  const items = value as unknown[]
  const { title, description, item = 'item', min = 0, max = Infinity } = metaOf(schema)
  const rows = useRef<HTMLOListElement>(null)
  const [added, setAdded] = useState(0)
  useEffect(() => { if (added) rows.current?.querySelector<HTMLElement>(':scope > li:last-child :is(input:not([type=file]), textarea)')?.focus() }, [added])
  const set = (index: number, next: unknown) => onChange(items.with(index, next))
  const swap = (from: number, to: number) => onChange(items.with(from, items[to]).with(to, items[from]))
  // One line each when an entry is only a text box or two; a card of fields otherwise.
  const inline = isLine(entry) || (entry instanceof z.ZodObject && fieldsOf(entry).length <= 2 && fieldsOf(entry).every(([, field]) => isLine(field)))

  return <Group title={title} description={description} action={items.length < max && <Button size="xs" leading={<Plus />} onClick={() => { onChange([...items, blank(entry)]); setAdded(added + 1) }}>Add {item}</Button>}>
    <ol ref={rows} className={cn('flex flex-col', inline ? 'gap-2' : 'gap-3')}>{items.map((current, i) => {
      const name = `${item} ${i + 1}`
      const at = `${path}.${i}`
      const controls = <div className="flex shrink-0 items-center">
        <Button variant="ghost" size="icon-xs" aria-label={`Move ${name} up`} disabled={i === 0} onClick={() => swap(i, i - 1)}><ArrowUp /></Button>
        <Button variant="ghost" size="icon-xs" aria-label={`Move ${name} down`} disabled={i === items.length - 1} onClick={() => swap(i, i + 1)}><ArrowDown /></Button>
        <Button variant="ghost" size="icon-xs" aria-label={`Remove ${name}`} disabled={items.length <= min} onClick={() => onChange(items.toSpliced(i, 1))}><Trash2 /></Button>
      </div>
      if (!inline) return <li key={i} className="rounded-xl bg-surface/60 p-3.5 pt-2.5 shadow-hairline">
        <div className="mb-2.5 flex items-center justify-between"><p className="text-[12px] font-medium text-ink-3 first-letter:uppercase">{name}</p>{controls}</div>
        <Fields schema={entry as z.ZodObject} value={current as object} onChange={next => set(i, next)} path={at} />
      </li>
      return <li key={i} className="flex items-start gap-2">
        {entry instanceof z.ZodObject
          ? fieldsOf(entry).map(([key, field]) => <TextField key={key} schema={field} label={`${metaOf(field).title}, ${name}`} value={(current as Record<string, unknown>)[key]} path={`${at}.${key}`} onChange={next => set(i, { ...current as object, [key]: next })} />)
          : <TextField schema={entry} label={name} value={current} path={at} onChange={next => set(i, next)} />}
        <div className="flex h-9 items-center">{controls}</div>
      </li>
    })}</ol>
    {!items.length && <p className="text-[12.5px] text-ink-3">None yet.</p>}
  </Group>
}
