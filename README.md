# PayNudge

> **Effortless invoicing and payment follow-ups for Indian freelancers and small agencies.**  
> Connect your own Claude (or ChatGPT) via a remote, stateless Model Context Protocol (MCP) server. Claude does the writing and negotiation; PayNudge handles storage, tracking, UPI QR codes, public invoice links, and scheduled follow-ups.

---

## 🎯 Key Highlights

- **Zero AI Inside the App**: Strict architectural boundary. No OpenAI/Anthropic/Gemini SDKs, no AI API keys, no server-side LLM calls (`npm run check:no-ai` verifies this). Claude or ChatGPT lives externally on the user's machine/account.
- **Remote Stateless MCP Server**: Official `@modelcontextprotocol/sdk` running on `/api/mcp/[token]` over Streamable HTTP, fully compatible with Vercel serverless functions.
- **Built for India**: Per-workspace invoice numbering (`INV-0001`), Indian Rupee formatting (`₹`), optional GSTIN with 18% GST calculation, and instant UPI QR codes (`upi://pay?pa=...`).
- **Human-in-the-Loop Web Dashboard**: View, edit, and create invoices in a clean, modern Next.js 16 UI.
- **Client Payment Experience**: Public `/i/[public_slug]` page with instant UPI QR scanning, print-to-PDF stylesheet, and an "I've paid" button that updates the invoice to `payment_claimed`.
- **Automated Follow-ups**: `/api/cron/daily` scheduled via `vercel.json` (`30 3 * * *`), automatically identifying overdue invoices in Indian Standard Time (`Asia/Kolkata`) with a 3-day cooldown to prevent spam.

---

## 🛠 Tech Stack

| Component | Technology |
|---|---|
| **Framework** | Next.js 16 (App Router, Turbopack, TypeScript) |
| **Styling** | Tailwind CSS v4 |
| **Database & Auth** | Supabase (PostgreSQL with Row Level Security + Auth) |
| **MCP Protocol** | `@modelcontextprotocol/sdk` (Stateless Web Standard HTTP transport) |
| **Email Reminders** | Resend REST API |
| **Scheduled Jobs** | Vercel Cron (`/api/cron/daily`) |
| **Hosting** | Vercel |

---

## 📡 MCP Tools Reference

Your external AI client (Claude Desktop / Claude Web / ChatGPT) gains access to 7 specialized tools via `/api/mcp/[token]`:

| Tool | Parameters | Description |
|---|---|---|
| `create_invoice` | `client_name`, `client_email?`, `items`, `currency?`, `tax_percent?`, `due_date`, `notes?` | Creates a new invoice, auto-assigns next number (`INV-0001`), generates unguessable public slug, returns shareable link. |
| `list_invoices` | `status?`, `limit?` | Lists recent invoices with line item count, totals, due dates, and status. |
| `get_invoice` | `invoice_id` or `invoice_number` | Retrieves complete invoice record with line items, tax breakdown, and public URL. |
| `update_invoice` | `invoice_id`, fields to update... | Updates client details, items, tax, due date, status, or notes. |
| `mark_paid` | `invoice_id` or `invoice_number`, `note?` | Sets invoice status to `paid`, records timestamp and optional note. |
| `send_reminder` | `invoice_id` or `invoice_number`, `note?` | Sends email reminder to client via Resend and logs attempt in reminder history. |
| `get_summary` | _none_ | Returns portfolio metrics: outstanding amount, overdue amount, paid this month, and count by status. |

---

## 🚀 Getting Started

### 1. Clone & Install Dependencies

```bash
git clone https://github.com/your-username/paynudge.git
cd paynudge
npm install
```

### 2. Configure Environment Variables

Create `.env.local` based on `.env.example`:

```bash
cp .env.example .env.local
```

Fill in your credentials:

```ini
# Supabase
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-supabase-anon-key
SUPABASE_SERVICE_ROLE_KEY=your-supabase-service-role-key

# App URL
NEXT_PUBLIC_APP_URL=http://localhost:3000

# Daily Cron Secret
CRON_SECRET=generate-a-secure-random-string

# Optional Email via Resend (logs safely to DB if unset)
RESEND_API_KEY=re_your_api_key
RESEND_FROM_EMAIL="PayNudge <onboarding@resend.dev>"
```

### 3. Database Setup (Supabase)

Run the SQL migration files in order in your **Supabase SQL Editor**:
1. `supabase/migrations/20240101000000_init.sql` (Creates `workspaces`, `invoices`, `reminders_log`, RLS policies, trigger)
2. `supabase/migrations/20240102000000_grants.sql` (Grants table and sequence permissions to `service_role` and `authenticated`)
3. `supabase/migrations/20240103000000_reminders_status.sql` (Adds `status` column to `reminders_log`)

### 4. Run the Dev Server

```bash
npm run dev
```

Visit [http://localhost:3000](http://localhost:3000), sign up with your email and business name to create your workspace and receive your unique `mcp_token`.

### 5. Seed Realistic Demo Invoices

Populate your workspace with sample Indian freelancer invoices (Paid, Payment Claimed, Overdue, Viewed, Sent):

```bash
node scripts/seed-demo.mjs
```

### 6. Verify Zero Internal AI

Ensure no forbidden AI SDKs or imports have leaked into the repository:

```bash
npm run check:no-ai
```

---

## 🤖 Connecting Claude to PayNudge

### Option A: Claude Desktop (Recommended)

Edit your Claude Desktop configuration file (`%APPDATA%\Claude\claude_desktop_config.json` on Windows or `~/Library/Application Support/Claude/claude_desktop_config.json` on macOS):

```json
{
  "mcpServers": {
    "paynudge": {
      "command": "npx",
      "args": [
        "-y",
        "@modelcontextprotocol/server-fetch",
        "https://your-domain.com/api/mcp/YOUR_WORKSPACE_TOKEN"
      ]
    }
  }
}
```

Or connect directly via any SSE/Streamable HTTP connector pointing to:
```
https://your-domain.com/api/mcp/<YOUR_WORKSPACE_TOKEN>
```

### Option B: Claude Web / Custom Connectors

1. Open Claude > **Settings / Integrations** > **Connectors**
2. Click **Add Custom Connector** > Choose **Web**
3. Paste your PayNudge Connector URL (copied from `/dashboard/settings`):
   ```
   https://your-domain.com/api/mcp/<YOUR_WORKSPACE_TOKEN>
   ```
4. Click **Add**. Claude can now view your balances, draft invoices, check payment statuses, and trigger reminders!

---

## 🌐 Deploying to Vercel

1. Push your repository to GitHub.
2. Import the project into [Vercel](https://vercel.com).
3. Set the Environment Variables in the Vercel dashboard:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY`
   - `NEXT_PUBLIC_APP_URL` (`https://<your-vercel-domain>.vercel.app`)
   - `CRON_SECRET`
   - `RESEND_API_KEY` (optional)
   - `RESEND_FROM_EMAIL` (optional)
4. Deploy! Vercel will automatically configure the daily cron job specified in `vercel.json` (`30 3 * * *` UTC = 9:00 AM IST).

To test the cron endpoint manually:
```bash
curl -X GET https://your-domain.com/api/cron/daily \
  -H "Authorization: Bearer YOUR_CRON_SECRET"
```

---

## 🧪 Testing

```bash
# Verify no AI packages or imports
npm run check:no-ai

# Linting and TypeScript build
npm run lint
npm run build

# Test MCP tools end-to-end against local/live endpoint
node scripts/test-mcp.mjs
```

---

## 📄 License

MIT
