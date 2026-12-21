import { ArrowUpRight, ChevronDown, FileText, Landmark, Ship } from 'lucide-react'
import { Popover } from 'radix-ui'
import type { ChatSource, VesselDetails } from '@/lib/chat/contracts'

function Particulars({ fields }: Pick<VesselDetails, 'fields'>) {
  return (
    <dl className="grid grid-cols-2 gap-x-4 gap-y-3 px-4 py-3 sm:grid-cols-3">
      {fields.map(({ label, value }) => (
        <div key={label} className="min-w-0">
          <dt className="text-xs text-ink-3">{label}</dt>
          <dd className="mt-0.5 text-[13px] font-medium text-ink tabular-nums wrap-anywhere">{value}</dd>
        </div>
      ))}
    </dl>
  )
}

export function VesselCard({ vessel }: { vessel: VesselDetails }) {
  const imo = vessel.fields.find(field => field.label === 'IMO')
  const fields = vessel.fields.filter(field => field !== imo)
  const more = fields.slice(6)
  return (
    <section aria-label="Vessel particulars" className="overflow-hidden rounded-card bg-surface shadow-card">
      <header className="flex flex-wrap items-center gap-x-2 gap-y-1 border-b border-line bg-inset/50 px-4 py-2.5 text-[13px]">
        <Ship aria-hidden className="size-4 shrink-0 text-brand" />
        <h4 className="font-medium text-ink wrap-anywhere">{vessel.name}</h4>
        {imo && <span className="text-xs text-ink-3 tabular-nums wrap-anywhere">IMO {imo.value}</span>}
      </header>
      {fields.length > 0 && <Particulars fields={fields.slice(0, 6)} />}
      {more.length > 0 && (
        <details className="group/vessel border-t border-line">
          <summary className="flex cursor-pointer list-none items-center gap-1 px-4 py-2 text-xs text-ink-2 hover:text-ink">
            More particulars <ChevronDown aria-hidden className="size-3.5 group-open/vessel:rotate-180" />
          </summary>
          <Particulars fields={more} />
        </details>
      )}
    </section>
  )
}

const badges = {
  tariff: { Icon: Landmark, color: 'bg-sky-700' },
  attachment: { Icon: FileText, color: 'bg-amber-700' },
  vessel: { Icon: Ship, color: 'bg-teal-700' },
}

function Badge({ kind }: Pick<ChatSource, 'kind'>) {
  const { Icon, color } = badges[kind]
  return <span aria-hidden className={`grid size-4 shrink-0 place-items-center rounded-full text-white ring-1 ring-surface ${color}`}><Icon className="size-2.5" /></span>
}

export function Sources({ sources: consulted }: { sources: ChatSource[] }) {
  const sources = [...new Map(consulted.map(source => [source.url ?? `${source.kind}:${source.title}`, source])).values()]
  return (
    <Popover.Root>
      <Popover.Trigger className="flex h-6 items-center gap-1.5 rounded-full px-1.5 text-xs text-ink-3 hover:bg-hover hover:text-ink focus-visible:outline-accent data-[state=open]:bg-hover">
        <span className="flex -space-x-1">{sources.slice(0, 3).map((source, index) => <Badge key={index} kind={source.kind} />)}</span>
        {sources.length} {sources.length === 1 ? 'source' : 'sources'}
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content aria-label="Sources consulted" align="start" side="top" sideOffset={6} collisionPadding={12} className="z-50 max-h-[min(20rem,var(--radix-popover-content-available-height))] w-[min(21rem,calc(100vw-24px))] overflow-y-auto rounded-xl border border-line bg-surface p-2 text-[13px] text-ink shadow-lg">
          <h4 className="px-2 py-1 text-xs font-medium text-ink-3">Sources consulted</h4>
          <ul>
            {sources.map(({ kind, title, url }) => (
              <li key={url ?? `${kind}:${title}`}>
                {url ? (
                  <a href={url} target="_blank" rel="noopener noreferrer" className="flex items-start gap-2 rounded-lg p-2 hover:bg-hover">
                    <Badge kind={kind} /><span className="flex-1 wrap-anywhere">{title}</span><ArrowUpRight aria-hidden className="size-3.5 shrink-0 text-ink-3" />
                  </a>
                ) : <div className="flex items-start gap-2 p-2"><Badge kind={kind} /><span className="wrap-anywhere">{title}</span></div>}
              </li>
            ))}
          </ul>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  )
}
