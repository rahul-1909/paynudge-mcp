-- ============================================================
-- PayNudge — explicit table & function grants for Supabase roles
-- Needed when SQL editor creates tables without default role grants
-- ============================================================

grant usage on schema public to anon, authenticated, service_role;

grant select, insert, update, delete on table public.workspaces to authenticated, service_role;
grant select, insert, update, delete on table public.invoices to authenticated, service_role;
grant select on table public.reminders_log to authenticated;
grant select, insert, update, delete on table public.reminders_log to service_role;

grant execute on function public.next_invoice_number(uuid) to authenticated, service_role;
grant execute on function public.set_updated_at() to authenticated, service_role;
