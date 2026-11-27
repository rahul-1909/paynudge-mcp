import { randomBytes } from 'node:crypto'
import type { SupabaseClient } from '@supabase/supabase-js'
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { z } from 'zod'
import {
  formatInvoiceRecord,
  getAppUrl,
  isValidIsoDate,
  normalizeInvoiceNumber,
} from './invoice-math'
import type { Invoice, InvoiceStatus, LineItem, ReminderLog } from './types'

export interface WorkspaceContext {
  id: string
  name: string
  business_name: string
  gstin: string | null
  upi_id: string | null
}

const INVOICE_STATUSES = [
  'draft',
  'sent',
  'viewed',
  'payment_claimed',
  'paid',
  'overdue',
] as const

const lineItemInputSchema = z.object({
  description: z
    .string()
    .min(1)
    .max(500)
    .describe('Description of the service or deliverable.'),
  quantity: z
    .number()
    .positive()
    .max(1_000_000)
    .describe('Quantity or hours billed.'),
  unit_price: z
    .number()
    .nonnegative()
    .max(1_000_000_000)
    .describe('Price per unit in the invoice currency.'),
})

function ok(summary: string, data: Record<string, unknown>) {
  return {
    content: [
      {
        type: 'text' as const,
        text: `${summary}\n\n${JSON.stringify(data, null, 2)}`,
      },
    ],
    structuredContent: data,
  }
}

function fail(message: string) {
  return {
    content: [{ type: 'text' as const, text: message }],
    isError: true,
  }
}

function toStoredLineItems(
  items: Array<{ description: string; quantity: number; unit_price: number }>
): LineItem[] {
  return items.map(item => ({
    description: item.description.trim(),
    qty: item.quantity,
    unit_price: item.unit_price,
  }))
}

async function findInvoiceByNumber(
  supabase: SupabaseClient,
  workspaceId: string,
  rawNumber: string
): Promise<{ invoice?: Invoice; error?: string }> {
  const number = normalizeInvoiceNumber(rawNumber)
  if (!number) {
    return { error: 'Invoice number cannot be empty.' }
  }

  const { data, error } = await supabase
    .from('invoices')
    .select('*')
    .eq('workspace_id', workspaceId)
    .eq('number', number)
    .maybeSingle()

  if (error) {
    return { error: `Database error fetching invoice ${number}: ${error.message}` }
  }
  if (!data) {
    return { error: `Invoice ${number} was not found in this workspace.` }
  }
  return { invoice: data as Invoice }
}

async function generateNextInvoiceNumber(
  supabase: SupabaseClient,
  workspaceId: string
): Promise<{ number?: string; error?: string }> {
  const { data, error } = await supabase.rpc('next_invoice_number', {
    p_workspace_id: workspaceId,
  })
  if (error || typeof data !== 'string' || !data) {
    return {
      error: `Failed to generate invoice number: ${error?.message || 'unknown error'}`,
    }
  }
  return { number: data }
}

