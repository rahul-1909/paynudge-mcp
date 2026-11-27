# PayNudge

> **Invoicing and payment follow-up for Indian freelancers and small agencies.**  
> Connect your own Claude (or ChatGPT) to PayNudge over a remote, stateless Model Context Protocol (MCP) server. Claude handles all thinking and client drafting; PayNudge stores, serves, edits, tracks, and reminds — with **zero AI inside the app**.

- **Live App**: https://paynudge-mcp.vercel.app
- **2-Minute Evaluator Walkthrough**: See [`DEMO_SCRIPT.md`](./DEMO_SCRIPT.md) for exact sentences to test with Claude!
- **Demo / Evaluator Login**:
  - URL: https://paynudge-mcp.vercel.app/login
  - Credentials & MCP connector URL: see local file `SUBMISSION.local.txt` (or create a new account at `/signup`)

---

## Architecture

PayNudge uses a strict separation between **reasoning (external AI client)** and **system of record (PayNudge web app + database)**:

```
┌─────────────────────────────────────┐
│   User's Own Claude / ChatGPT       │  <-- All LLM thinking & drafting happens here
└──────────────────┬──────────────────┘
                   │ HTTPS JSON-RPC (Streamable HTTP MCP)
                   ▼
┌─────────────────────────────────────┐
│  PayNudge Stateless MCP Server      │  /api/mcp/[token]
│  (@modelcontextprotocol/sdk)        │  Validates token -> maps workspace
└──────────────────┬──────────────────┘
                   │
                   ▼
┌─────────────────────────────────────┐      ┌─────────────────────────────────┐
│  Supabase Postgres + Auth + RLS     │◀────▶│  Next.js 16 Dashboard (/dashboard)
│  workspaces / invoices / reminders  │      │  Human review & full CRUD edits  │
└──────────────────┬──────────────────┘      └─────────────────────────────────┘
                   │
         ┌─────────┴──────────┐
         ▼                    ▼
┌─────────────────┐  ┌──────────────────────────┐
│ Public Invoice  │  │ Daily Cron (/api/cron/daily)
│ /i/[slug]       │  │ 30 3 * * * UTC (9 AM IST) │
│ UPI QR + View   │  │ Overdue check + Resend    │
│ + "I've paid"   │  └──────────────────────────┘
└─────────────────┘
```

### Tech Stack

| Layer | Choice |
|---|---|
| Framework | Next.js 16 (App Router, TypeScript, Turbopack) |
| Styling | Tailwind CSS v4 |
| Database / Auth | Supabase (PostgreSQL + Row Level Security + Auth) |
| MCP Server | `@modelcontextprotocol/sdk` — Streamable HTTP, **stateless mode** (`/api/mcp/[token]`) |
| Email Reminders | Resend REST API (optional; safely logs if unconfigured) |
| Scheduled Jobs | Vercel Cron (`vercel.json` -> `30 3 * * *`) |
| Hosting | Vercel |

---

## Why PayNudge Needs More Than Claude

Claude alone is a stateless chat session — great at drafting polite follow-ups or parsing scope notes into line items, **but not enough to run receivables**:

1. **Persistent Multi-Tenant Ledger**: Sequential per-workspace invoice numbering (`INV-0001`), tax math, and payment status transitions stored safely in Postgres with RLS.
2. **Public Client Payment Link (`/i/[public_slug]`)**: Clients cannot log into your Claude chat. They need a clean, unauthenticated web link showing GST breakdown, a scannable dynamic **UPI QR code** (`upi://pay?pa=...&am=...`), Print/PDF export, first-open `viewed` tracking, and a one-click **"I've paid"** claim button.
3. **Human-Editable Web Dashboard (`/dashboard`)**: Freelancers need a deterministic UI to inspect totals, filter overdue invoices, fix line items directly, verify `payment_claimed` receipts, and audit reminder history.
4. **Scheduled Automated Reminders (`/api/cron/daily`)**: Chat sessions do not wake up at 9:00 AM IST to flag overdue invoices in `Asia/Kolkata` time and nudge clients with a 3-day anti-spam cooldown.

---

## MCP Tools (`/api/mcp/[token]`)

Your external Claude connects over Streamable HTTP and gets 7 workspace-scoped tools:

| Tool | Inputs | What it does |
|---|---|---|
| `create_invoice` | `client_name`, `client_email?`, `items[{description, quantity, unit_price}]`, `currency?` (`INR`), `tax_percent?`, `due_date` (`YYYY-MM-DD`), `notes?` | Assigns next `INV-xxxx` number, computes subtotal/tax/total, generates unguessable `public_slug`, sets `created_via='mcp'`, returns `public_url` and `dashboard_url`. |
| `list_invoices` | `status?`, `limit?` | Lists workspace invoices filtered by status with totals and public links. |
| `get_invoice` | `invoice_id` or `invoice_number` | Fetches full invoice details, line items, timestamps, and reminder log. |
| `update_invoice` | `invoice_id`, optional fields (`client_name`, `client_email`, `items`, `tax_percent`, `due_date`, `status`, `notes`) | Updates an existing invoice safely while preserving totals consistency. |
| `mark_paid` | `invoice_id` or `invoice_number`, `note?` | Marks invoice `paid`, sets `paid_at`, and appends note if provided. |
| `send_reminder` | `invoice_id` or `invoice_number`, `note?` | Sends an email reminder via shared Resend sender and logs `sent` / `logged` / `failed` / `skipped` in `reminders_log`. |
| `get_summary` | _none_ | Returns total outstanding, overdue amount, paid this month, and status counts. |

