import Link from 'next/link'
import { createSupabaseServerClient } from '@/lib/supabase/server'
import DashboardInvoicesTable from '@/components/DashboardInvoicesTable'
import type { Invoice } from '@/lib/types'

export const instant = false

export default async function InvoicesPage() {
  const supabase = await createSupabaseServerClient()
  const { data: invoices } = (await supabase
    .from('invoices')
    .select('*')
    .order('created_at', { ascending: false })) as { data: Invoice[] | null }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Invoices
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Create, edit, log reminders, and manage payment status.
          </p>
        </div>

        <Link
          href="/dashboard/invoices/new"
          className="inline-flex items-center justify-center rounded-lg bg-indigo-600 hover:bg-indigo-700 px-4 py-2 text-sm font-semibold text-white shadow-2xs transition-colors"
        >
          + New Invoice
        </Link>
      </div>

      <DashboardInvoicesTable invoices={invoices ?? []} />
    </div>
  )
}
