import type { SupabaseClient } from '@supabase/supabase-js'
import { createSupabaseServiceClient } from './supabase/service'
import {
  computeInvoiceTotals,
  formatCurrency,
  getAppUrl,
} from './invoice-math'
import type { Invoice, ReminderAttemptStatus, ReminderLog } from './types'

const THREE_DAYS_MS = 3 * 24 * 60 * 60 * 1000
const DEFAULT_FROM_EMAIL = 'PayNudge <onboarding@resend.dev>'

export interface SendReminderInput {
  supabase?: SupabaseClient
  invoice: Invoice
  workspaceName: string
  message?: string
}

export interface SendReminderResult {
  status: ReminderAttemptStatus
  reason?: string
  note: string
  email_sent: boolean
  resend_id?: string
  reminder?: ReminderLog
}

export interface RunRemindersSummary {
  today_ist: string
  marked_overdue: number
  checked_overdue: number
  cooldown_skipped: number
  sent: number
  logged: number
  failed: number
  skipped: number
  results: Array<{
    invoice_number: string
    client_name: string
    status: ReminderAttemptStatus
    note: string
  }>
}

export function getKolkataTodayIso(now = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now)
}

function getValidResendApiKey(): string | null {
  const key = process.env.RESEND_API_KEY?.trim()
  if (
    !key ||
    key.startsWith('placeholder') ||
    key === 're_your_resend_api_key'
  ) {
    return null
  }
  return key
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function buildReminderEmailContent(params: {
  invoice: Invoice
  workspaceName: string
  formattedAmount: string
  publicUrl: string
  customMessage?: string
}) {
  const { invoice, workspaceName, formattedAmount, publicUrl, customMessage } =
    params
  const subject = `Payment reminder: Invoice ${invoice.number} (${formattedAmount}) from ${workspaceName}`

  const textLines = [
    `Hi ${invoice.client_name},`,
    '',
    customMessage
      ? customMessage
      : `This is a friendly reminder regarding invoice ${invoice.number} for ${formattedAmount}, which was due on ${invoice.due_date}.`,
    '',
    `Invoice Number: ${invoice.number}`,
    `Amount Due: ${formattedAmount}`,
    `Due Date: ${invoice.due_date}`,
    `View & Pay Invoice: ${publicUrl}`,
    '',
    `Thank you,`,
    workspaceName,
  ]

  const bodyCopy = customMessage
    ? `<p style="margin:0 0 16px;">${escapeHtml(customMessage)}</p>`
    : `<p style="margin:0 0 16px;">This is a friendly reminder regarding invoice <strong>${escapeHtml(invoice.number)}</strong> for <strong>${escapeHtml(formattedAmount)}</strong>, due on <strong>${escapeHtml(invoice.due_date)}</strong>.</p>`

  const html = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; color: #0f172a; max-width: 560px; margin: 0 auto; padding: 24px;">
      <p style="margin:0 0 16px;">Hi ${escapeHtml(invoice.client_name)},</p>
      ${bodyCopy}
      <table style="width: 100%; border-collapse: collapse; margin: 0 0 20px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px;">
        <tr>
          <td style="padding: 10px 14px; font-size: 13px; color: #64748b;">Invoice</td>
          <td style="padding: 10px 14px; font-size: 13px; font-weight: 600; text-align: right;">${escapeHtml(invoice.number)}</td>
        </tr>
        <tr>
          <td style="padding: 10px 14px; font-size: 13px; color: #64748b; border-top: 1px solid #e2e8f0;">Amount</td>
          <td style="padding: 10px 14px; font-size: 13px; font-weight: 600; text-align: right; border-top: 1px solid #e2e8f0;">${escapeHtml(formattedAmount)}</td>
        </tr>
        <tr>
          <td style="padding: 10px 14px; font-size: 13px; color: #64748b; border-top: 1px solid #e2e8f0;">Due Date</td>
          <td style="padding: 10px 14px; font-size: 13px; font-weight: 600; text-align: right; border-top: 1px solid #e2e8f0;">${escapeHtml(invoice.due_date)}</td>
        </tr>
      </table>
      <p style="margin: 0 0 24px;">
        <a href="${escapeHtml(publicUrl)}" style="display: inline-block; background: #4f46e5; color: #ffffff; text-decoration: none; font-weight: 600; font-size: 14px; padding: 10px 18px; border-radius: 8px;">View &amp; Pay Invoice</a>
      </p>
      <p style="margin:0; font-size: 13px; color: #64748b;">Thank you,<br/>${escapeHtml(workspaceName)}</p>
    </div>
  `.trim()

  return { subject, text: textLines.join('\n'), html }
}

/**
 * Insert into reminders_log cleanly whether or not the optional `status` column migration has been applied yet.
 */
async function insertReminderLog(
  supabase: SupabaseClient,
  invoiceId: string,
  status: ReminderAttemptStatus,
  note: string
): Promise<ReminderLog | undefined> {
  const withStatus = await supabase
    .from('reminders_log')
    .insert({
      invoice_id: invoiceId,
      channel: 'email',
      status,
      note,
    })
    .select('*')
    .single()

  if (!withStatus.error && withStatus.data) {
    return withStatus.data as ReminderLog
  }

  // Fallback if 20240103000000_reminders_status.sql has not been executed yet
  const taggedNote = note.startsWith(`[${status}]`) ? note : `[${status}] ${note}`
  const fallback = await supabase
    .from('reminders_log')
    .insert({
      invoice_id: invoiceId,
      channel: 'email',
      note: taggedNote,
    })
    .select('*')
    .single()

  if (!fallback.error && fallback.data) {
    return { ...(fallback.data as ReminderLog), status }
  }

  console.error('Failed to insert reminders_log:', fallback.error?.message)
  return undefined
}

export function resolveReminderStatus(row: ReminderLog): ReminderAttemptStatus {
  if (row.status) return row.status
  const note = (row.note ?? '').trim()
  if (note.startsWith('[sent]')) return 'sent'
  if (note.startsWith('[logged]')) return 'logged'
  if (note.startsWith('[failed]')) return 'failed'
  if (note.startsWith('[skipped]')) return 'skipped'
  return 'logged'
}

/**
 * Shared reminder dispatcher used by cron, MCP send_reminder, and dashboard.
 * Never throws; always records sent / logged / failed / skipped in reminders_log.
 */
export async function sendInvoiceReminder({
  supabase: providedClient,
  invoice,
  workspaceName,
  message,
}: SendReminderInput): Promise<SendReminderResult> {
  const supabase = providedClient ?? createSupabaseServiceClient()
  const cleanEmail = (invoice.client_email ?? '').trim()
  const customMessage = message?.trim() || undefined

  // 1. Skip when client has no email
  if (!cleanEmail) {
    const reason = 'Skipped: no client email on invoice.'
    const reminder = await insertReminderLog(supabase, invoice.id, 'skipped', reason)
    return { status: 'skipped', reason, note: reason, email_sent: false, reminder }
  }

  const items = Array.isArray(invoice.line_items) ? invoice.line_items : []
  const { total } = computeInvoiceTotals(items, Number(invoice.tax_percent) || 0)
  const formattedAmount = formatCurrency(total, invoice.currency)
  const publicUrl = `${getAppUrl()}/i/${invoice.public_slug}`
  const nowIso = new Date().toISOString()

  const apiKey = getValidResendApiKey()

  // 2. No RESEND_API_KEY configured -> log cleanly without failing
  if (!apiKey) {
    const note = customMessage
      ? `Logged (no RESEND_API_KEY) for ${cleanEmail}: ${customMessage}`
      : `Logged (no RESEND_API_KEY) for ${cleanEmail}`
    const reminder = await insertReminderLog(supabase, invoice.id, 'logged', note)
    await supabase
      .from('invoices')
      .update({ last_reminded_at: nowIso })
      .eq('id', invoice.id)
      .eq('workspace_id', invoice.workspace_id)
    return { status: 'logged', note, email_sent: false, reminder }
  }

  // 3. Send via Resend REST API
  const from = process.env.RESEND_FROM_EMAIL?.trim() || DEFAULT_FROM_EMAIL
  const emailBody = buildReminderEmailContent({
    invoice,
    workspaceName,
    formattedAmount,
    publicUrl,
    customMessage,
  })

  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from,
        to: [cleanEmail],
        subject: emailBody.subject,
        text: emailBody.text,
        html: emailBody.html,
      }),
    })

    const responseText = await res.text()
    let parsed: { id?: string; message?: string; name?: string } | null = null
    try {
      parsed = JSON.parse(responseText) as { id?: string; message?: string; name?: string }
    } catch {
      parsed = null
    }

    if (!res.ok) {
      const reason = `Resend HTTP ${res.status}: ${parsed?.message || responseText.slice(0, 200) || 'rejected'}`
      const reminder = await insertReminderLog(supabase, invoice.id, 'failed', reason)
      return { status: 'failed', reason, note: reason, email_sent: false, reminder }
    }

    const note = customMessage
      ? `Sent to ${cleanEmail} (${parsed?.id ?? 'accepted'}): ${customMessage}`
      : `Sent reminder email to ${cleanEmail}${parsed?.id ? ` (${parsed.id})` : ''}`
    const reminder = await insertReminderLog(supabase, invoice.id, 'sent', note)
    await supabase
      .from('invoices')
      .update({ last_reminded_at: nowIso })
      .eq('id', invoice.id)
      .eq('workspace_id', invoice.workspace_id)

    return {
      status: 'sent',
      note,
      email_sent: true,
      resend_id: parsed?.id,
      reminder,
    }
  } catch (err) {
    const reason = `Resend request error: ${err instanceof Error ? err.message : String(err)}`
    const reminder = await insertReminderLog(supabase, invoice.id, 'failed', reason)
    return { status: 'failed', reason, note: reason, email_sent: false, reminder }
  }
}

/**
 * Scan past-due sent/viewed invoices -> mark overdue (Asia/Kolkata date),
 * then remind overdue invoices with no sent/logged reminder in the last 3 days.
 * Never touches draft, paid, payment_claimed, or cancelled.
 */
export async function runReminders(
  workspaceId?: string
): Promise<RunRemindersSummary> {
  const supabase = createSupabaseServiceClient()
  const todayIst = getKolkataTodayIso()

  // 1. Mark past-due sent / viewed invoices as overdue
  let overdueQuery = supabase
    .from('invoices')
    .update({ status: 'overdue' })
    .in('status', ['sent', 'viewed'])
    .lt('due_date', todayIst)

  if (workspaceId) {
    overdueQuery = overdueQuery.eq('workspace_id', workspaceId)
  }

  const { data: markedRows, error: markErr } = await overdueQuery.select('id')
  if (markErr) {
    console.error('runReminders mark overdue error:', markErr.message)
  }

  // 2. Fetch all overdue invoices (never draft, paid, payment_claimed, cancelled)
  let fetchQuery = supabase
    .from('invoices')
    .select('*')
    .eq('status', 'overdue')

  if (workspaceId) {
    fetchQuery = fetchQuery.eq('workspace_id', workspaceId)
  }

  const { data: overdueInvoices, error: fetchErr } = (await fetchQuery) as {
    data: Invoice[] | null
    error: { message: string } | null
  }

  if (fetchErr || !overdueInvoices || overdueInvoices.length === 0) {
    return {
      today_ist: todayIst,
      marked_overdue: markedRows?.length ?? 0,
      checked_overdue: 0,
      cooldown_skipped: 0,
      sent: 0,
      logged: 0,
      failed: 0,
      skipped: 0,
      results: [],
    }
  }

  // 3. Batch-load recent reminders (last 3 days) and workspace names
  const threeDaysAgoIso = new Date(Date.now() - THREE_DAYS_MS).toISOString()
  const invoiceIds = overdueInvoices.map(inv => inv.id)
  const workspaceIds = [...new Set(overdueInvoices.map(inv => inv.workspace_id))]

  const [{ data: recentLogs }, { data: workspaces }] = await Promise.all([
    supabase
      .from('reminders_log')
      .select('*')
      .in('invoice_id', invoiceIds)
      .gte('sent_at', threeDaysAgoIso),
    supabase
      .from('workspaces')
      .select('id, name, business_name')
      .in('id', workspaceIds),
  ])

  const recentlyRemindedIds = new Set<string>()
  for (const log of (recentLogs ?? []) as ReminderLog[]) {
    const st = resolveReminderStatus(log)
    if (st === 'sent' || st === 'logged') {
      recentlyRemindedIds.add(log.invoice_id)
    }
  }

  const workspaceNames = new Map<string, string>()
  for (const ws of workspaces ?? []) {
    workspaceNames.set(ws.id, ws.business_name || ws.name || 'PayNudge')
  }

  const summary: RunRemindersSummary = {
    today_ist: todayIst,
    marked_overdue: markedRows?.length ?? 0,
    checked_overdue: overdueInvoices.length,
    cooldown_skipped: 0,
    sent: 0,
    logged: 0,
    failed: 0,
    skipped: 0,
    results: [],
  }

  for (const invoice of overdueInvoices) {
    if (recentlyRemindedIds.has(invoice.id)) {
      summary.cooldown_skipped += 1
      continue
    }

    const result = await sendInvoiceReminder({
      supabase,
      invoice,
      workspaceName: workspaceNames.get(invoice.workspace_id) ?? 'PayNudge',
    })

    summary[result.status] += 1
    summary.results.push({
      invoice_number: invoice.number,
      client_name: invoice.client_name,
      status: result.status,
      note: result.note,
    })
  }

  return summary
}