---

## Connect Claude to PayNudge

1. Sign up / log in at https://paynudge-mcp.vercel.app/dashboard/settings.
2. Fill in your **Business Name**, optional **GSTIN**, and **UPI ID**, then copy your unique **MCP Connector URL**:
   ```
   https://paynudge-mcp.vercel.app/api/mcp/<YOUR_WORKSPACE_TOKEN>
   ```
3. In Claude Web / Desktop:
   - Open **Claude** -> **Plugins** (or **Settings > Connectors**) -> filter to **Connectors**
   - Click **Add** -> **Custom** -> **Web**
   - Paste your Connector URL and click **Add**
4. Test with prompts like: *"Create an invoice for Acme Tech Pvt Ltd for ₹25,000 + 18% GST due next Friday"* or *"Show me all overdue invoices and send a reminder"*.

---

## Cost Per Customer (Estimate: ₹5–20 / month)

Because PayNudge runs **zero AI models on its own servers** (the customer brings their own Claude/ChatGPT subscription), infrastructure costs per active freelancer are purely lightweight CRUD + serverless compute:

| Resource | Typical Monthly Usage / Active Customer | Estimated Cost / Customer |
|---|---|---|
| Vercel Serverless & Bandwidth | ~200–500 SSR/MCP requests, ~50 MB bandwidth | ~₹2 – ₹8 |
| Supabase Postgres + Auth | ~50–100 rows (`~150 KB`), minimal auth refreshes | ~₹2 – ₹7 |
| Resend Transactional Email | ~20–60 invoice/reminder emails (free up to 3k/mo, then ~\$0.0007/email) | ~₹0 – ₹5 |
| **Total Infra COGS** | | **₹5 – ₹20 / customer / month** |

At standard SaaS pricing (e.g., ₹299–₹499/month), gross margin exceeds **93%+** with zero LLM token exposure.

---

## No-AI Proof

PayNudge enforces Hard Constraint #1 (**no AI SDKs, no AI API hosts, no AI keys inside the app**) programmatically:

```bash
npm run check:no-ai
```

What `scripts/check-no-ai.mjs` verifies:
- Inspects `package.json` and the full `package-lock.json` dependency tree (direct and transitive) for OpenAI, Anthropic, Google GenAI, Vercel AI SDK, LangChain, Groq, Mistral, Cohere, Ollama, Replicate, and HuggingFace packages (explicitly allowing only `@modelcontextprotocol/sdk`).
- Scans all source files (`src/`, `scripts/`, root configs) for AI SDK imports, instantiations, AI API hosts (`api.openai.com`, `api.anthropic.com`, `generativelanguage.googleapis.com`, etc.), and AI key names.
- Scans all `.env*` files for AI API key variables or token prefixes without ever printing secret values.

---

## Local Setup

### 1. Install Dependencies

```bash
git clone https://github.com/rahul-1909/paynudge-mcp.git
cd paynudge-mcp
npm install
```

### 2. Configure Environment Variables

Copy `.env.example` to `.env.local` and fill in your credentials:

```bash
cp .env.example .env.local
```

Required variables:
- `NEXT_PUBLIC_SUPABASE_URL` — Supabase project URL
- `NEXT_PUBLIC_SUPABASE_ANON_KEY` — Supabase anon/publishable key
- `SUPABASE_SERVICE_ROLE_KEY` — Supabase service role key (server-side only)
- `NEXT_PUBLIC_APP_URL` — `http://localhost:3000` locally, or production URL
- `CRON_SECRET` — Random secret required by `GET /api/cron/daily` (`Authorization: Bearer ...`)
- `RESEND_API_KEY` *(optional)* — Resend API key; if omitted, reminders log safely in `reminders_log`
- `RESEND_FROM_EMAIL` *(optional)* — Defaults to `PayNudge <onboarding@resend.dev>`
- `MCP_TEST_TOKEN` *(local script only)* — Workspace `mcp_token` from `/dashboard/settings`

### 3. Apply Supabase Migrations

Run the files in `supabase/migrations/` in order via the **Supabase SQL Editor**:
1. `20240101000000_init.sql`
2. `20240102000000_grants.sql`
3. `20240103000000_reminders_status.sql`

### 4. Run & Verify

```bash
# Start dev server
npm run dev

# Verify zero AI constraint, lint, and production build
npm run check:no-ai
npm run lint
npm run build

# Seed sample Indian freelancer invoices (optional)
node scripts/seed-demo.mjs

# Test MCP endpoint end-to-end (defaults to NEXT_PUBLIC_APP_URL, or pass base URL)
node scripts/test-mcp.mjs http://localhost:3000
```
