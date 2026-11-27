'use server'

import { randomBytes } from 'node:crypto'
import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { createSupabaseServerClient } from '@/lib/supabase/server'
import { createSupabaseServiceClient } from '@/lib/supabase/service'
import { isValidIsoDate } from '@/lib/invoice-math'
import {
  runReminders,
  sendInvoiceReminder,
  type RunRemindersSummary,
} from '@/lib/reminders'
import type { Invoice, InvoiceStatus, LineItem } from '@/lib/types'

const lineItemSchema = z.object({
  description: z.string().trim().min(1, 'Line item description is required').max(500),
  qty: z.number().positive('Quantity must be greater than 0').max(1_000_000),
  unit_price: z.number().nonnegative('Unit price cannot be negative').max(1_000_000_000),
})

const invoiceInputSchema = z.object({
  client_name: z.string().trim().min(1, 'Client name is required').max(200),
  client_email: z
    .union([z.string().trim().email('Invalid client email').max(320), z.literal('')])
    .optional()
    .default(''),
  currency: z.string().trim().min(3).max(10).default('INR'),
  items: z.array(lineItemSchema).min(1, 'Add at least one line item').max(100),
  tax_percent: z.number().min(0).max(100).default(0),
  due_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Due date must be YYYY-MM-DD'),
  notes: z.string().trim().max(2000).optional().nullable(),
  status: z
    .enum(['draft', 'sent', 'viewed', 'payment_claimed', 'paid', 'overdue'])
    .default('sent'),
})

export type InvoiceFormPayload = {
  client_name: string
  client_email: string
  currency: string
  items: LineItem[]
  tax_percent: number
  due_date: string
  notes: string | null
  status: InvoiceStatus
}

async function getAuthedWorkspaceId() {
  const supabase = await createSupabaseServerClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return { supabase, workspaceId: null, error: 'Not authenticated.' }

  const { data: workspace, error } = await supabase
    .from('workspaces')
    .select('id')
    .eq('owner_user_id', user.id)
    .single()

  if (error || !workspace) {
    return { supabase, workspaceId: null, error: 'Workspace not found.' }
  }
  return { supabase, workspaceId: workspace.id as string, error: null }
}

async function findFallbackInvoiceNumber(
  supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>,
  workspaceId: string
): Promise<string> {
  const { data } = await supabase
    .from('invoices')
    .select('number')
    .eq('workspace_id', workspaceId)

  let maxNum = 0
  for (const row of data ?? []) {
    const match = /^INV-(\d+)$/i.exec(String(row.number ?? ''))
    if (match) {
      maxNum = Math.max(maxNum, Number.parseInt(match[1], 10))
    }
  }
  return `INV-${String(maxNum + 1).padStart(4, '0')}`
}

export async function createInvoiceAction(
  payload: InvoiceFormPayload
): Promise<{ id?: string; error?: string }> {
  const parsed = invoiceInputSchema.safeParse(payload)
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? 'Invalid invoice fields.' }
  }
  if (!isValidIsoDate(parsed.data.due_date)) {
    return { error: 'Invalid calendar due date.' }
  }

  const { supabase, workspaceId, error: authError } = await getAuthedWorkspaceId()
  if (!workspaceId) {
    return { error: authError ?? 'Unauthorized' }
  }

  const { data: nextNum, error: rpcError } = await supabase.rpc(
    'next_invoice_number',
    { p_workspace_id: workspaceId }
  )
  if (rpcError || typeof nextNum !== 'string' || !nextNum) {
    return { error: `Could not generate invoice number: ${rpcError?.message ?? 'unknown error'}` }
  }

  const publicSlug = randomBytes(16).toString('hex')
  const baseRow = {
    workspace_id: workspaceId,
    number: nextNum,
    client_name: parsed.data.client_name,
    client_email: parsed.data.client_email ?? '',
    currency: parsed.data.currency.toUpperCase(),
    line_items: parsed.data.items,
    tax_percent: parsed.data.tax_percent,
    notes: parsed.data.notes?.trim() || null,
    due_date: parsed.data.due_date,
    status: parsed.data.status,
    paid_at: parsed.data.status === 'paid' ? new Date().toISOString() : null,
    public_slug: publicSlug,
    created_via: 'dashboard' as const,
  }

  let insertRes = await supabase
    .from('invoices')
    .insert(baseRow)
    .select('id')
    .single()

  if (insertRes.error?.code === '23505') {
    const fallbackNum = await findFallbackInvoiceNumber(supabase, workspaceId)
    insertRes = await supabase
      .from('invoices')
      .insert({ ...baseRow, number: fallbackNum })
      .select('id')
      .single()
  }

  if (insertRes.error || !insertRes.data) {
    return { error: `Failed to create invoice: ${insertRes.error?.message ?? 'unknown error'}` }
  }

  revalidatePath('/dashboard')
  revalidatePath('/dashboard/invoices')
  return { id: insertRes.data.id }
}

