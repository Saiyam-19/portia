import { Check, CircleAlert } from 'lucide-react'
import { Tooltip } from '@/components/berthwise/ui/button'

/** Sits at the end of a field's label: a check mark (null), the problem on hover, or nothing while that isn't known. */
export function FieldStatus({ id, problem, okLabel }: { id: string; problem: string | null | undefined; okLabel: string }) {
  return (
    <span id={id} role="status" className="flex size-4 items-center justify-center">
      {problem === null && <Check role="img" aria-label={okLabel} strokeWidth={2.4} className="size-3.5 animate-[fade-in_100ms_ease-out] text-green" />}
      {problem && (
        <Tooltip label={<span aria-hidden>{problem}</span>} align="end">
          <button type="button" aria-label={problem} className="flex size-4 animate-[fade-in_100ms_ease-out] cursor-default items-center justify-center rounded-full text-red outline-none focus-visible:ring-2 focus-visible:ring-accent">
            <CircleAlert aria-hidden strokeWidth={2} className="size-3.5" />
          </button>
        </Tooltip>
      )}
    </span>
  )
}
