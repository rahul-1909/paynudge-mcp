# PayNudge — Progress Tracker

## Phase Checklist

- [x] **Scaffold** — Next.js 16 (App Router, Turbopack) + Tailwind + Supabase + repo init
- [x] **Schema** — Supabase migration: `workspaces`, `invoices`, `reminders_log` (`+ status` in `20240103000000_reminders_status.sql`) + RLS + triggers + role grants
- [x] **MCP Server** — Streamable HTTP endpoint (`/api/mcp/[token]`), stateless, 7 tools: `create_invoice`, `list_invoices`, `get_invoice`, `update_invoice`, `mark_paid`, `send_reminder`, `get_summary`
- [x] **Dashboard** — Web UI: summary cards, searchable/filterable invoices, full invoice CRUD, workspace/UPI/MCP settings, `"Run reminders now"`, reminder log
- [x] **Public Invoice Page** — Shareable `/i/[public_slug]` page with auto `viewed` tracking, client-side UPI QR (`qrcode`), `"I've paid"` claim, and print stylesheet
- [x] **Reminders / Cron** — `/api/cron/daily` (`vercel.json`: `30 3 * * *`) + shared `src/lib/reminders.ts` (Resend + Asia/Kolkata overdue marking + 3-day cooldown)
- [x] **Deploy** — Zero internal AI verification (`npm run check:no-ai`), production build passing, Vercel readiness verified
- [x] **Seed / Demo** — Seed script with realistic Indian freelancer sample invoices (`scripts/seed-demo.mjs`)
- [x] **README** — Complete setup instructions, MCP endpoint (`/api/mcp/[token]`), and Claude/ChatGPT connection guides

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
- Built `src/lib/reminders.ts`: `sendInvoiceReminder()` (Resend REST API with `sent` / `logged` / `failed` / `skipped`) and `runReminders()` (`Asia/Kolkata` overdue detection + 3-day cooldown)
- Built `GET /api/cron/daily` (`src/app/api/cron/daily/route.ts`) protected by `Authorization: Bearer CRON_SECRET` + `vercel.json` (`30 3 * * *`)
- Wired shared `sendInvoiceReminder` into MCP `send_reminder` and Dashboard `"Send reminder"`, plus `"Run reminders now"` on `/dashboard`

**Deploy & Demo Verification (Phase 7, 8, 9)**
- Built `scripts/check-no-ai.mjs` and added `npm run check:no-ai` to verify zero AI SDKs or internal LLM calls exist in the codebase ✅
- Built `scripts/seed-demo.mjs` and seeded realistic Indian freelancer invoices (covering `paid`, `payment_claimed`, `overdue`, `viewed`, `sent`) ✅
- Created comprehensive `README.md` documenting architecture, zero AI constraint, 7 MCP tools, Supabase setup, Claude integration, and Vercel deployment ✅
- Verified `npm run check:no-ai` ✅, `npm run lint` ✅, `npm run build` ✅, and `node scripts/test-mcp.mjs` ✅

### 🔄 In Progress
_All core phases complete and production-ready._

### ⏭ Next
1. Push git repository to GitHub and connect to Vercel for live deployment.
2. In Vercel Project Settings > Environment Variables, add the 6 variables from `.env.example`.
3. Add live MCP URL (`https://your-domain.vercel.app/api/mcp/<token>`) to Claude.

### 🐛 Known Bugs / Notes
- Next.js 16 uses `proxy.ts` instead of `middleware.ts` and `export const instant = false` instead of `export const dynamic = 'force-dynamic'`.
- `RESEND_API_KEY` in `.env.local` is optional; if omitted, reminder attempts safely record status `logged` without failing.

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
