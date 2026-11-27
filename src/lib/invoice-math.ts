import type { Invoice, InvoiceStatus, LineItem } from './types'

export interface InvoiceTotals {
  subtotal: number
  tax_amount: number
  total: number
}

export interface WorkspaceSummary {
  total_invoices: number
  total_outstanding: number
  overdue_amount: number
  paid_this_month: number
  month: string
  count_by_status: Record<InvoiceStatus, number>
  past_due_unmarked_count: number
  by_currency: Record<
    string,
    { outstanding: number; overdue: number; paid_this_month: number }
  >
}

export const INVOICE_STATUS_LIST: InvoiceStatus[] = [
  'draft',
  'sent',
  'viewed',
  'payment_claimed',
  'paid',
  'overdue',
]

export const STATUS_META: Record<
  InvoiceStatus,
  { label: string; badgeClass: string }
> = {
  draft: {
    label: 'Draft',
    badgeClass: 'bg-slate-100 text-slate-700 ring-1 ring-inset ring-slate-200',
  },
  sent: {
    label: 'Sent',
    badgeClass: 'bg-sky-50 text-sky-700 ring-1 ring-inset ring-sky-200',
  },
  viewed: {
    label: 'Viewed',
    badgeClass: 'bg-amber-50 text-amber-700 ring-1 ring-inset ring-amber-200',
  },
  payment_claimed: {
    label: 'Payment Claimed',
    badgeClass: 'bg-violet-50 text-violet-700 ring-1 ring-inset ring-violet-200',
  },
  paid: {
    label: 'Paid',
    badgeClass: 'bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-200',
  },
  overdue: {
    label: 'Overdue',
    badgeClass: 'bg-rose-50 text-rose-700 ring-1 ring-inset ring-rose-200',
  },
}

export function roundCurrency(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100
}

export function computeInvoiceTotals(
  items: LineItem[],
  taxPercent: number
): InvoiceTotals {
  const subtotal = roundCurrency(
    items.reduce((sum, item) => sum + item.qty * item.unit_price, 0)
  )
  const tax_amount = roundCurrency(subtotal * (taxPercent / 100))
  const total = roundCurrency(subtotal + tax_amount)
  return { subtotal, tax_amount, total }
}

export function formatCurrency(amount: number, currency = 'INR'): string {
  const code = (currency || 'INR').toUpperCase()
  const locale = code === 'INR' ? 'en-IN' : 'en-US'
  try {
    return new Intl.NumberFormat(locale, {
      style: 'currency',
      currency: code,
      minimumFractionDigits: amount % 1 === 0 ? 0 : 2,
      maximumFractionDigits: 2,
    }).format(amount)
  } catch {
    return `${code} ${amount.toFixed(2)}`
  }
}

export function getAppUrl(): string {
  return (process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000').replace(
    /\/+$/,
    ''
  )
}

export function normalizeInvoiceNumber(raw: string): string {
  return raw.trim().toUpperCase()
}

export function isValidIsoDate(dateStr: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return false
  const [year, month, day] = dateStr.split('-').map(Number)
  const date = new Date(Date.UTC(year, month - 1, day))
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  )
}

export function getKolkataDateIso(now = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now)
}

export function isInvoicePastDue(invoice: Pick<Invoice, 'status' | 'due_date'>, todayIso?: string): boolean {
  const today = todayIso ?? getKolkataDateIso()
  const isOpen =
    invoice.status === 'sent' ||
    invoice.status === 'viewed' ||
    invoice.status === 'payment_claimed' ||
    invoice.status === 'overdue'
  return isOpen && invoice.due_date < today
}

export function computeWorkspaceSummary(invoices: Invoice[]): WorkspaceSummary {
  const todayIso = getKolkataDateIso()
  const currentMonth = todayIso.slice(0, 7)

  const count_by_status: Record<InvoiceStatus, number> = {
    draft: 0,
    sent: 0,
    viewed: 0,
    payment_claimed: 0,
    paid: 0,
    overdue: 0,
  }

  let totalOutstanding = 0
  let overdueAmount = 0
  let paidThisMonth = 0
  let pastDueOpenCount = 0

  const by_currency: Record<
    string,
    { outstanding: number; overdue: number; paid_this_month: number }
  > = {}

  for (const inv of invoices) {
    count_by_status[inv.status] = (count_by_status[inv.status] ?? 0) + 1
    const items = Array.isArray(inv.line_items) ? inv.line_items : []
    const taxPercent = Number(inv.tax_percent) || 0
    const { total } = computeInvoiceTotals(items, taxPercent)
    const cur = (inv.currency || 'INR').toUpperCase()

    if (!by_currency[cur]) {
      by_currency[cur] = { outstanding: 0, overdue: 0, paid_this_month: 0 }
    }

    const isOpenReceivable =
      inv.status === 'sent' ||
      inv.status === 'viewed' ||
      inv.status === 'payment_claimed' ||
      inv.status === 'overdue'

    if (isOpenReceivable) {
      totalOutstanding += total
      by_currency[cur].outstanding += total
    }

    const pastDue = isOpenReceivable && inv.due_date < todayIso
    if (inv.status === 'overdue' || pastDue) {
      overdueAmount += total
      by_currency[cur].overdue += total
      if (pastDue && inv.status !== 'overdue') {
        pastDueOpenCount += 1
      }
    }

    if (inv.status === 'paid') {
      const paidDate = (inv.paid_at ?? inv.updated_at).slice(0, 7)
      if (paidDate === currentMonth) {
        paidThisMonth += total
        by_currency[cur].paid_this_month += total
      }
    }
  }

  for (const cur of Object.keys(by_currency)) {
    by_currency[cur].outstanding = roundCurrency(by_currency[cur].outstanding)
    by_currency[cur].overdue = roundCurrency(by_currency[cur].overdue)
    by_currency[cur].paid_this_month = roundCurrency(
      by_currency[cur].paid_this_month
    )
  }

  return {
    total_invoices: invoices.length,
    total_outstanding: roundCurrency(totalOutstanding),
    overdue_amount: roundCurrency(overdueAmount),
    paid_this_month: roundCurrency(paidThisMonth),
    month: currentMonth,
    count_by_status,
    past_due_unmarked_count: pastDueOpenCount,
    by_currency,
  }
}

export function formatInvoiceRecord(invoice: Invoice, appUrl = getAppUrl()) {
  const items = Array.isArray(invoice.line_items) ? invoice.line_items : []
  const taxPercent = Number(invoice.tax_percent) || 0
  const { subtotal, tax_amount, total } = computeInvoiceTotals(items, taxPercent)

  return {
    id: invoice.id,
    number: invoice.number,
    status: invoice.status,
    client_name: invoice.client_name,
    client_email: invoice.client_email || null,
    currency: invoice.currency,
    items: items.map(item => ({
      description: item.description,
      quantity: item.qty,
      unit_price: item.unit_price,
      amount: roundCurrency(item.qty * item.unit_price),
    })),
    subtotal,
    tax_percent: taxPercent,
    tax_amount,
    total,
    issue_date: invoice.issue_date,
    due_date: invoice.due_date,
    notes: invoice.notes,
    public_slug: invoice.public_slug,
    public_url: `${appUrl}/i/${invoice.public_slug}`,
    dashboard_url: `${appUrl}/dashboard/invoices/${invoice.id}`,
    viewed_at: invoice.viewed_at,
    paid_at: invoice.paid_at,
    last_reminded_at: invoice.last_reminded_at,
    created_via: invoice.created_via,
    created_at: invoice.created_at,
    updated_at: invoice.updated_at,
  }
}
