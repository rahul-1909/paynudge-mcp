'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import {
  INVOICE_STATUS_LIST,
  computeInvoiceTotals,
  formatCurrency,
  isInvoicePastDue,
} from '@/lib/invoice-math'
import { ClaudeBadge, StatusBadge } from './StatusBadge'
import type { Invoice, InvoiceStatus } from '@/lib/types'

interface Props {
  invoices: Invoice[]
  emptyHint?: string
}

export default function DashboardInvoicesTable({
  invoices,
  emptyHint = 'No invoices yet. Create one or ask Claude via MCP.',
}: Props) {
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<'all' | InvoiceStatus>('all')

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return invoices.filter(inv => {
      if (statusFilter !== 'all' && inv.status !== statusFilter) {
        return false
      }
      if (!q) return true
      return (
        inv.number.toLowerCase().includes(q) ||
        inv.client_name.toLowerCase().includes(q) ||
        (inv.client_email || '').toLowerCase().includes(q)
      )
    })
  }, [invoices, search, statusFilter])

  return (
    <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden">
      {/* Toolbar */}
      <div className="px-4 sm:px-6 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-sm">
          <input
            type="search"
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Search invoice #, client, or email…"
            className="w-full rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500"
          />
        </div>

        <div className="flex items-center gap-2">
          <label htmlFor="status-filter" className="text-xs font-medium text-slate-500">
            Status:
          </label>
          <select
            id="status-filter"
            value={statusFilter}
            onChange={e => setStatusFilter(e.target.value as 'all' | InvoiceStatus)}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500"
          >
            <option value="all">All ({invoices.length})</option>
            {INVOICE_STATUS_LIST.map(st => (
              <option key={st} value={st}>
                {st.replace('_', ' ')}
              </option>
            ))}
          </select>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="px-6 py-12 text-center text-slate-400 text-sm">
          {invoices.length === 0 ? emptyHint : 'No invoices match your filter.'}
        </div>
      ) : (
        <>
          {/* Mobile card list */}
          <div className="divide-y divide-slate-100 sm:hidden">
            {filtered.map(inv => {
              const items = Array.isArray(inv.line_items) ? inv.line_items : []
              const { total } = computeInvoiceTotals(items, Number(inv.tax_percent) || 0)
              const pastDue = isInvoicePastDue(inv)

              return (
                <div key={inv.id} className="p-4 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <Link
                        href={`/dashboard/invoices/${inv.id}`}
                        className="font-mono text-sm font-semibold text-indigo-600 hover:underline"
                      >
                        {inv.number}
                      </Link>
                      <p className="text-sm font-medium text-slate-900 mt-0.5">
                        {inv.client_name}
                      </p>
                      {inv.client_email && (
                        <p className="text-xs text-slate-500">{inv.client_email}</p>
                      )}
                    </div>
                    <div className="text-right">
                      <p className="text-sm font-semibold text-slate-900">
                        {formatCurrency(total, inv.currency)}
                      </p>
                      <p
                        className={`text-xs mt-0.5 ${
                          pastDue ? 'text-rose-600 font-medium' : 'text-slate-500'
                        }`}
                      >
                        Due {inv.due_date}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <StatusBadge status={inv.status} />
                      {inv.created_via === 'mcp' && <ClaudeBadge />}
                    </div>
                    <div className="flex items-center gap-3 text-xs font-medium">
                      <Link
                        href={`/i/${inv.public_slug}`}
                        target="_blank"
                        className="text-slate-500 hover:text-slate-800"
                      >
                        Public ↗
                      </Link>
                      <Link
                        href={`/dashboard/invoices/${inv.id}`}
                        className="text-indigo-600 hover:text-indigo-700"
                      >
                        Edit →
                      </Link>
                    </div>
                  </div>
                </div>
              )
            })}
          </div>

          {/* Desktop table */}
          <div className="hidden sm:block overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50/80 text-xs font-medium uppercase tracking-wider text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="text-left px-6 py-3">Invoice</th>
                  <th className="text-left px-6 py-3">Client</th>
                  <th className="text-right px-6 py-3">Amount</th>
                  <th className="text-left px-6 py-3">Due Date</th>
                  <th className="text-left px-6 py-3">Status</th>
                  <th className="text-right px-6 py-3">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map(inv => {
                  const items = Array.isArray(inv.line_items) ? inv.line_items : []
                  const { total } = computeInvoiceTotals(items, Number(inv.tax_percent) || 0)
                  const pastDue = isInvoicePastDue(inv)

                  return (
                    <tr
                      key={inv.id}
                      className="hover:bg-slate-50/70 transition-colors"
                    >
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="flex items-center gap-2">
                          <Link
                            href={`/dashboard/invoices/${inv.id}`}
                            className="font-mono font-semibold text-slate-900 hover:text-indigo-600"
                          >
                            {inv.number}
                          </Link>
                          {inv.created_via === 'mcp' && <ClaudeBadge />}
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        <div className="font-medium text-slate-900">{inv.client_name}</div>
                        {inv.client_email && (
                          <div className="text-xs text-slate-500">{inv.client_email}</div>
                        )}
                      </td>
                      <td className="px-6 py-4 text-right font-semibold text-slate-900 whitespace-nowrap tabular-nums">
                        {formatCurrency(total, inv.currency)}
                      </td>
                      <td
                        className={`px-6 py-4 whitespace-nowrap tabular-nums ${
                          pastDue ? 'text-rose-600 font-medium' : 'text-slate-600'
                        }`}
                      >
                        {inv.due_date}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <StatusBadge status={inv.status} />
                      </td>
                      <td className="px-6 py-4 text-right whitespace-nowrap space-x-3 text-xs font-medium">
                        <Link
                          href={`/i/${inv.public_slug}`}
                          target="_blank"
                          className="text-slate-500 hover:text-slate-900"
                        >
                          Public link ↗
                        </Link>
                        <Link
                          href={`/dashboard/invoices/${inv.id}`}
                          className="text-indigo-600 hover:text-indigo-700"
                        >
                          Manage
                        </Link>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  )
}
