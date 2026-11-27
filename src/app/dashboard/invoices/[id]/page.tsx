import { notFound } from 'next/navigation'
import { createSupabaseServerClient } from '@/lib/supabase/server'
import { getAppUrl } from '@/lib/invoice-math'
import InvoiceEditor from '@/components/InvoiceEditor'
import type { Invoice, ReminderLog } from '@/lib/types'

export const instant = false

export default async function InvoiceDetailPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params
  const supabase = await createSupabaseServerClient()

  const { data: invoice } = (await supabase
    .from('invoices')
    .select('*')
    .eq('id', id)
    .maybeSingle()) as { data: Invoice | null }

  if (!invoice) {
    notFound()
  }

  const { data: reminders } = (await supabase
    .from('reminders_log')
    .select('*')
    .eq('invoice_id', invoice.id)
    .order('sent_at', { ascending: false })) as { data: ReminderLog[] | null }

  return (
    <InvoiceEditor
      mode="edit"
      initialInvoice={invoice}
      reminders={reminders ?? []}
      appUrl={getAppUrl()}
    />
  )
}
