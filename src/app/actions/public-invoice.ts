'use server'

import { revalidatePath } from 'next/cache'
import { createSupabaseServiceClient } from '@/lib/supabase/service'

export async function claimInvoicePaymentAction(
  publicSlug: string
): Promise<{ ok?: boolean; error?: string }> {
  const slug = publicSlug.trim()
  if (!slug || !/^[a-zA-Z0-9_-]{16,}$/.test(slug)) {
    return { error: 'Invalid invoice link.' }
  }

  const supabase = createSupabaseServiceClient()
  const { data: invoice, error: findErr } = await supabase
    .from('invoices')
    .select('id, status')
    .eq('public_slug', slug)
    .maybeSingle()

  if (findErr || !invoice) {
    return { error: 'Invoice not found.' }
  }

  if (invoice.status === 'paid') {
    return { error: 'This invoice is already marked as paid.' }
  }
  if (invoice.status === 'payment_claimed') {
    return { ok: true }
  }
  if (invoice.status === 'draft') {
    return { error: 'This invoice is still a draft.' }
  }

  const { error: updErr } = await supabase
    .from('invoices')
    .update({ status: 'payment_claimed' })
    .eq('id', invoice.id)
    .in('status', ['sent', 'viewed', 'overdue'])

  if (updErr) {
    return { error: 'Could not update payment status. Please try again.' }
  }

  revalidatePath(`/i/${slug}`)
  revalidatePath('/dashboard')
  revalidatePath('/dashboard/invoices')
  revalidatePath(`/dashboard/invoices/${invoice.id}`)
  return { ok: true }
}
