import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { createSupabaseServiceClient } from '@/lib/supabase/service'
import {
  computeInvoiceTotals,
  formatCurrency,
  roundCurrency,
} from '@/lib/invoice-math'
import { StatusBadge } from '@/components/StatusBadge'
import UpiQrCode from '@/components/UpiQrCode'
import PublicInvoiceActions from '@/components/PublicInvoiceActions'
import type { Invoice } from '@/lib/types'

export const instant = false

export const metadata: Metadata = {
  title: 'Invoice — PayNudge',
}

interface PublicWorkspaceInfo {
  name: string
  business_name: string
  gstin: string | null
  upi_id: string | null
}

export default async function PublicInvoicePage({
  params,
}: {
  params: Promise<{ public_slug: string }>
}) {
  const { public_slug } = await params
  if (!public_slug || !/^[a-zA-Z0-9_-]{16,}$/.test(public_slug)) {
    notFound()
  }

  const supabase = createSupabaseServiceClient()

  const { data: invoice } = (await supabase
    .from('invoices')
    .select('*')
    .eq('public_slug', public_slug)
    .maybeSingle()) as { data: Invoice | null }

  if (!invoice) {
    notFound()
  }

  // Only select safe public issuer fields — never expose mcp_token or owner_user_id
  const { data: workspace } = (await supabase
    .from('workspaces')
    .select('name, business_name, gstin, upi_id')
    .eq('id', invoice.workspace_id)
    .single()) as { data: PublicWorkspaceInfo | null }

  // Mark as viewed on first open ONLY when currently 'sent'
  let displayStatus = invoice.status
  if (invoice.status === 'sent') {
    const nowIso = new Date().toISOString()
    const { data: updated } = await supabase
      .from('invoices')
      .update({ status: 'viewed', viewed_at: nowIso })
      .eq('id', invoice.id)
      .eq('status', 'sent')
      .select('status')
      .maybeSingle()

    if (updated?.status) {
      displayStatus = updated.status
    }
  }

  const issuerName = workspace?.business_name || workspace?.name || 'PayNudge'
  const items = Array.isArray(invoice.line_items) ? invoice.line_items : []
  const taxPercent = Number(invoice.tax_percent) || 0
  const { subtotal, tax_amount, total } = computeInvoiceTotals(items, taxPercent)
  const taxLabel = workspace?.gstin ? `GST (${taxPercent}%)` : `Tax (${taxPercent}%)`

  return (
    <main className="min-h-screen bg-slate-100 print:bg-white py-6 sm:py-10 px-4">
      <div className="max-w-3xl mx-auto space-y-5">
        {/* Top action bar (hidden when printing) */}
        <PublicInvoiceActions publicSlug={public_slug} status={displayStatus} />

        {/* Invoice Card */}
        <article className="bg-white rounded-2xl border border-slate-200 shadow-sm print:shadow-none print:border-none p-6 sm:p-10 space-y-8">
          {/* Header */}
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-6 border-b border-slate-200 pb-6">
            <div className="space-y-1">
              <p className="text-xs font-semibold uppercase tracking-widest text-indigo-600">
                Tax Invoice
              </p>
              <h1 className="text-2xl font-bold text-slate-900">{issuerName}</h1>
              {workspace?.gstin && (
                <p className="text-xs font-mono text-slate-500">
                  GSTIN: {workspace.gstin}
                </p>
              )}
            </div>

            <div className="sm:text-right space-y-1.5">
              <div className="flex sm:justify-end items-center gap-2.5">
                <span className="font-mono text-lg font-bold text-slate-900">
                  {invoice.number}
                </span>
                <StatusBadge status={displayStatus} />
              </div>
              <p className="text-xs text-slate-500">
                Issued: <span className="text-slate-800 font-medium">{invoice.issue_date}</span>
              </p>
              <p className="text-xs text-slate-500">
                Due Date: <span className="text-slate-800 font-medium">{invoice.due_date}</span>
              </p>
            </div>
          </div>

          {/* Bill To + Amount Due Highlight */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
            <div className="space-y-1">
              <p className="text-xs font-medium uppercase tracking-wider text-slate-400">
                Billed To
              </p>
              <p className="text-base font-semibold text-slate-900">
                {invoice.client_name}
              </p>
              {invoice.client_email && (
                <p className="text-sm text-slate-600">{invoice.client_email}</p>
              )}
            </div>

            <div className="sm:text-right space-y-1">
              <p className="text-xs font-medium uppercase tracking-wider text-slate-400">
                {displayStatus === 'paid' ? 'Amount Paid' : 'Amount Due'}
              </p>
              <p className="text-3xl font-bold tracking-tight text-slate-900 tabular-nums">
                {formatCurrency(total, invoice.currency)}
              </p>
              {displayStatus === 'paid' && invoice.paid_at && (
                <p className="text-xs text-emerald-700 font-medium">
                  Paid on {new Date(invoice.paid_at).toLocaleDateString('en-IN')}
                </p>
              )}
            </div>
          </div>

          {/* Line Items */}
          <div className="overflow-x-auto -mx-2 sm:mx-0">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-y border-slate-200 bg-slate-50/70 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  <th className="text-left py-3 px-3">Description</th>
                  <th className="text-right py-3 px-3">Qty</th>
                  <th className="text-right py-3 px-3">Rate</th>
                  <th className="text-right py-3 px-3">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((item, idx) => {
                  const lineTotal = roundCurrency(item.qty * item.unit_price)
                  return (
                    <tr key={idx}>
                      <td className="py-3.5 px-3 text-slate-900 font-medium">
                        {item.description}
                      </td>
                      <td className="py-3.5 px-3 text-right text-slate-600 tabular-nums">
                        {item.qty}
                      </td>
                      <td className="py-3.5 px-3 text-right text-slate-600 tabular-nums">
                        {formatCurrency(item.unit_price, invoice.currency)}
                      </td>
                      <td className="py-3.5 px-3 text-right font-semibold text-slate-900 tabular-nums">
                        {formatCurrency(lineTotal, invoice.currency)}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>

          {/* Totals */}
          <div className="flex justify-end">
            <div className="w-full sm:w-72 space-y-2 text-sm">
              <div className="flex justify-between text-slate-600">
                <span>Subtotal</span>
                <span className="font-medium text-slate-900 tabular-nums">
                  {formatCurrency(subtotal, invoice.currency)}
                </span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>{taxLabel}</span>
                <span className="font-medium text-slate-900 tabular-nums">
                  {formatCurrency(tax_amount, invoice.currency)}
                </span>
              </div>
              <div className="flex justify-between pt-2.5 border-t border-slate-200 text-base font-bold text-slate-900">
                <span>Total</span>
                <span className="tabular-nums">
                  {formatCurrency(total, invoice.currency)}
                </span>
              </div>
            </div>
          </div>

          {/* Notes */}
          {invoice.notes && (
            <div className="border-t border-slate-100 pt-5 space-y-1">
              <p className="text-xs font-medium uppercase tracking-wider text-slate-400">
                Notes
              </p>
              <p className="text-sm text-slate-700 whitespace-pre-line">
                {invoice.notes}
              </p>
            </div>
          )}

          {/* UPI QR Code */}
          {displayStatus !== 'paid' && (
            workspace?.upi_id ? (
              <UpiQrCode
                upiId={workspace.upi_id}
                businessName={issuerName}
                amount={total}
                currency={invoice.currency}
                invoiceNumber={invoice.number}
              />
            ) : (
              <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/50 px-4 py-3 text-xs text-slate-500">
                UPI payment QR is not shown because the sender hasn&apos;t added a UPI ID in Settings yet.
              </div>
            )
          )}
        </article>

        <p className="text-center text-xs text-slate-400 print:hidden">
          Powered by PayNudge
        </p>
      </div>
    </main>
  )
}
