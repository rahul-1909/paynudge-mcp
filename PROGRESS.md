# PayNudge — Progress Tracker

## Phase Checklist

- [x] **Scaffold** — Next.js 16 (App Router, Turbopack) + Tailwind + Supabase + repo init
- [x] **Schema** — Supabase migration: `workspaces`, `invoices`, `reminders_log` (`+ status` in `20240103000000_reminders_status.sql`) + RLS + triggers + role grants
- [x] **MCP Server** — Streamable HTTP endpoint (`/api/mcp/[token]`), stateless, 7 tools: `create_invoice`, `list_invoices`, `get_invoice`, `update_invoice`, `mark_paid`, `send_reminder`, `get_summary`
- [x] **Dashboard** — Web UI: summary cards, searchable/filterable invoices, full invoice CRUD, workspace/UPI/MCP settings, `"Run reminders now"`, reminder log
- [x] **Public Invoice Page** — Shareable `/i/[public_slug]` page with auto `viewed` tracking, client-side UPI QR (`qrcode`), `"I've paid"` claim, and print stylesheet
- [x] **Reminders / Cron** — `/api/cron/daily` (`vercel.json`: `30 3 * * *`) + shared `src/lib/reminders.ts` (Resend + Asia/Kolkata overdue marking + 3-day cooldown)
- [ ] **Deploy** — Live on Vercel with env vars set, public MCP URL working (including `npm run check:no-ai`)
- [ ] **Seed / Demo** — Seed script with sample invoices for demo
- [ ] **README** — Setup instructions, MCP endpoint URL (`/api/mcp/[token]`), how to connect Claude/ChatGPT

---

## Status

### ✅ Done

**Scaffold + Schema (Phase 1 & 2)**
- Scaffolded Next.js 16.4.6 (App Router, Turbopack, TypeScript, Tailwind CSS)
- Installed `@supabase/supabase-js`, `@supabase/ssr`, `@modelcontextprotocol/sdk`, `zod`, `qrcode`
- Created Supabase migrations (`20240101000000_init.sql`, `20240102000000_grants.sql`, `20240103000000_reminders_status.sql`)
- Auth pages (`/login`, `/signup`) using Next.js Server Actions (`src/app/actions/auth.ts`), `src/proxy.ts`
- `.env.local` configured (UTF-8 without BOM), `.env.example` redacted

**MCP Server (Phase 3)**
- Shared invoice math & summary helpers in `src/lib/invoice-math.ts`
- Stateless `McpServer` (`src/lib/mcp-server.ts`) and `/api/mcp/[token]` route (`src/app/api/mcp/[token]/route.ts`)
- Tested end-to-end with `scripts/test-mcp.mjs` (all 7 tools, `create_invoice`, `list_invoices`) ✅

**Dashboard + Public Invoice Page (Phase 4 & 5)**
- `/dashboard`, `/dashboard/settings`, `/dashboard/invoices`, `/dashboard/invoices/new`, `/dashboard/invoices/[id]`
- `/i/[public_slug]` public invoice page with first-open `viewed` tracking, client-side UPI QR, `"I've paid"`, and print stylesheet

**Reminders / Cron (Phase 6)**
- Added `supabase/migrations/20240103000000_reminders_status.sql` (`reminders_log.status` + index)
- Built `src/lib/reminders.ts`: `sendInvoiceReminder()` (Resend REST API with `sent` / `logged` / `failed` / `skipped`, default from `PayNudge <onboarding@resend.dev>`) and `runReminders()` (`Asia/Kolkata` overdue detection + 3-day cooldown, ignoring `draft`, `paid`, `payment_claimed`, `cancelled`)
- Built `GET /api/cron/daily` (`src/app/api/cron/daily/route.ts`) protected by `Authorization: Bearer CRON_SECRET` (`401` if missing/wrong/unset) + `vercel.json` (`30 3 * * *`)
- Wired shared `sendInvoiceReminder` into MCP `send_reminder` and Dashboard `"Send reminder"` (`InvoiceEditor.tsx`), plus `"Run reminders now"` (`RunRemindersButton.tsx`) on `/dashboard`
- Generated `CRON_SECRET` into `.env.local` and updated `.env.example`
- Verified `npm run lint` ✅, `npm run build` ✅, `/api/cron/daily` (`401` without/wrong secret, `200` marked `INV-0002` overdue + logged 1 reminder, second run `cooldown_skipped: 1` with 0 duplicates) ✅, and `node scripts/test-mcp.mjs` ✅

### 🔄 In Progress
_Ready for Deploy phase._

### ⏭ Next
1. **Deploy** — Add `npm run check:no-ai`, verify all env vars, deploy to Vercel, test live HTTPS `/api/mcp/[token]` and `/api/cron/daily`.
2. **Seed / Demo** — Add seed script with realistic Indian freelancer sample invoices for demo.
3. **README** — Document setup, env vars, `/api/mcp/[token]` URL, and Claude/ChatGPT connection instructions.

### 🐛 Known Bugs / Notes
- Next.js 16 uses `proxy.ts` instead of `middleware.ts` and `export const instant = false` instead of `export const dynamic = 'force-dynamic'`.
- `RESEND_API_KEY` in `.env.local` is still a placeholder, so reminders currently record status `logged` until a real Resend key is added.

### 🔑 Env Vars Needed

| Variable | Description |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase project URL (`https://xxxx.supabase.co`) |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase anon/public key |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase service role key (server-side only — never expose) |
| `NEXT_PUBLIC_APP_URL` | Public base URL (`http://localhost:3000` locally, `https://paynudge.vercel.app` in prod) |
| `CRON_SECRET` | Bearer secret required by `/api/cron/daily` |
| `RESEND_API_KEY` | Resend API key for outbound email (optional; logs without sending if placeholder/unset) |
| `RESEND_FROM_EMAIL` | Sender address for Resend (default: `PayNudge <onboarding@resend.dev>`) |
| `MCP_TEST_TOKEN` | Workspace `mcp_token` used by `scripts/test-mcp.mjs` (local testing only) |