export async function updateInvoiceAction(
  invoiceId: string,
  payload: InvoiceFormPayload
): Promise<{ ok?: boolean; error?: string }> {
  const parsed = invoiceInputSchema.safeParse(payload)
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? 'Invalid invoice fields.' }
  }
  if (!isValidIsoDate(parsed.data.due_date)) {
    return { error: 'Invalid calendar due date.' }
  }

  const { supabase, workspaceId, error: authError } = await getAuthedWorkspaceId()
  if (!workspaceId) {
    return { error: authError ?? 'Unauthorized' }
  }

  const { data: existing, error: fetchError } = await supabase
    .from('invoices')
    .select('id, paid_at, public_slug')
    .eq('id', invoiceId)
    .eq('workspace_id', workspaceId)
    .single()

  if (fetchError || !existing) {
    return { error: 'Invoice not found.' }
  }

  const updates: Record<string, unknown> = {
    client_name: parsed.data.client_name,
    client_email: parsed.data.client_email ?? '',
    currency: parsed.data.currency.toUpperCase(),
    line_items: parsed.data.items,
    tax_percent: parsed.data.tax_percent,
    due_date: parsed.data.due_date,
    notes: parsed.data.notes?.trim() || null,
    status: parsed.data.status,
  }

  if (parsed.data.status === 'paid' && !existing.paid_at) {
    updates.paid_at = new Date().toISOString()
  } else if (parsed.data.status !== 'paid' && existing.paid_at) {
    updates.paid_at = null
  }

  const { error } = await supabase
    .from('invoices')
    .update(updates)
    .eq('id', invoiceId)
    .eq('workspace_id', workspaceId)

  if (error) {
    return { error: `Failed to update invoice: ${error.message}` }
  }

  revalidatePath('/dashboard')
  revalidatePath('/dashboard/invoices')
  revalidatePath(`/dashboard/invoices/${invoiceId}`)
  revalidatePath(`/i/${existing.public_slug}`)
  return { ok: true }
}

export async function markInvoicePaidAction(
  invoiceId: string
): Promise<{ ok?: boolean; error?: string }> {
  const { supabase, workspaceId, error: authError } = await getAuthedWorkspaceId()
  if (!workspaceId) {
    return { error: authError ?? 'Unauthorized' }
  }

  const { data, error } = await supabase
    .from('invoices')
    .update({ status: 'paid', paid_at: new Date().toISOString() })
    .eq('id', invoiceId)
    .eq('workspace_id', workspaceId)
    .select('public_slug')
    .single()

  if (error || !data) {
    return { error: `Failed to mark paid: ${error?.message ?? 'not found'}` }
  }

  revalidatePath('/dashboard')
  revalidatePath('/dashboard/invoices')
  revalidatePath(`/dashboard/invoices/${invoiceId}`)
  revalidatePath(`/i/${data.public_slug}`)
  return { ok: true }
}

export async function logReminderAction(
  invoiceId: string,
  note?: string
): Promise<{ ok?: boolean; status?: string; message?: string; error?: string }> {
  const { supabase, workspaceId, error: authError } = await getAuthedWorkspaceId()
  if (!workspaceId) {
    return { error: authError ?? 'Unauthorized' }
  }

  const [{ data: invoice, error: findErr }, { data: workspace }] =
    await Promise.all([
      supabase
        .from('invoices')
        .select('*')
        .eq('id', invoiceId)
        .eq('workspace_id', workspaceId)
        .single(),
      supabase
        .from('workspaces')
        .select('name, business_name')
        .eq('id', workspaceId)
        .single(),
    ])

  if (findErr || !invoice) {
    return { error: 'Invoice not found.' }
  }
  const typedInvoice = invoice as Invoice
  if (typedInvoice.status === 'paid') {
    return { error: 'Invoice is already paid.' }
  }

  const service = createSupabaseServiceClient()
  const workspaceName =
    workspace?.business_name || workspace?.name || 'PayNudge'

  const result = await sendInvoiceReminder({
    supabase: service,
    invoice: typedInvoice,
    workspaceName,
    message: note,
  })

  revalidatePath('/dashboard')
  revalidatePath('/dashboard/invoices')
  revalidatePath(`/dashboard/invoices/${typedInvoice.id}`)

  if (result.status === 'failed' || result.status === 'skipped') {
    return { error: result.reason ?? result.note, status: result.status }
  }

  return {
    ok: true,
    status: result.status,
    message: result.email_sent
      ? `Reminder email sent to ${typedInvoice.client_email}.`
      : result.note,
  }
}

export async function runWorkspaceRemindersAction(): Promise<{
  summary?: RunRemindersSummary
  error?: string
}> {
  const { workspaceId, error: authError } = await getAuthedWorkspaceId()
  if (!workspaceId) {
    return { error: authError ?? 'Unauthorized' }
  }

  try {
    const summary = await runReminders(workspaceId)
    revalidatePath('/dashboard')
    revalidatePath('/dashboard/invoices')
    return { summary }
  } catch (err) {
    return {
      error:
        err instanceof Error ? err.message : 'Failed to run workspace reminders.',
    }
  }
}
