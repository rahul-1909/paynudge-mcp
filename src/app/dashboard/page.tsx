import Link from 'next/link'
import { createSupabaseServerClient } from '@/lib/supabase/server'
import {
  INVOICE_STATUS_LIST,
  STATUS_META,
  computeWorkspaceSummary,
  formatCurrency,
} from '@/lib/invoice-math'
import DashboardInvoicesTable from '@/components/DashboardInvoicesTable'
import RunRemindersButton from '@/components/RunRemindersButton'
import type { Invoice, Workspace } from '@/lib/types'

export const instant = false

export default async function DashboardPage() {
  const supabase = await createSupabaseServerClient()

  const [{ data: workspace }, { data: invoices }] = (await Promise.all([
    supabase.from('workspaces').select('id, name, business_name').single(),
    supabase
      .from('invoices')
      .select('*')
      .order('created_at', { ascending: false }),
  ])) as [{ data: Pick<Workspace, 'id' | 'name' | 'business_name'> | null }, { data: Invoice[] | null }]

  const allInvoices = invoices ?? []
  const summary = computeWorkspaceSummary(allInvoices)
  const primaryCurrency = allInvoices[0]?.currency || 'INR'

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            {workspace?.business_name || workspace?.name || 'Dashboard'}
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Track invoices, payment links, and Claude MCP activity.{' '}
            <Link
              href="/dashboard/settings"
              className="text-indigo-600 hover:underline font-medium"
            >
              MCP &amp; UPI Settings →
            </Link>
          </p>
        </div>

        <div className="flex flex-wrap items-start gap-2.5">
          <RunRemindersButton />
          <Link
            href="/dashboard/invoices/new"
            className="inline-flex items-center justify-center rounded-lg bg-indigo-600 hover:bg-indigo-700 px-4 py-2 text-sm font-semibold text-white shadow-2xs transition-colors"
          >
            + New Invoice
          </Link>
        </div>
      </div>

      {/* Primary KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-xl border border-slate-200 shadow-2xs p-5">
          <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
            Outstanding
          </p>
          <p className="text-2xl sm:text-3xl font-bold text-slate-900 mt-1.5 tabular-nums">
            {formatCurrency(summary.total_outstanding, primaryCurrency)}
          </p>
          <p className="text-xs text-slate-400 mt-1">
            Awaiting payment across open invoices
          </p>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 shadow-2xs p-5">
          <p className="text-xs font-medium uppercase tracking-wider text-rose-600">
            Overdue
          </p>
          <p className="text-2xl sm:text-3xl font-bold text-rose-600 mt-1.5 tabular-nums">
            {formatCurrency(summary.overdue_amount, primaryCurrency)}
          </p>
          <p className="text-xs text-slate-400 mt-1">
            Past due date or marked overdue
          </p>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 shadow-2xs p-5">
          <p className="text-xs font-medium uppercase tracking-wider text-emerald-700">
            Paid This Month
          </p>
          <p className="text-2xl sm:text-3xl font-bold text-emerald-700 mt-1.5 tabular-nums">
            {formatCurrency(summary.paid_this_month, primaryCurrency)}
          </p>
          <p className="text-xs text-slate-400 mt-1">
            Collected in {summary.month}
          </p>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 shadow-2xs p-5">
          <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
            By Status ({summary.total_invoices})
          </p>
          <div className="mt-2.5 flex flex-wrap gap-1.5">
            {INVOICE_STATUS_LIST.map(st => {
              const count = summary.count_by_status[st] ?? 0
              return (
                <span
                  key={st}
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium ${STATUS_META[st].badgeClass}`}
                >
                  <span>{STATUS_META[st].label}:</span>
                  <span className="font-semibold">{count}</span>
                </span>
              )
            })}
          </div>
        </div>
      </div>

      {/* Searchable, filterable invoices table */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-slate-900">Invoices</h2>
          <Link
            href="/dashboard/invoices"
            className="text-xs font-medium text-indigo-600 hover:underline"
          >
            View all →
          </Link>
        </div>
        <DashboardInvoicesTable invoices={allInvoices} />
      </div>
    </div>
  )
}
