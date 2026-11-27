import { STATUS_META } from '@/lib/invoice-math'
import type { InvoiceStatus } from '@/lib/types'

export function StatusBadge({ status }: { status: InvoiceStatus }) {
  const meta = STATUS_META[status] ?? STATUS_META.draft
  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium whitespace-nowrap ${meta.badgeClass}`}
    >
      {meta.label}
    </span>
  )
}

export function ClaudeBadge() {
  return (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-indigo-50 text-indigo-700 ring-1 ring-inset ring-indigo-200 whitespace-nowrap">
      <span className="h-1.5 w-1.5 rounded-full bg-indigo-500" aria-hidden="true" />
      Created via Claude
    </span>
  )
}
