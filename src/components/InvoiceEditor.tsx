'use client'

import { useState, useTransition } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  createInvoiceAction,
  logReminderAction,
  markInvoicePaidAction,
  updateInvoiceAction,
} from '@/app/actions/invoices'
import {
  INVOICE_STATUS_LIST,
  computeInvoiceTotals,
  formatCurrency,
  roundCurrency,
} from '@/lib/invoice-math'
import { ClaudeBadge, StatusBadge } from './StatusBadge'
import type { Invoice, InvoiceStatus, LineItem, ReminderLog } from '@/lib/types'

interface Props {
  mode: 'create' | 'edit'
  initialInvoice?: Invoice
  reminders?: ReminderLog[]
  appUrl?: string
}

function defaultDueDate(): string {
  return new Date(Date.now() + 7 * 86400 * 1000).toISOString().slice(0, 10)
}

export default function InvoiceEditor({
  mode,
  initialInvoice,
  reminders = [],
  appUrl = '',
}: Props) {
  const router = useRouter()
  const [isSaving, startSaving] = useTransition()
  const [isActionRunning, startAction] = useTransition()

  const [clientName, setClientName] = useState(initialInvoice?.client_name ?? '')
  const [clientEmail, setClientEmail] = useState(initialInvoice?.client_email ?? '')
  const [currency, setCurrency] = useState(initialInvoice?.currency ?? 'INR')
  const [dueDate, setDueDate] = useState(initialInvoice?.due_date ?? defaultDueDate())
  const [taxPercent, setTaxPercent] = useState<number>(
    Number(initialInvoice?.tax_percent ?? 18)
  )
  const [status, setStatus] = useState<InvoiceStatus>(
    initialInvoice?.status ?? 'sent'
  )
  const [notes, setNotes] = useState(initialInvoice?.notes ?? '')
  const [items, setItems] = useState<LineItem[]>(
    initialInvoice?.line_items?.length
      ? initialInvoice.line_items
      : [{ description: '', qty: 1, unit_price: 0 }]
  )

  const [reminderNote, setReminderNote] = useState('')
  const [copiedLink, setCopiedLink] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [feedback, setFeedback] = useState<string | null>(null)

  const { subtotal, tax_amount, total } = computeInvoiceTotals(
    items,
    Number.isFinite(taxPercent) ? taxPercent : 0
  )

  const publicPath = initialInvoice ? `/i/${initialInvoice.public_slug}` : ''
  const fullPublicUrl = initialInvoice
    ? `${appUrl.replace(/\/+$/, '')}${publicPath}`
    : ''

  function updateItem(index: number, patch: Partial<LineItem>) {
    setItems(prev => prev.map((it, i) => (i === index ? { ...it, ...patch } : it)))
  }

  function addItem() {
    setItems(prev => [...prev, { description: '', qty: 1, unit_price: 0 }])
  }

  function removeItem(index: number) {
    setItems(prev => (prev.length <= 1 ? prev : prev.filter((_, i) => i !== index)))
  }

  function handleSave(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    setFeedback(null)

    const payload = {
      client_name: clientName,
      client_email: clientEmail,
      currency,
      items,
      tax_percent: Number.isFinite(taxPercent) ? taxPercent : 0,
      due_date: dueDate,
      notes: notes || null,
      status,
    }

    startSaving(async () => {
      if (mode === 'create') {
        const res = await createInvoiceAction(payload)
        if (res.error || !res.id) {
          setError(res.error ?? 'Failed to create invoice.')
          return
        }
        router.push(`/dashboard/invoices/${res.id}`)
        router.refresh()
        return
      }

      if (!initialInvoice) return
      const res = await updateInvoiceAction(initialInvoice.id, payload)
      if (res.error) {
        setError(res.error)
        return
      }
      setFeedback('Invoice changes saved.')
      router.refresh()
    })
  }

  function handleMarkPaid() {
    if (!initialInvoice) return
    setError(null)
    setFeedback(null)
    startAction(async () => {
      const res = await markInvoicePaidAction(initialInvoice.id)
      if (res.error) {
        setError(res.error)
        return
      }
      setStatus('paid')
      setFeedback('Invoice marked as paid.')
      router.refresh()
    })
  }

  function handleLogReminder() {
    if (!initialInvoice) return
    setError(null)
    setFeedback(null)
    startAction(async () => {
      const res = await logReminderAction(initialInvoice.id, reminderNote)
      if (res.error) {
        setError(res.error)
        router.refresh()
        return
      }
      setReminderNote('')
      setFeedback(res.message ?? 'Reminder recorded.')
      router.refresh()
    })
  }

  async function handleCopyLink() {
    if (!fullPublicUrl) return
    try {
      await navigator.clipboard.writeText(fullPublicUrl)
      setCopiedLink(true)
      setTimeout(() => setCopiedLink(false), 2000)
    } catch {
      // Ignore clipboard failure
    }
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
            <Link href="/dashboard/invoices" className="hover:text-slate-900">
              ← Back to invoices
            </Link>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              {mode === 'create' ? 'New Invoice' : initialInvoice?.number}
            </h1>
            {mode === 'edit' && initialInvoice && (
              <>
                <StatusBadge status={status} />
                {initialInvoice.created_via === 'mcp' && <ClaudeBadge />}
              </>
            )}
          </div>
        </div>

        {mode === 'edit' && initialInvoice && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleCopyLink}
              className="px-3 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold transition-colors"
            >
              {copiedLink ? 'Link copied!' : 'Copy public link'}
            </button>
            <Link
              href={publicPath}
              target="_blank"
              className="px-3 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold transition-colors"
            >
              Open public page ↗
            </Link>
          </div>
        )}
      </div>

      {error && (
        <p className="text-sm text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-4 py-3">
          {error}
        </p>
      )}
      {feedback && (
        <p className="text-sm text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-xl px-4 py-3">
          {feedback}
        </p>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        {/* Main Edit Form */}
        <form
          onSubmit={handleSave}
          className="lg:col-span-2 bg-white rounded-xl border border-slate-200 shadow-2xs p-6 space-y-6"
        >
          {/* Client + Metadata */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium uppercase tracking-wider text-slate-500 mb-1">
                Client Name *
              </label>
              <input
                type="text"
                required
                value={clientName}
                onChange={e => setClientName(e.target.value)}
                placeholder="Acme Tech Pvt Ltd"
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500"
              />
            </div>

            <div>
              <label className="block text-xs font-medium uppercase tracking-wider text-slate-500 mb-1">
                Client Email
              </label>
              <input
                type="email"
                value={clientEmail}
                onChange={e => setClientEmail(e.target.value)}
                placeholder="accounts@client.com"
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500"
              />
            </div>

            <div>
              <label className="block text-xs font-medium uppercase tracking-wider text-slate-500 mb-1">
                Due Date *
              </label>
              <input
                type="date"
                required
                value={dueDate}
                onChange={e => setDueDate(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium uppercase tracking-wider text-slate-500 mb-1">
                  Currency
                </label>
                <select
                  value={currency}
                  onChange={e => setCurrency(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500"
                >
                  <option value="INR">INR (₹)</option>
                  <option value="USD">USD ($)</option>
                  <option value="EUR">EUR (€)</option>
                  <option value="GBP">GBP (£)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium uppercase tracking-wider text-slate-500 mb-1">
                  Status
                </label>
                <select
                  value={status}
                  onChange={e => setStatus(e.target.value as InvoiceStatus)}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500"
                >
                  {INVOICE_STATUS_LIST.map(st => (
                    <option key={st} value={st}>
                      {st.replace('_', ' ')}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* Line Items */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900">Line Items</h2>
              <button
                type="button"
                onClick={addItem}
                className="text-xs font-semibold text-indigo-600 hover:text-indigo-700 px-2.5 py-1 rounded-md hover:bg-indigo-50 transition-colors"
              >
                + Add item
              </button>
            </div>

            <div className="space-y-2.5">
              {items.map((item, idx) => {
                const lineAmount = roundCurrency(
                  (Number(item.qty) || 0) * (Number(item.unit_price) || 0)
                )
                return (
                  <div
                    key={idx}
                    className="grid grid-cols-12 gap-2 items-center bg-slate-50/70 border border-slate-200 rounded-lg p-2.5"
                  >
                    <div className="col-span-12 sm:col-span-5">
                      <input
                        type="text"
                        required
                        value={item.description}
                        onChange={e => updateItem(idx, { description: e.target.value })}
                        placeholder="Service or deliverable"
                        className="w-full rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500"
                      />
                    </div>
                    <div className="col-span-4 sm:col-span-2">
                      <input
                        type="number"
                        required
                        min="0.01"
                        step="any"
                        value={item.qty}
                        onChange={e =>
                          updateItem(idx, { qty: Number(e.target.value) || 0 })
                        }
                        aria-label="Quantity"
                        className="w-full rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-sm text-slate-900 tabular-nums focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500"
                      />
                    </div>
                    <div className="col-span-5 sm:col-span-2">
                      <input
                        type="number"
                        required
                        min="0"
                        step="any"
                        value={item.unit_price}
                        onChange={e =>
                          updateItem(idx, { unit_price: Number(e.target.value) || 0 })
                        }
                        aria-label="Unit price"
                        className="w-full rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-sm text-slate-900 tabular-nums focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500"
                      />
                    </div>
                    <div className="col-span-2 sm:col-span-2 text-right text-xs font-semibold text-slate-700 tabular-nums pr-1">
                      {formatCurrency(lineAmount, currency)}
                    </div>
                    <div className="col-span-1 text-right">
                      <button
                        type="button"
                        onClick={() => removeItem(idx)}
                        disabled={items.length <= 1}
                        title="Remove line item"
                        className="text-slate-400 hover:text-rose-600 disabled:opacity-30 px-1.5 py-1 text-sm"
                      >
                        ×
                      </button>
                    </div>
                  </div>
                )
              })}
            </div>
          </div>

          {/* Tax + Totals + Notes */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 pt-2 border-t border-slate-100">
            <div>
              <label className="block text-xs font-medium uppercase tracking-wider text-slate-500 mb-1">
                Notes / Payment Terms
              </label>
              <textarea
                rows={3}
                value={notes}
                onChange={e => setNotes(e.target.value)}
                placeholder="Pay via UPI or NEFT within 7 days."
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500"
              />
            </div>

            <div className="bg-slate-50 rounded-xl border border-slate-200 p-4 space-y-2.5 text-sm">
              <div className="flex items-center justify-between text-slate-600">
                <span>Subtotal</span>
                <span className="font-medium text-slate-900 tabular-nums">
                  {formatCurrency(subtotal, currency)}
                </span>
              </div>

              <div className="flex items-center justify-between gap-2 text-slate-600">
                <label htmlFor="tax_percent" className="flex items-center gap-1.5">
                  <span>GST / Tax (%)</span>
                  <input
                    id="tax_percent"
                    type="number"
                    min="0"
                    max="100"
                    step="0.5"
                    value={taxPercent}
                    onChange={e => setTaxPercent(Number(e.target.value) || 0)}
                    className="w-16 rounded border border-slate-200 bg-white px-2 py-0.5 text-xs text-slate-900 tabular-nums"
                  />
                </label>
                <span className="font-medium text-slate-900 tabular-nums">
                  {formatCurrency(tax_amount, currency)}
                </span>
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-slate-200 text-base font-bold text-slate-900">
                <span>Total</span>
                <span className="tabular-nums">{formatCurrency(total, currency)}</span>
              </div>
            </div>
          </div>

          <div className="flex justify-end gap-3">
            <Link
              href="/dashboard/invoices"
              className="px-4 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-sm font-medium transition-colors"
            >
              Cancel
            </Link>
            <button
              type="submit"
              disabled={isSaving}
              className="px-5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white text-sm font-semibold shadow-2xs transition-colors"
            >
              {isSaving
                ? 'Saving…'
                : mode === 'create'
                  ? 'Create Invoice'
                  : 'Save Changes'}
            </button>
          </div>
        </form>

        {/* Sidebar: Quick Actions + Reminder History (Edit Mode) */}
        {mode === 'edit' && initialInvoice && (
          <div className="space-y-6">
            <div className="bg-white rounded-xl border border-slate-200 shadow-2xs p-5 space-y-4">
              <h2 className="text-sm font-semibold text-slate-900">Quick Actions</h2>

              {status !== 'paid' ? (
                <button
                  type="button"
                  onClick={handleMarkPaid}
                  disabled={isActionRunning}
                  className="w-full py-2 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-sm font-semibold transition-colors"
                >
                  {isActionRunning ? 'Updating…' : 'Mark as Paid'}
                </button>
              ) : (
                <p className="text-xs text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2">
                  Paid on{' '}
                  {initialInvoice.paid_at
                    ? new Date(initialInvoice.paid_at).toLocaleDateString('en-IN')
                    : 'recorded'}
                </p>
              )}

              {status !== 'paid' && (
                <div className="pt-3 border-t border-slate-100 space-y-2.5">
                  <label className="block text-xs font-medium text-slate-600">
                    Send payment reminder
                  </label>
                  <input
                    type="text"
                    value={reminderNote}
                    onChange={e => setReminderNote(e.target.value)}
                    placeholder="Optional note / message"
                    className="w-full rounded-lg border border-slate-200 px-3 py-1.5 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500"
                  />
                  <button
                    type="button"
                    onClick={handleLogReminder}
                    disabled={isActionRunning}
                    className="w-full py-2 px-4 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 disabled:opacity-60 text-slate-800 text-xs font-semibold transition-colors"
                  >
                    {isActionRunning ? 'Sending…' : 'Send reminder'}
                  </button>
                </div>
              )}
            </div>

            <div className="bg-white rounded-xl border border-slate-200 shadow-2xs p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-slate-900">
                  Reminder History
                </h2>
                <span className="text-xs text-slate-400">{reminders.length}</span>
              </div>

              {reminders.length === 0 ? (
                <p className="text-xs text-slate-400">
                  No reminders logged for this invoice yet.
                </p>
              ) : (
                <ul className="space-y-2.5">
                  {reminders.map(r => {
                    const inferredStatus =
                      r.status ??
                      (r.note?.startsWith('[sent]')
                        ? 'sent'
                        : r.note?.startsWith('[failed]')
                          ? 'failed'
                          : r.note?.startsWith('[skipped]')
                            ? 'skipped'
                            : 'logged')
                    const badgeColor =
                      inferredStatus === 'sent'
                        ? 'bg-emerald-50 text-emerald-700'
                        : inferredStatus === 'failed'
                          ? 'bg-rose-50 text-rose-700'
                          : inferredStatus === 'skipped'
                            ? 'bg-amber-50 text-amber-700'
                            : 'bg-slate-200/70 text-slate-700'
                    return (
                      <li
                        key={r.id}
                        className="rounded-lg bg-slate-50 border border-slate-100 px-3 py-2 text-xs space-y-1"
                      >
                        <div className="flex items-center justify-between gap-2 text-slate-500">
                          <span
                            className={`px-1.5 py-0.5 rounded text-[10px] font-semibold uppercase tracking-wide ${badgeColor}`}
                          >
                            {inferredStatus}
                          </span>
                          <span>
                            {new Date(r.sent_at).toLocaleString('en-IN', {
                              dateStyle: 'medium',
                              timeStyle: 'short',
                            })}
                          </span>
                        </div>
                        {r.note && <p className="text-slate-700">{r.note}</p>}
                      </li>
                    )
                  })}
                </ul>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
