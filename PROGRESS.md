# PayNudge — Progress Tracker

## Phase Checklist

- [x] **Scaffold** — Next.js 16 (App Router, Turbopack) + Tailwind + Supabase + repo init
- [x] **Schema** — Supabase migration: `workspaces`, `invoices`, `reminders_log` + RLS + triggers + role grants
- [x] **MCP Server** — Streamable HTTP endpoint (`/api/mcp/[token]`), stateless, 7 tools: `create_invoice`, `list_invoices`, `get_invoice`, `update_invoice`, `mark_paid`, `send_reminder`, `get_summary`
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
- Installed `@supabase/supabase-js`, `@supabase/ssr`, `@modelcontextprotocol/sdk`, `zod`
- Created Supabase migrations:
  - `supabase/migrations/20240101000000_init.sql` (`workspaces`, `invoices`, `reminders_log`, RLS, `handle_new_user()`, `next_invoice_number()`)
  - `supabase/migrations/20240102000000_grants.sql` (explicit `GRANT`s for `authenticated` & `service_role`)
- Supabase client helpers: `server.ts`, `client.ts`, `service.ts`
- Auth pages (`/login`, `/signup`) using Next.js Server Actions (`src/app/actions/auth.ts`), Dashboard shell (`/dashboard`, `/dashboard/settings`, `/dashboard/invoices`), `src/proxy.ts`
- Moved real Supabase keys into `.env.local` (UTF-8 without BOM), redacted `.env.example`

**MCP Server (Phase 3)**
- Built shared invoice helpers in `src/lib/invoice-math.ts` (`computeInvoiceTotals`, `formatInvoiceRecord`, `isValidIsoDate`)
- Built stateless `McpServer` in `src/lib/mcp-server.ts` with all 7 workspace-scoped tools (`create_invoice`, `list_invoices`, `get_invoice`, `update_invoice`, `mark_paid`, `send_reminder`, `get_summary`)
- Built `/api/mcp/[token]` route handler (`src/app/api/mcp/[token]/route.ts`) using `WebStandardStreamableHTTPServerTransport` (`sessionIdGenerator: undefined`, `enableJsonResponse: true`), returning `401` on invalid tokens and `405` JSON-RPC errors on `GET`/`DELETE`
- Created `scripts/test-mcp.mjs` and verified end-to-end against live Supabase + `http://localhost:3000`:
  - `initialize` -> `200`, `notifications/initialized` -> `202`
  - `tools/list` -> `200` (all 7 tools verified)
  - `create_invoice` -> `200` (created `INV-0001` with `public_url`)
  - `list_invoices` -> `200` (shows `INV-0001`)
- Verified `npm run lint` ✅ and `npm run build` ✅

### 🔄 In Progress
_Ready to start Phase 4 (Dashboard CRUD UI)._

### ⏭ Next
1. Build Dashboard CRUD UI (invoice list/detail/edit/delete/create, workspace settings form for business name / GSTIN / UPI ID, reminder log view)
2. Build Public Invoice Page at `/i/[public_slug]` with UPI / payment-claim action
3. Build Vercel Cron + Resend reminders

### 🐛 Known Bugs / Notes
- Next.js 16 uses `proxy.ts` instead of `middleware.ts` and `export const instant = false` instead of `export const dynamic = 'force-dynamic'`.

### 🔑 Env Vars Needed

| Variable | Description |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase project URL (`https://xxxx.supabase.co`) |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase anon/public key |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase service role key (server-side only — never expose) |
| `NEXT_PUBLIC_APP_URL` | Public base URL (`http://localhost:3000` locally, `https://paynudge.vercel.app` in prod) |
| `RESEND_API_KEY` | Resend API key for outbound email (needed for reminders phase) |
| `MCP_TEST_TOKEN` | Workspace `mcp_token` used by `scripts/test-mcp.mjs` (local testing only) |
