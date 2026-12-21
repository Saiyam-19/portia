'use client'

import { useId, useState } from 'react'
import { ArrowUp, CheckCircle2, ChevronDown, XCircle, ClipboardList, Info } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import type { FormCard as FormCardType, FormField } from './chat-view'

interface Props {
  formCard: FormCardType
  disabled?: boolean
  onSubmit: (data: Record<string, string>, note: string) => void
  onCancel: (note: string) => void
}

function Field({ field, value, onChange }: { field: FormField; value: string; onChange: (value: string) => void }) {
  const id = useId()
  const required = field.required !== false
  return (
    <div className="space-y-1.5">
      <div className="flex items-center gap-1">
        <Label id={`${id}-label`} htmlFor={id} className="text-xs font-medium">{field.label}{required && <span className="text-muted-foreground" aria-hidden="true"> *</span>}</Label>
        {field.hint && (
          <Tooltip>
            <TooltipTrigger asChild><button type="button" aria-label={`Why we ask: ${field.label}`} className="rounded-full text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"><Info className="size-3.5" aria-hidden="true" /></button></TooltipTrigger>
            <TooltipContent side="top" className="max-w-64 text-pretty">{field.hint}</TooltipContent>
          </Tooltip>
        )}
      </div>
      {field.type === 'radio' && field.options ? (
        <RadioGroup aria-labelledby={`${id}-label`} value={value} onValueChange={onChange} required={required} className="flex flex-wrap gap-x-4 gap-y-2 pt-0.5">
          {field.options.map((option, index) => <div key={option} className="flex items-center gap-2"><RadioGroupItem value={option} id={`${id}-${index}`} /><Label htmlFor={`${id}-${index}`} className="text-[13px] font-normal">{option}</Label></div>)}
        </RadioGroup>
      ) : field.type === 'select' && field.options ? (
        <Select value={value} onValueChange={onChange} required={required}>
          <SelectTrigger id={id} aria-labelledby={`${id}-label`} className="w-full"><SelectValue placeholder={field.placeholder ?? 'Choose…'} /></SelectTrigger>
          <SelectContent>{field.options.map(option => <SelectItem key={option} value={option}>{option}</SelectItem>)}</SelectContent>
        </Select>
      ) : field.type === 'textarea' ? (
        <Textarea id={id} required={required} value={value} onChange={event => onChange(event.target.value)} placeholder={field.placeholder ?? ''} rows={3} className="min-h-14" />
      ) : (
        <div className="flex items-center gap-2">
          <Input id={id} required={required} type={field.type === 'number' || field.type === 'date' ? field.type : 'text'} step={field.type === 'number' ? 'any' : undefined} value={value} onChange={event => onChange(event.target.value)} placeholder={field.placeholder ?? ''} aria-describedby={field.unit ? `${id}-unit` : undefined} />
          {field.unit && <span id={`${id}-unit`} className="shrink-0 text-xs text-muted-foreground">{field.unit}</span>}
        </div>
      )}
    </div>
  )
}

const displayDate = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })

function answerText(field: FormField, value: string) {
  if (field.type === 'date' && /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(value))) {
    return displayDate.format(new Date(value))
  }
  const formatted = field.type === 'number' && /^-?\d+$/.test(value) ? BigInt(value).toLocaleString('en-US') : value
  return field.unit ? `${formatted}${field.unit === '%' ? '' : ' '}${field.unit}` : formatted
}

