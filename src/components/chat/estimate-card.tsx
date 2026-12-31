'use client'

import { Fragment, useEffect, useId, useMemo, useRef, useState } from 'react'
import { ArrowUp, Calculator } from 'lucide-react'
import { Button } from '@/components/ui/button'
import type { EstimateDefinition } from '@/lib/chat/contracts'
import { compileEstimate, type Charge, type EstimateValues } from '@/lib/maritime/estimate'
import { latestRate, type ExchangeRate } from '@/lib/maritime/exchange-rate'
import { grouped } from '@/lib/maritime/formula'
import { TURN } from '@/lib/prompts'
import { cn } from '@/lib/utils'
import { Field } from './form-field'

interface Props {
  estimate: EstimateDefinition
  values: EstimateValues
  busy?: boolean
  onChange: (values: EstimateValues) => void
  /** Sends the model a message about inputs the card can't price. */
  onAsk: (message: string) => void
}

/** "Net tonnage (NT)" → "net tonnage (NT)", but "GRT" stays. */
const inSentence = (label: string) => label.replace(/^[A-Z](?=[a-z])/, letter => letter.toLowerCase())

const isZero = (amount: string) => /^-?0+(\.0+)?$/.test(amount)

const CELL = 'text-end whitespace-nowrap tabular-nums'

function outcome(charge: Charge) {
  switch (charge.status) {
    case 'ok': return isZero(charge.amount) ? { amount: 'Nil', detail: 'Doesn’t apply with these details' } : { amount: grouped(charge.amount, charge.currency), detail: /^[\d,.]+$/.test(charge.formula) ? 'Flat rate' : charge.formula }
    case 'missing': return { pending: `Needs ${inSentence(charge.field)}` }
    case 'recheck': return { pending: 'Not covered yet', detail: charge.reason }
    case 'error': return { pending: 'Check the details above' }
  }
}

/** Fills in an empty exchange rate: on a card made before rates came with it, or after the user cleared it. */
function LatestRate({ from, to, onRate }: { from: string; to: string; onRate: (rate: ExchangeRate) => void }) {
  const [state, setState] = useState<'idle' | 'loading' | 'failed'>('idle')
  const load = async () => {
    setState('loading')
    const rate = await latestRate(from, to)
    if (rate) onRate(rate)
    else setState('failed')
  }
  return (
    <button type="button" disabled={state === 'loading'} onClick={() => void load()} className="rounded-xs text-brand hover:underline focus-visible:outline-2 focus-visible:outline-ring disabled:text-ink-3 disabled:no-underline">
      {state === 'loading' ? 'Getting rate…' : state === 'failed' ? 'No rate found. Try again' : 'Use latest rate'}
    </button>
  )
}

