# PayNudge — Progress Tracker

## Phase Checklist

- [x] **Scaffold** — Next.js 16 (App Router, Turbopack) + Tailwind + Supabase + repo init
- [x] **Schema** — Supabase migration: `workspaces`, `invoices`, `reminders_log` + RLS + triggers + role grants
- [x] **MCP Server** — Streamable HTTP endpoint (`/api/mcp/[token]`), stateless, 7 tools: `create_invoice`, `list_invoices`, `get_invoice`, `update_invoice`, `mark_paid`, `send_reminder`, `get_summary`
- [x] **Dashboard** — Web UI: summary cards, searchable/filterable invoices, full invoice CRUD, workspace/UPI/MCP settings, reminder log
- [x] **Public Invoice Page** — Shareable `/i/[public_slug]` page with auto `viewed` tracking, client-side UPI QR (`qrcode`), `"I've paid"` claim, and print stylesheet
- [ ] **Reminders / Cron** — Vercel Cron job: scan overdue invoices, send Resend emails
- [ ] **Deploy** — Live on Vercel with env vars set, public MCP URL working
- [ ] **Seed / Demo** — Seed script with sample invoices for demo
- [ ] **README** — Setup instructions, MCP endpoint URL (`/api/mcp/[token]`), how to connect Claude/ChatGPT

---

## Status

### ✅ Done

**Scaffold + Schema (Phase 1 & 2)**
- Scaffolded Next.js 16.4.6 (App Router, Turbopack, TypeScript, Tailwind CSS)
- Installed `@supabase/supabase-js`, `@supabase/ssr`, `@modelcontextprotocol/sdk`, `zod`, `qrcode`
- Created Supabase migrations (`20240101000000_init.sql`, `20240102000000_grants.sql`)
- Auth pages (`/login`, `/signup`) using Next.js Server Actions (`src/app/actions/auth.ts`), `src/proxy.ts`
- `.env.local` configured (UTF-8 without BOM), `.env.example` redacted

**MCP Server (Phase 3)**
- Shared invoice math & summary helpers in `src/lib/invoice-math.ts`
- Stateless `McpServer` (`src/lib/mcp-server.ts`) and `/api/mcp/[token]` route (`src/app/api/mcp/[token]/route.ts`)
- Tested end-to-end with `scripts/test-mcp.mjs` (all 7 tools, `create_invoice`, `list_invoices`) ✅

**Dashboard + Public Invoice Page (Phase 4 & 5)**
- `/dashboard`: summary cards (Outstanding, Overdue, Paid This Month, status counts), searchable & status-filterable invoice table (`DashboardInvoicesTable.tsx`), `"Created via Claude"` badge (`created_via='mcp'`), full MCP token hidden from dashboard home
- `/dashboard/settings`: editable Business Name, GSTIN, UPI ID (`src/app/actions/workspace.ts`), MCP Connector URL with Copy + Regenerate token (inline confirm), 4 plain-English Claude setup steps
- `/dashboard/invoices`, `/dashboard/invoices/new`, `/dashboard/invoices/[id]`: shared `InvoiceEditor` (`src/components/InvoiceEditor.tsx`) with live totals via `computeInvoiceTotals`, add/remove line items, Mark Paid, Log Reminder (`src/app/actions/invoices.ts`), and reminder history
- `/i/[public_slug]`: public no-login page (`src/app/i/[public_slug]/page.tsx`), first-open `sent -> viewed` + `viewed_at`, client-side UPI QR (`UpiQrCode.tsx`), `"I've paid"` (`claimInvoicePaymentAction` -> `payment_claimed`), and `Print / Save PDF` (`@media print` in `globals.css`)
- Verified `npm run lint` ✅, `npm run build` ✅, and browser visit to `/i/eef3a975a9c3d07f64bfa2a97fd5034c` (`INV-0001` transitioned `sent -> viewed`) ✅

### 🔄 In Progress
_Ready to start Phase 6 (Reminders / Cron + Resend email)._

### ⏭ Next
1. Build Vercel Cron endpoint (`vercel.json` + `/api/cron/reminders`) to mark past-due invoices overdue and send Resend follow-up emails (optional if `RESEND_API_KEY` set).
2. Add seed/demo script + README with live deployment & Claude connector guide.
3. Deploy to Vercel and verify public HTTPS MCP endpoint in Claude.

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