export default function FormCard({ formCard, disabled = false, onSubmit, onCancel }: Props) {
  // Suggested answers start filled in; the user can still change them.
  const [values, setValues] = useState<Record<string, string>>(() => Object.fromEntries(formCard.fields.flatMap(field => field.value ? [[field.name, field.value]] : [])))
  const [note, setNote] = useState('')
  const id = useId()
  const assumptions = formCard.assumptions?.length ? (
    <section aria-label="Assumptions" className="rounded-lg bg-inset/60 px-3 py-2.5">
      <h4 className="mb-1.5 text-xs font-medium text-ink-2">Assumptions</h4>
      <ul className="grid gap-x-5 gap-y-1 text-[13px] text-ink sm:grid-cols-2">
        {formCard.assumptions.map((item, index) => <li key={index} className="wrap-anywhere">{item}</li>)}
      </ul>
    </section>
  ) : null
  if (formCard.response !== null) {
    const { cancelled, values: answers, note } = formCard.response
    if (cancelled) return (
      <div className="flex items-start gap-2 px-1 py-1 text-[13px] text-ink-3">
        <XCircle className="mt-0.5 size-4 shrink-0" aria-hidden />
        <div className="min-w-0 wrap-anywhere">
          <p>{formCard.title} · Cancelled</p>
          {note && <p className="mt-1 whitespace-pre-wrap text-ink">{note}</p>}
        </div>
      </div>
    )
    const answered = formCard.fields.filter(field => Object.hasOwn(answers, field.name) && answers[field.name].trim())
    return (
      <details open className="group/answers overflow-hidden rounded-card bg-surface shadow-card">
        <summary className="flex cursor-pointer list-none items-center gap-2 bg-inset/50 px-4 py-2.5 hover:bg-hover focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent">
          <span className="min-w-0 flex-1 text-[13px] font-medium text-ink wrap-anywhere">{formCard.title}</span>
          <span className="flex items-center gap-1 text-xs text-ink-2"><CheckCircle2 className="size-3.5 text-green" aria-hidden />Submitted</span>
          <ChevronDown className="size-3.5 shrink-0 -rotate-90 text-ink-3 group-open/answers:rotate-0" aria-hidden />
        </summary>
        <div className="space-y-3 border-t border-line px-4 py-3">
          {answered.length > 0 && (
            <dl className={`grid grid-cols-2 gap-x-5 gap-y-3 ${answered.length >= 5 ? 'sm:grid-cols-3' : ''}`}>
              {answered.map(field => (
                <div key={field.name} className={`row-span-2 grid min-w-0 grid-rows-subgrid gap-y-0.5 ${field.type === 'textarea' || answered.length === 1 ? 'col-span-full' : ''}`}>
                  <dt className="self-end text-xs text-ink-3 wrap-anywhere">{field.label}</dt>
                  <dd className="text-[13px] font-medium whitespace-pre-wrap text-ink tabular-nums wrap-anywhere">{answerText(field, answers[field.name])}</dd>
                </div>
              ))}
            </dl>
          )}
          {note && <p className="text-[13px] whitespace-pre-wrap text-ink wrap-anywhere"><span className="mb-0.5 block text-xs text-ink-3">Additional context</span>{note}</p>}
          {!answered.length && !note && <p className="text-[13px] text-ink-3">No answers provided.</p>}
          {assumptions}
        </div>
      </details>
    )
  }
  const canSubmit = formCard.fields.filter(field => field.required !== false).every(field => (Object.hasOwn(values, field.name) ? values[field.name] : '').trim())
  return (
    <form aria-labelledby={`${id}-title`} onSubmit={event => { event.preventDefault(); if (canSubmit && !disabled) onSubmit(values, note) }} className="overflow-hidden rounded-card bg-surface shadow-card">
      <div className="flex items-center gap-2 border-b border-line bg-inset/50 px-4 py-2.5"><ClipboardList className="size-3.5 text-brand" aria-hidden="true" /><h3 id={`${id}-title`} className="text-[13px] font-medium">{formCard.title}</h3></div>
      {assumptions && <div className="px-4 pt-4">{assumptions}</div>}
      <fieldset disabled={disabled} className="grid grid-cols-1 gap-4 p-4 sm:grid-cols-2 [&>p]:col-span-full [&>div:last-child]:col-span-full">
        {formCard.description && <p className="text-[13px] text-muted-foreground">{formCard.description}</p>}
        {formCard.fields.map(field => <Field key={field.name} field={field} value={Object.hasOwn(values, field.name) ? values[field.name] : ''} onChange={value => setValues(previous => ({ ...previous, [field.name]: value }))} />)}
        <div className="space-y-1.5"><Label htmlFor={`${id}-note`} className="text-xs font-medium">Additional context <span className="font-normal text-muted-foreground">(optional)</span></Label><Textarea id={`${id}-note`} value={note} onChange={event => setNote(event.target.value)} placeholder="Add context or ask a question…" rows={2} maxLength={2000} className="min-h-12" /></div>
      </fieldset>
      <div className="flex items-center justify-between border-t border-line bg-inset/40 px-3 py-2">
        <Button type="button" variant="ghost" disabled={disabled} size="sm" onClick={() => onCancel(note)} className="text-muted-foreground">Cancel</Button>
        <Button type="submit" size="sm" disabled={!canSubmit || disabled}>Continue<ArrowUp aria-hidden="true" /></Button>
      </div>
    </form>
  )
}
