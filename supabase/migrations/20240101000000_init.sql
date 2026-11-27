-- ============================================================
-- PayNudge — initial schema
-- ============================================================

-- Enable pgcrypto for gen_random_bytes
create extension if not exists pgcrypto;

-- ============================================================
-- workspaces
-- ============================================================
create table public.workspaces (
  id              uuid primary key default gen_random_uuid(),
  owner_user_id   uuid not null references auth.users(id) on delete cascade,
  name            text not null,
  business_name   text not null default '',
  gstin           text,
  upi_id          text,
  mcp_token       text not null unique default encode(gen_random_bytes(32), 'hex'),
  created_at      timestamptz not null default now()
);

alter table public.workspaces enable row level security;

create policy "workspace: owner full access"
  on public.workspaces
  for all
  using  (owner_user_id = auth.uid())
  with check (owner_user_id = auth.uid());

-- ============================================================
-- invoices
-- ============================================================
create type public.invoice_status as enum (
  'draft', 'sent', 'viewed', 'payment_claimed', 'paid', 'overdue'
);

create table public.invoices (
  id               uuid primary key default gen_random_uuid(),
  workspace_id     uuid not null references public.workspaces(id) on delete cascade,
  -- human-readable per-workspace sequential number, e.g. INV-0001
  number           text not null,
  client_name      text not null,
  client_email     text not null,
  currency         text not null default 'INR',
  -- [{ description: string, qty: number, unit_price: number }]
  line_items       jsonb not null default '[]',
  tax_percent      numeric(5,2) not null default 0,
  notes            text,
  issue_date       date not null default current_date,
  due_date         date not null,
  status           public.invoice_status not null default 'draft',
  -- unguessable token for the public shareable page
  public_slug      text not null unique default encode(gen_random_bytes(16), 'hex'),
  viewed_at        timestamptz,
  paid_at          timestamptz,
  last_reminded_at timestamptz,
  created_via      text not null default 'dashboard' check (created_via in ('mcp', 'dashboard')),
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  -- uniqueness: one number per workspace
  unique (workspace_id, number)
);

alter table public.invoices enable row level security;

create policy "invoice: workspace owner full access"
  on public.invoices
  for all
  using  (workspace_id in (select id from public.workspaces where owner_user_id = auth.uid()))
  with check (workspace_id in (select id from public.workspaces where owner_user_id = auth.uid()));

-- auto-update updated_at
create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger invoices_updated_at
  before update on public.invoices
  for each row execute procedure public.set_updated_at();

-- ============================================================
-- reminders_log
-- ============================================================
create table public.reminders_log (
  id          uuid primary key default gen_random_uuid(),
  invoice_id  uuid not null references public.invoices(id) on delete cascade,
  sent_at     timestamptz not null default now(),
  channel     text not null default 'email',
  note        text
);

alter table public.reminders_log enable row level security;

create policy "reminders_log: workspace owner can read"
  on public.reminders_log
  for select
  using (
    invoice_id in (
      select i.id from public.invoices i
      join public.workspaces w on w.id = i.workspace_id
      where w.owner_user_id = auth.uid()
    )
  );

-- service role (used server-side) bypasses RLS automatically.
-- We do NOT grant anon or authenticated roles INSERT on reminders_log here;
-- inserts happen only from service-role server code.

-- ============================================================
-- helper: auto-create workspace on new user signup
-- ============================================================
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer as $$
begin
  insert into public.workspaces (owner_user_id, name, business_name)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'name', split_part(new.email, '@', 1)),
    coalesce(new.raw_user_meta_data->>'business_name', '')
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- ============================================================
-- helper: generate next invoice number for a workspace
-- ============================================================
create or replace function public.next_invoice_number(p_workspace_id uuid)
returns text language plpgsql as $$
declare
  v_count int;
begin
  select count(*) into v_count
  from public.invoices
  where workspace_id = p_workspace_id;

  return 'INV-' || lpad((v_count + 1)::text, 4, '0');
end;
$$;

-- ============================================================
-- explicit role grants (for Supabase SQL Editor compatibility)
-- ============================================================
grant usage on schema public to anon, authenticated, service_role;

grant select, insert, update, delete on table public.workspaces to authenticated, service_role;
grant select, insert, update, delete on table public.invoices to authenticated, service_role;
grant select on table public.reminders_log to authenticated;
grant select, insert, update, delete on table public.reminders_log to service_role;

grant execute on function public.next_invoice_number(uuid) to authenticated, service_role;
grant execute on function public.set_updated_at() to authenticated, service_role;
