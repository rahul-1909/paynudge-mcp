import type { Invoice, LineItem } from './types'

export interface InvoiceTotals {
  subtotal: number
  tax_amount: number
  total: number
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