async function findMaxNextInvoiceNumber(
  supabase: SupabaseClient,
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

/**
 * Builds a stateless McpServer scoped strictly to one authenticated workspace.
 */
export function createPayNudgeMcpServer(
  supabase: SupabaseClient,
  workspace: WorkspaceContext
): McpServer {
  const server = new McpServer({
    name: 'paynudge-mcp',
    version: '1.0.0',
  })

  // 1. create_invoice
  server.registerTool(
    'create_invoice',
    {
      title: 'Create Invoice',
      description:
        'Create and issue a new invoice in PayNudge for a client. Automatically assigns the next sequential invoice number (e.g. INV-0001), computes subtotal/tax/total, generates a shareable public payment page URL (/i/<slug>), and marks the invoice as sent.',
      inputSchema: {
        client_name: z
          .string()
          .min(1)
          .max(200)
          .describe('Client person or company name.'),
        client_email: z
          .string()
          .email()
          .max(320)
          .optional()
          .describe('Optional client email address for sending reminders.'),
        items: z
          .array(lineItemInputSchema)
          .min(1)
          .max(100)
          .describe('Line items to bill, each with description, quantity, and unit_price.'),
        currency: z
          .string()
          .min(3)
          .max(10)
          .default('INR')
          .describe('3-letter ISO currency code (default: INR).'),
        tax_percent: z
          .number()
          .min(0)
          .max(100)
          .default(0)
          .describe('Tax percentage such as 18 for 18% GST (default: 0).'),
        due_date: z
          .string()
          .regex(/^\d{4}-\d{2}-\d{2}$/, 'due_date must be YYYY-MM-DD')
          .describe('Payment due date in ISO YYYY-MM-DD format.'),
        notes: z
          .string()
          .max(2000)
          .optional()
          .describe('Optional notes, payment terms, or UPI/bank instructions.'),
      },
    },
    async args => {
      const clientName = args.client_name.trim()
      if (!clientName) {
        return fail('client_name cannot be blank.')
      }
      if (!isValidIsoDate(args.due_date)) {
        return fail(`Invalid due_date "${args.due_date}". Use a valid YYYY-MM-DD date.`)
      }

      const lineItems = toStoredLineItems(args.items)
      if (lineItems.some(i => !i.description)) {
        return fail('Every line item must have a non-empty description.')
      }

      const currency = args.currency.trim().toUpperCase()
      const nextNumRes = await generateNextInvoiceNumber(supabase, workspace.id)
      if (nextNumRes.error || !nextNumRes.number) {
        return fail(nextNumRes.error ?? 'Could not allocate invoice number.')
      }

      const publicSlug = randomBytes(16).toString('hex')
      const basePayload = {
        workspace_id: workspace.id,
        number: nextNumRes.number,
        client_name: clientName,
        client_email: args.client_email?.trim() ?? '',
        currency,
        line_items: lineItems,
        tax_percent: args.tax_percent,
        notes: args.notes?.trim() || null,
        due_date: args.due_date,
        status: 'sent' as const,
        public_slug: publicSlug,
        created_via: 'mcp' as const,
      }

      let insertResult = await supabase
        .from('invoices')
        .insert(basePayload)
        .select('*')
        .single()

      // Recover cleanly if a deleted invoice left a count gap for next_invoice_number()
      if (insertResult.error?.code === '23505') {
        const fallbackNumber = await findMaxNextInvoiceNumber(supabase, workspace.id)
        insertResult = await supabase
          .from('invoices')
          .insert({ ...basePayload, number: fallbackNumber })
          .select('*')
          .single()
      }

      if (insertResult.error || !insertResult.data) {
        return fail(
          `Failed to create invoice: ${insertResult.error?.message || 'unknown database error'}`
        )
      }

      const formatted = formatInvoiceRecord(insertResult.data as Invoice, getAppUrl())
      return ok(
        `Created invoice ${formatted.number} for ${formatted.client_name} (${formatted.currency} ${formatted.total}). Shareable link: ${formatted.public_url}`,
        {
          invoice: formatted,
          number: formatted.number,
          subtotal: formatted.subtotal,
          tax_percent: formatted.tax_percent,
          tax_amount: formatted.tax_amount,
          total: formatted.total,
          public_url: formatted.public_url,
          dashboard_url: formatted.dashboard_url,
        }
      )
    }
  )

  // 2. list_invoices
  server.registerTool(
    'list_invoices',
    {
      title: 'List Invoices',
      description:
        'List invoices in the workspace, optionally filtered by status (draft, sent, viewed, payment_claimed, paid, overdue). Returns invoice numbers, clients, totals, due dates, statuses, and public payment URLs.',
      inputSchema: {
        status: z
          .enum(INVOICE_STATUSES)
          .optional()
          .describe('Filter by invoice status.'),
        limit: z
          .number()
          .int()
          .min(1)
          .max(100)
          .default(20)
          .describe('Max number of invoices to return (1-100, default: 20).'),
      },
    },
    async args => {
      let query = supabase
        .from('invoices')
        .select('*')
        .eq('workspace_id', workspace.id)
        .order('created_at', { ascending: false })
        .limit(args.limit)

      if (args.status) {
        query = query.eq('status', args.status)
      }

      const { data, error } = await query
      if (error) {
        return fail(`Failed to list invoices: ${error.message}`)
      }

      const appUrl = getAppUrl()
      const invoices = (data as Invoice[]).map(inv => formatInvoiceRecord(inv, appUrl))
      const summary =
        invoices.length === 0
          ? args.status
            ? `No invoices with status "${args.status}" found.`
            : 'No invoices found in this workspace.'
          : `Found ${invoices.length} invoice(s)${args.status ? ` with status "${args.status}"` : ''}.`

      return ok(summary, {
        count: invoices.length,
        invoices,
      })
    }
  )

  // 3. get_invoice
  server.registerTool(
    'get_invoice',
    {
      title: 'Get Invoice',
      description:
        'Retrieve complete details for a single invoice by its invoice number (e.g. INV-0001), including line items, tax, totals, public payment link, dashboard link, and reminder log history.',
      inputSchema: {
        number: z
          .string()
          .min(1)
          .max(50)
          .describe('Invoice number to fetch, e.g. INV-0001.'),
      },
    },
    async args => {
      const found = await findInvoiceByNumber(supabase, workspace.id, args.number)
      if (!found.invoice) {
        return fail(found.error!)
      }

      const { data: reminders, error: remError } = await supabase
        .from('reminders_log')
        .select('*')
        .eq('invoice_id', found.invoice.id)
        .order('sent_at', { ascending: false })

      if (remError) {
        return fail(`Failed to load reminder history: ${remError.message}`)
      }

      const formatted = formatInvoiceRecord(found.invoice, getAppUrl())
      return ok(
        `Invoice ${formatted.number} for ${formatted.client_name}: ${formatted.currency} ${formatted.total} (${formatted.status}), due ${formatted.due_date}.`,
        {
          invoice: formatted,
          reminders: (reminders ?? []) as ReminderLog[],
        }
      )
    }
  )

  // 4. update_invoice
  server.registerTool(
    'update_invoice',
    {
      title: 'Update Invoice',
      description:
        'Update partial fields of an existing invoice by its number (such as client_name, client_email, items, currency, tax_percent, due_date, notes, or status).',
      inputSchema: {
        number: z
          .string()
          .min(1)
          .max(50)
          .describe('Invoice number to update, e.g. INV-0001.'),
        client_name: z
          .string()
          .min(1)
          .max(200)
          .optional()
          .describe('Updated client name.'),
        client_email: z
          .union([z.string().email().max(320), z.literal('')])
          .optional()
          .describe('Updated client email, or empty string to clear.'),
        items: z
          .array(lineItemInputSchema)
          .min(1)
          .max(100)
          .optional()
          .describe('Replacement line items array.'),
        currency: z
          .string()
          .min(3)
          .max(10)
          .optional()
          .describe('Updated 3-letter ISO currency code.'),
        tax_percent: z
          .number()
          .min(0)
          .max(100)
          .optional()
          .describe('Updated tax percentage (0-100).'),
        due_date: z
          .string()
          .regex(/^\d{4}-\d{2}-\d{2}$/, 'due_date must be YYYY-MM-DD')
          .optional()
          .describe('Updated due date in YYYY-MM-DD format.'),
        notes: z
          .string()
          .max(2000)
          .nullable()
          .optional()
          .describe('Updated notes text, or null to clear.'),
        status: z
          .enum(INVOICE_STATUSES)
          .optional()
          .describe('Updated invoice status.'),
      },
    },
    async args => {
      const found = await findInvoiceByNumber(supabase, workspace.id, args.number)
      if (!found.invoice) {
        return fail(found.error!)
      }

      const updates: Record<string, unknown> = {}

      if (args.client_name !== undefined) {
        const trimmed = args.client_name.trim()
        if (!trimmed) return fail('client_name cannot be blank.')
        updates.client_name = trimmed
      }
      if (args.client_email !== undefined) {
        updates.client_email = args.client_email.trim()
      }
      if (args.items !== undefined) {
        const stored = toStoredLineItems(args.items)
        if (stored.some(i => !i.description)) {
          return fail('Every line item must have a non-empty description.')
        }
        updates.line_items = stored
      }
      if (args.currency !== undefined) {
        const trimmed = args.currency.trim().toUpperCase()
        if (trimmed.length < 3) return fail('currency must be at least 3 characters.')
        updates.currency = trimmed
      }
      if (args.tax_percent !== undefined) {
        updates.tax_percent = args.tax_percent
      }
      if (args.due_date !== undefined) {
        if (!isValidIsoDate(args.due_date)) {
          return fail(`Invalid due_date "${args.due_date}". Use a valid YYYY-MM-DD date.`)
        }
        updates.due_date = args.due_date
      }
      if (args.notes !== undefined) {
        updates.notes = args.notes === null ? null : args.notes.trim() || null
      }
      if (args.status !== undefined) {
        updates.status = args.status
        if (args.status === 'paid' && !found.invoice.paid_at) {
          updates.paid_at = new Date().toISOString()
        }
      }

      if (Object.keys(updates).length === 0) {
        return fail('Provide at least one field to update.')
      }

      const { data: updated, error } = await supabase
        .from('invoices')
        .update(updates)
        .eq('id', found.invoice.id)
        .eq('workspace_id', workspace.id)
        .select('*')
        .single()

      if (error || !updated) {
        return fail(`Failed to update invoice ${found.invoice.number}: ${error?.message || 'unknown error'}`)
      }

      const formatted = formatInvoiceRecord(updated as Invoice, getAppUrl())
      return ok(
        `Updated invoice ${formatted.number} (${formatted.status}, ${formatted.currency} ${formatted.total}).`,
        { invoice: formatted }
      )
    }
  )

  // 5. mark_paid
  server.registerTool(
    'mark_paid',
    {
      title: 'Mark Invoice Paid',
      description:
        'Mark an invoice as paid by its invoice number (e.g. INV-0001). Sets status to "paid" and records the paid_at timestamp.',
      inputSchema: {
        number: z
          .string()
          .min(1)
          .max(50)
          .describe('Invoice number to mark as paid, e.g. INV-0001.'),
      },
    },
    async args => {
      const found = await findInvoiceByNumber(supabase, workspace.id, args.number)
      if (!found.invoice) {
        return fail(found.error!)
      }

      if (found.invoice.status === 'paid') {
        const formatted = formatInvoiceRecord(found.invoice, getAppUrl())
        return ok(
          `Invoice ${formatted.number} is already marked as paid (paid_at: ${formatted.paid_at ?? 'recorded'}).`,
          { invoice: formatted, already_paid: true }
        )
      }

      const paidAt = new Date().toISOString()
      const { data: updated, error } = await supabase
        .from('invoices')
        .update({ status: 'paid', paid_at: paidAt })
        .eq('id', found.invoice.id)
        .eq('workspace_id', workspace.id)
        .select('*')
        .single()

      if (error || !updated) {
        return fail(`Failed to mark invoice paid: ${error?.message || 'unknown error'}`)
      }

      const formatted = formatInvoiceRecord(updated as Invoice, getAppUrl())
      return ok(
        `Marked invoice ${formatted.number} (${formatted.currency} ${formatted.total}) as paid.`,
        { invoice: formatted, already_paid: false }
      )
    }
  )

  // 6. send_reminder
  server.registerTool(
    'send_reminder',
    {
      title: 'Send Payment Reminder',
      description:
        'Log a payment follow-up reminder for an unpaid invoice (inserts a row in reminders_log and updates last_reminded_at). Use this when nudging a client about an upcoming or overdue invoice.',
      inputSchema: {
        number: z
          .string()
          .min(1)
          .max(50)
          .describe('Invoice number to send a reminder for, e.g. INV-0001.'),
        message: z
          .string()
          .max(2000)
          .optional()
          .describe('Optional custom follow-up message or note to record in the reminder log.'),
      },
    },
    async args => {
      const found = await findInvoiceByNumber(supabase, workspace.id, args.number)
      if (!found.invoice) {
        return fail(found.error!)
      }

      if (found.invoice.status === 'paid') {
        return fail(`Invoice ${found.invoice.number} is already paid; no reminder needed.`)
      }

      const nowIso = new Date().toISOString()
      const note =
        args.message?.trim() ||
        (found.invoice.client_email
          ? `Payment reminder logged for ${found.invoice.client_email}`
          : 'Payment reminder logged via MCP (no client email on file)')

      const { data: logRow, error: logError } = await supabase
        .from('reminders_log')
        .insert({
          invoice_id: found.invoice.id,
          channel: 'email',
          note,
        })
        .select('*')
        .single()

      if (logError || !logRow) {
        return fail(`Failed to log reminder: ${logError?.message || 'unknown error'}`)
      }

      const { data: updatedInv, error: invError } = await supabase
        .from('invoices')
        .update({ last_reminded_at: nowIso })
        .eq('id', found.invoice.id)
        .eq('workspace_id', workspace.id)
        .select('*')
        .single()

      if (invError || !updatedInv) {
        return fail(`Reminder logged, but failed to update invoice timestamp: ${invError?.message || 'unknown error'}`)
      }

      const formatted = formatInvoiceRecord(updatedInv as Invoice, getAppUrl())
      return ok(
        `Logged payment reminder for ${formatted.number} (${formatted.client_name}${formatted.client_email ? ` <${formatted.client_email}>` : ''}). Email dispatch is queued/manual until email sending is enabled.`,
        {
          invoice: formatted,
          reminder: logRow as ReminderLog,
          email_sent: false,
        }
      )
    }
  )

  // 7. get_summary
  server.registerTool(
    'get_summary',
    {
      title: 'Get Workspace Summary',
      description:
        'Get an overview of all invoices in the workspace: total outstanding amount, overdue amount, total paid this month, and counts grouped by status.',
    },
    async () => {
      const { data, error } = await supabase
        .from('invoices')
        .select('*')
        .eq('workspace_id', workspace.id)

      if (error) {
        return fail(`Failed to load workspace summary: ${error.message}`)
      }

      const invoices = (data ?? []) as Invoice[]
      const todayIso = new Date().toISOString().slice(0, 10)
      const currentMonth = todayIso.slice(0, 7)

      const countByStatus: Record<InvoiceStatus, number> = {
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

      const byCurrency: Record<
        string,
        { outstanding: number; overdue: number; paid_this_month: number }
      > = {}

      for (const inv of invoices) {
        countByStatus[inv.status] = (countByStatus[inv.status] ?? 0) + 1
        const formatted = formatInvoiceRecord(inv)
        const total = formatted.total
        const cur = formatted.currency

        if (!byCurrency[cur]) {
          byCurrency[cur] = { outstanding: 0, overdue: 0, paid_this_month: 0 }
        }

        const isOpenReceivable =
          inv.status === 'sent' ||
          inv.status === 'viewed' ||
          inv.status === 'payment_claimed' ||
          inv.status === 'overdue'

        if (isOpenReceivable) {
          totalOutstanding += total
          byCurrency[cur].outstanding += total
        }

        const isPastDue = isOpenReceivable && inv.due_date < todayIso
        if (inv.status === 'overdue' || isPastDue) {
          overdueAmount += total
          byCurrency[cur].overdue += total
          if (isPastDue && inv.status !== 'overdue') {
            pastDueOpenCount += 1
          }
        }

        if (inv.status === 'paid') {
          const paidDate = (inv.paid_at ?? inv.updated_at).slice(0, 7)
          if (paidDate === currentMonth) {
            paidThisMonth += total
            byCurrency[cur].paid_this_month += total
          }
        }
      }

      const round = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100
      for (const cur of Object.keys(byCurrency)) {
        byCurrency[cur].outstanding = round(byCurrency[cur].outstanding)
        byCurrency[cur].overdue = round(byCurrency[cur].overdue)
        byCurrency[cur].paid_this_month = round(byCurrency[cur].paid_this_month)
      }

      const summaryData = {
        workspace_name: workspace.business_name || workspace.name,
        total_invoices: invoices.length,
        total_outstanding: round(totalOutstanding),
        overdue_amount: round(overdueAmount),
        paid_this_month: round(paidThisMonth),
        month: currentMonth,
        count_by_status: countByStatus,
        past_due_unmarked_count: pastDueOpenCount,
        by_currency: byCurrency,
      }

      return ok(
        `Workspace "${summaryData.workspace_name}": ${summaryData.total_invoices} invoice(s). Outstanding: ${summaryData.total_outstanding}, Overdue: ${summaryData.overdue_amount}, Paid this month (${currentMonth}): ${summaryData.paid_this_month}.`,
        summaryData
      )
    }
  )

  return server
}