/** The model writes the fields and formulas once; every edit after that is priced here, without it. */
export default function EstimateCard({ estimate, values, busy = false, onChange, onAsk }: Props) {
  const id = useId()
  const price = useMemo(() => compileEstimate(estimate), [estimate])
  const { charges, totals, converted, complete } = useMemo(() => price(values), [price, values])
  /** Rates fetched here, by field, to date them. Those the card came with are dated in the card. */
  const [fetched, setFetched] = useState<Record<string, ExchangeRate>>({})
  // A rate can arrive after another detail has changed.
  const current = useRef(values)
  useEffect(() => { current.current = values }, [values])
  const tagFor = (field: EstimateDefinition['fields'][number]) => {
    const value = values[field.name]
    const currency = Object.entries(estimate.convert?.rates ?? {}).find(([, name]) => name === field.name)?.[0]
    if (currency && !value) return <LatestRate from={currency} to={estimate.convert!.to} onRate={rate => {
      setFetched(rates => ({ ...rates, [field.name]: rate }))
      onChange({ ...current.current, [field.name]: rate.value })
    }} />
    const date = value === fetched[field.name]?.value ? fetched[field.name]?.date : value === field.value ? estimate.rateDates?.[field.name] : undefined
    if (value && date) return `Rate of ${date.split('-').reverse().join('/')}`
    return field.assumed && value === field.value ? 'Assumed' : undefined
  }
  const priced = charges.some(charge => charge.status === 'ok' && !isZero(charge.amount))
  const headline = converted?.status === 'ok' ? [converted] : totals.filter(total => !isZero(total.amount))
  const open = charges.filter(charge => charge.status !== 'ok').length
  // With an exchange rate to apply, the one currency gets a column and what is billed in another sits to its right.
  const foreign = converted ? [...new Set(charges.filter(charge => charge.currency !== converted.currency).map(charge => charge.currency))] : []
  const both = foreign.length > 0
  const money = (currency: string, amount: string) => foreign.length === 1 ? grouped(amount, currency) : `${currency} ${grouped(amount, currency)}`
  const totalLabel = complete ? 'Total' : 'Total so far'
  const reasons = [...new Set(charges.flatMap(charge => charge.status === 'recheck' ? [charge.reason] : []))]
  return (
    <section aria-labelledby={`${id}-title`} className="overflow-hidden rounded-card bg-surface shadow-card">
      <header className="flex flex-wrap items-start justify-between gap-x-6 gap-y-2 border-b border-line bg-inset/50 px-4 py-3">
        <div className="min-w-0 flex-1 basis-60">
          <h3 id={`${id}-title`} className="text-[13px] font-medium text-ink wrap-anywhere"><Calculator className="me-2 mb-0.5 inline size-3.5 text-brand" aria-hidden />{estimate.title}</h3>
          <p className="mt-0.5 text-xs text-ink-3 wrap-anywhere">{estimate.basis}</p>
        </div>
        {/* Beside the inputs, so the cost is seen to move. The table below says how it is made up. */}
        {priced && (
          <p className="tabular-nums sm:text-end">
            <span className="block text-xs text-ink-3">{complete ? 'Total' : 'Total so far'}</span>
            {/* Joined by a plus: side by side, the two currencies read as the same sum converted. */}
            <span className="block text-[15px] leading-5 font-semibold text-ink">
              {headline.map(({ currency, amount }, index) => <Fragment key={currency}>{index > 0 && ' + '}<span className="whitespace-nowrap">{currency} {grouped(amount, currency)}</span></Fragment>)}
            </span>
            {headline.length > 1 && converted?.status === 'missing' && <span className="mt-0.5 block text-xs text-ink-3">Enter the exchange rate for a single total</span>}
          </p>
        )}
      </header>

      <div className="grid grid-cols-1 gap-x-4 gap-y-3.5 p-4 sm:grid-cols-2">
        {estimate.fields.map(field => (
          <Field
            key={field.name}
            field={{ ...field, required: false, min: 0 }}
            value={values[field.name] ?? ''}
            tag={tagFor(field)}
            onChange={value => onChange({ ...values, [field.name]: value })}
          />
        ))}
      </div>

      <table className="w-full border-t border-line text-[13px]">
        <caption className="sr-only">Charges for these details</caption>
        {both && converted && (
          <thead className="text-xs text-ink-3">
            <tr className="border-b border-line">
              <th scope="col" className="py-2 ps-4 pe-3 text-start font-normal">Charge</th>
              <th scope="col" className="py-2 ps-2 text-end font-normal">{converted.currency}</th>
              <th scope="col" className="py-2 ps-4 pe-4 text-end font-normal">{foreign.length === 1 ? foreign[0] : 'Billed in'}</th>
            </tr>
          </thead>
        )}
        <tbody>
          {charges.map(charge => {
            const { amount, pending, detail } = outcome(charge)
            const abroad = both && charge.currency !== converted?.currency
            return (
              <tr key={charge.id} className="border-b border-line align-top">
                <th scope="row" className="py-2 ps-4 pe-3 text-start font-normal">
                  <span className="text-ink">{charge.label}</span>
                  {detail && <span className="mt-0.5 block text-xs text-ink-3 tabular-nums wrap-anywhere">{detail}</span>}
                </th>
                {!amount ? <td colSpan={both ? 2 : 1} className="py-2 pe-4 text-end text-xs leading-5 text-orange">{pending}</td>
                  : both ? <>
                    <td className={cn(CELL, 'py-2 ps-2', amount === 'Nil' || !charge.converted ? 'text-ink-3' : 'text-ink')}>{!abroad || amount === 'Nil' ? amount : charge.converted ? grouped(charge.converted, converted?.currency) : '–'}</td>
                    <td className={cn(CELL, 'py-2 ps-4 pe-4', amount === 'Nil' ? 'text-ink-3' : 'text-ink')}>{abroad && charge.status === 'ok' && (amount === 'Nil' ? amount : money(charge.currency, charge.amount))}</td>
                  </> : <td className={cn(CELL, 'py-2 pe-4', amount === 'Nil' ? 'text-ink-3' : 'text-ink')}>{amount !== 'Nil' && `${charge.currency} `}{amount}</td>}
              </tr>
            )
          })}
        </tbody>
        <tfoot aria-live="polite">
          {totals.map(({ currency, amount, converted: inOne }) => {
            const abroad = currency !== converted?.currency
            return (
              <tr key={currency} className="bg-inset/50 align-top font-medium text-ink">
                <th scope="row" className="py-2.5 ps-4 pe-3 text-start font-medium">
                  {totalLabel}{totals.length > 1 && ` in ${currency}`}
                  {both && converted && totals.length === 1 && <span className="mt-0.5 block text-xs font-normal text-ink-3 tabular-nums wrap-anywhere">{converted.status === 'ok' ? converted.formula : `${converted.currency} needs ${inSentence(converted.field)}`}</span>}
                </th>
                {both ? <>
                  <td className={cn(CELL, 'py-2.5 ps-2', !inOne && 'text-ink-3')}>{inOne ? grouped(inOne, converted?.currency) : '–'}</td>
                  <td className={cn(CELL, 'py-2.5 ps-4 pe-4')}>{abroad && money(currency, amount)}</td>
                </> : <td className={cn(CELL, 'py-2.5 pe-4')}>{currency} {grouped(amount, currency)}</td>}
              </tr>
            )
          })}
          {converted && totals.length > 1 && (
            <tr className="border-t border-line bg-inset/50 align-top font-medium text-ink">
              <th scope="row" className="py-2.5 ps-4 pe-3 text-start font-medium">
                {totalLabel}, all in {converted.currency}
                {converted.status === 'ok' && <span className="mt-0.5 block text-xs font-normal text-ink-3 tabular-nums wrap-anywhere">{converted.formula}</span>}
              </th>
              {converted.status === 'ok' ? <>
                <td className={cn(CELL, 'py-2.5 ps-2')}>{grouped(converted.amount, converted.currency)}</td>
                <td />
              </> : <td colSpan={2} className="py-2.5 pe-4 text-end text-xs leading-5 font-normal text-ink-3">Needs {inSentence(converted.field)}</td>}
            </tr>
          )}
        </tfoot>
      </table>

      {(open > 0 || !!estimate.notes?.length) && (
        <div className="space-y-2.5 border-t border-line px-4 py-3 text-xs text-ink-2">
          {open > 0 && <p className="text-orange">{open === 1 ? 'One charge isn’t' : `${open} charges aren’t`} in the total yet.</p>}
          {reasons.length > 0 && <Button type="button" size="sm" disabled={busy} onClick={() => onAsk(TURN.estimateRecheck(estimate.title, reasons))}>Work it out<ArrowUp aria-hidden /></Button>}
          {!!estimate.notes?.length && <ul className="list-disc space-y-1 ps-4 marker:text-ink-3">{estimate.notes.map((note, index) => <li key={index} className="wrap-anywhere">{note}</li>)}</ul>}
        </div>
      )}
    </section>
  )
}
