-- ============================================================
-- PayNudge — add delivery status tracking to reminders_log
-- ============================================================

alter table public.reminders_log
  add column if not exists status text not null default 'logged'
  check (status in ('sent', 'logged', 'failed', 'skipped'));

create index if not exists reminders_log_invoice_sent_at_idx
  on public.reminders_log (invoice_id, sent_at desc);
