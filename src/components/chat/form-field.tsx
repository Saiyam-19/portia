'use client'

import { useId, type ReactNode } from 'react'
import { Info } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import type { FormField } from './chat-view'

/** `tag` sits at the end of the label, such as a note that the value is an assumption, or a small button. */
export function Field({ field, value, onChange, tag }: { field: FormField; value: string; onChange: (value: string) => void; tag?: ReactNode }) {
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
        {tag && <span className="ms-auto text-[11px] leading-none text-ink-3">{tag}</span>}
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
          <Input id={id} required={required} type={field.type === 'number' || field.type === 'date' ? field.type : 'text'} step={field.type === 'number' ? 'any' : undefined} min={field.min} value={value} onChange={event => onChange(event.target.value)} placeholder={field.placeholder ?? ''} aria-describedby={field.unit ? `${id}-unit` : undefined} />
          {field.unit && <span id={`${id}-unit`} className="shrink-0 text-xs text-muted-foreground">{field.unit}</span>}
        </div>
      )}
    </div>
  )
}
