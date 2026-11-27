# PayNudge — Progress Tracker

## Phase Checklist

- [x] **Scaffold** — Next.js 16 (App Router, Turbopack) + Tailwind + Supabase + repo init
- [x] **Schema** — Supabase migration: `workspaces`, `invoices`, `reminders_log` + RLS + triggers
- [ ] **MCP Server** — Streamable HTTP endpoint (`/api/mcp/[token]`), stateless, 7 tools: `create_invoice`, `list_invoices`, `get_invoice`, `update_invoice`, `mark_paid`, `send_reminder`, `get_summary`
- [ ] **Dashboard** — Web UI: invoice CRUD, workspace settings, reminder log
- [ ] **Public Invoice Page** — Shareable `/i/[public_slug]` page; payment claim / status view
- [ ] **Reminders / Cron** — Vercel Cron job: scan overdue invoices, send Resend emails
- [ ] **Deploy** — Live on Vercel with env vars set, public MCP URL working
- [ ] **Seed / Demo** — Seed script with sample invoices for demo
- [ ] **README** — Setup instructions, MCP endpoint URL (`/api/mcp/[token]`), how to connect Claude/ChatGPT

---

## Status

### ✅ Done

**Scaffold + Schema (Phase 1 & 2)**
- Scaffolded Next.js 16.4.6 (App Router, Turbopack, TypeScript, Tailwind CSS)
- Installed: `@supabase/supabase-js`, `@supabase/ssr`, `@modelcontextprotocol/sdk`, `zod`
- Created Supabase migration: `supabase/migrations/20240101000000_init.sql`
  - `workspaces` table with auto-generated `mcp_token`
  - `invoices` table with JSONB `line_items`, `public_slug`, status enum
  - `reminders_log` table
  - Row Level Security on all tables
  - `handle_new_user()` DB trigger — auto-creates workspace on signup
  - `next_invoice_number()` helper function
- Supabase client helpers: `server.ts`, `client.ts`, `service.ts`
- Auth pages: `/login`, `/signup` (email + password)
- Dashboard shell: `/dashboard` (stats + recent invoices), `/dashboard/settings` (shows MCP token), `/dashboard/invoices`
- `DashboardNav` component with sign-out action
- Route protection via `src/proxy.ts` (Next.js 16 proxy convention)
- `npm run build` passes ✅

### 🔄 In Progress
- Building stateless Streamable HTTP MCP server at `/api/mcp/[token]` with 7 tools and test script (`scripts/test-mcp.mjs`).

### ⏭ Next
1. Verify MCP endpoint locally with `scripts/test-mcp.mjs`
2. Build Dashboard CRUD UI (create/edit/delete invoices, workspace settings form, reminder history)
3. Build Public Invoice Page at `/i/[public_slug]`

### 🐛 Known Bugs / Notes
- Next.js 16 uses `proxy.ts` instead of `middleware.ts` and `export const instant = false` instead of `export const dynamic = 'force-dynamic'`. Both applied.

### 🔑 Env Vars Needed

| Variable | Description |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase project URL (`https://xxxx.supabase.co`) |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase anon/public key |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase service role key (server-side only — never expose) |
| `NEXT_PUBLIC_APP_URL` | Public base URL (`http://localhost:3000` locally, `https://paynudge.vercel.app` in prod) |
| `RESEND_API_KEY` | Resend API key for outbound email (needed for reminders phase) |
| `MCP_TEST_TOKEN` | Workspace `mcp_token` used by `scripts/test-mcp.mjs` (local testing only) |
