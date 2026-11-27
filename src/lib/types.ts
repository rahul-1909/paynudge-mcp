// Database row types — keep in sync with supabase/migrations/

export type InvoiceStatus =
  | 'draft'
  | 'sent'
  | 'viewed'
  | 'payment_claimed'
  | 'paid'
  | 'overdue'

export type ReminderAttemptStatus = 'sent' | 'logged' | 'failed' | 'skipped'

export interface LineItem {
  description: string
  qty: number
  unit_price: number
}

export interface Workspace {
  id: string
  owner_user_id: string
  name: string
  business_name: string
  gstin: string | null
  upi_id: string | null
  mcp_token: string
  created_at: string
}

export interface Invoice {
  id: string
  workspace_id: string
  number: string
  client_name: string
  client_email: string
  currency: string
  line_items: LineItem[]
  tax_percent: number
  notes: string | null
  issue_date: string
  due_date: string
  status: InvoiceStatus
  public_slug: string
  viewed_at: string | null
  paid_at: string | null
  last_reminded_at: string | null
  created_via: 'mcp' | 'dashboard'
  created_at: string
  updated_at: string
}

export interface ReminderLog {
  id: string
  invoice_id: string
  sent_at: string
  channel: string
  status?: ReminderAttemptStatus | null
  note: string | null
}
