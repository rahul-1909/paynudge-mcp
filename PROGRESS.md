# PayNudge — Progress Tracker

## Phase Checklist

- [x] **Scaffold** — Next.js 16 (App Router, Turbopack) + Tailwind + Supabase + repo init
- [x] **Schema** — Supabase migration: `workspaces`, `invoices`, `reminders_log` + RLS + triggers + role grants
- [ ] **MCP Server** — Streamable HTTP endpoint (`/api/mcp/[token]`), stateless, 7 tools: `create_invoice`, `list_invoices`, `get_invoice`, `update_invoice`, `mark_paid`, `send_reminder`, `get_summary` *(code complete; awaiting DB grants + user signup for live E2E test)*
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
- Auth pages (`/login`, `/signup`), Dashboard shell (`/dashboard`, `/dashboard/settings`, `/dashboard/invoices`), `src/proxy.ts`
- Moved real Supabase keys from `.env.example` into `.env.local` and redacted `.env.example`

**MCP Server (Phase 3 — implementation)**
- Built shared invoice helpers in `src/lib/invoice-math.ts` (`computeInvoiceTotals`, `formatInvoiceRecord`, `isValidIsoDate`)
- Built stateless `McpServer` in `src/lib/mcp-server.ts` with all 7 workspace-scoped tools (`create_invoice`, `list_invoices`, `get_invoice`, `update_invoice`, `mark_paid`, `send_reminder`, `get_summary`)
- Built `/api/mcp/[token]` route handler (`src/app/api/mcp/[token]/route.ts`) using `WebStandardStreamableHTTPServerTransport` (`sessionIdGenerator: undefined`, `enableJsonResponse: true`), returning `401` on invalid tokens and `405` JSON-RPC errors on `GET`/`DELETE`
- Created `scripts/test-mcp.mjs` to test `initialize`, `tools/list`, `create_invoice`, and `list_invoices`
- Verified `npm run build` ✅, `npm run lint` ✅, Zod v4 JSON schema generation ✅, and live HTTP `GET`/`DELETE` `405` + invalid-token `401` on `http://localhost:3000` ✅

### 🔄 In Progress
- Attempted live E2E test (`scripts/test-mcp.mjs`), still blocked on Supabase project `nfwhvqlwvsozvpgwbezs`:
  1. `workspaces`, `invoices`, and `reminders_log` still return `42501 permission denied` for `service_role` (meaning `20240102000000_grants.sql` has not taken effect on `nfwhvqlwvsozvpgwbezs`).
  2. `auth.admin.listUsers` reports `0` users on `nfwhvqlwvsozvpgwbezs`, and `mailer_autoconfirm` is currently `false`.
- Improved `/signup` and `/login` (`src/app/actions/auth.ts`) to authenticate via Next.js Server Actions (`createSupabaseServerClient()`) so auth never fails on browser-to-Supabase network/CORS/cached-client issues, stripped UTF-8 BOM from `.env.local`, and trimmed Supabase URLs across helpers.

### ⏭ Next
1. User runs `20240102000000_grants.sql` in Supabase SQL Editor, restarts `npm run dev` (so `.env.local` is loaded), and signs up at `/signup`.
2. Fetch `mcp_token` into `MCP_TEST_TOKEN` in `.env.local` and run `node scripts/test-mcp.mjs`.
3. Mark MCP Server phase `[x]` and proceed to Dashboard CRUD UI + Public Invoice Page `/i/[public_slug]`.

### 🐛 Known Bugs / Notes
- Supabase SQL Editor table creation did not grant `SELECT/INSERT/UPDATE/DELETE` to `service_role` / `authenticated` automatically — fixed in `20240102000000_grants.sql`.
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
