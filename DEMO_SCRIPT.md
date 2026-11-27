# PayNudge — 2-Minute Evaluator Demo Script

> **Product**: Invoicing & payment follow-up for Indian freelancers and agencies.  
> **Key Architecture**: **Zero AI inside the app**. You connect your own Claude (or ChatGPT) to PayNudge via remote MCP. Claude drafts and negotiates; PayNudge serves, stores, tracks, and reminds.

---

## ⚡ Prerequisites (30 Seconds Setup)

1. Open your `SUBMISSION.local.txt` file to get your **Demo Login** and **Demo MCP Connector URL**.
2. **Connect Claude**:
   - In Claude Web or Desktop, click **Settings** / **Plugins** -> **Connectors** -> **Add** (or *Add custom connector*).
   - Enter Name: `PayNudge Demo`
   - Paste the **Demo MCP Connector URL** from `SUBMISSION.local.txt`.
   - Leave **"No sign-in (Detected)"** selected and click **Add**.
3. **Open Dashboard**:
   - In your browser, open `https://paynudge-mcp.vercel.app/login` and log in with the evaluator credentials from `SUBMISSION.local.txt`.

---

## 🎬 2-Minute Walkthrough

### Step 1: Review Existing Invoices in Claude
In a new chat with Claude (ensure the PayNudge connector is enabled), type:

```text
Show my current invoice summary and list open invoices.
```

> **What happens**: Claude calls `get_summary` and `list_invoices` via the remote MCP server and displays your seeded invoices (`INV-0001` through `INV-0006`) with real-time totals, statuses, and due dates.

---

### Step 2: Create a New Invoice via Claude
In Claude, type the following exact sentence:

```text
Invoice Acme ₹85,000 for logo, 18% GST, due in 10 days
```

> **What happens**: Claude uses `create_invoice`, which:
> - Assigns the next sequential number **`INV-0007`**
> - Calculates **₹85,000 + 18% GST (₹15,300) = ₹1,00,300**
> - Automatically marks it `sent` with `created_via: 'mcp'`
> - Returns both the shareable **Public Payment URL** (`/i/<slug>`) and dashboard link.

---

### Step 3: Verify the "Created via Claude" Badge on Dashboard
1. Switch to your open browser tab at **`https://paynudge-mcp.vercel.app/dashboard`** (or refresh).
2. Look at the top row of the Invoices table:
   - Notice **`INV-0007`** for **Acme** with the purple badge: **🤖 Created via Claude**.

---

### Step 4: Full Invoice Editor
1. Click on **`INV-0007`** in the table (or click its View / Edit button).
2. In the invoice editor (`/dashboard/invoices/<id>`):
   - Notice the live totals, client details, and line item breakdown.
   - Click **+ Add Line Item** (e.g. `Brand Guide`, Qty `1`, Unit Price `15000`) or edit the existing line item.
   - Notice how the Subtotal, 18% GST, and Grand Total recalculate live.
   - Click **Save changes**.

---

### Step 5: Public Payment Page & Instant UPI QR
1. In the invoice editor, click **"Open Public Page"** (or open the link Claude provided: `https://paynudge-mcp.vercel.app/i/<public_slug>`).
2. Notice:
   - Status automatically transitions to **Viewed** on first open.
   - Client sees a clean, professional invoice with GSTIN and GST breakdown.
   - A dynamic **UPI QR code** is rendered client-side (`upi://pay?pa=demo.evaluator@fakeupi&pn=PayNudge%20Demo%20Studio&am=100300&cu=INR&tn=INV-0007`).
   - Click **Print / Save as PDF** to see the print-optimized stylesheet.
   - As the client, click **"I've paid"** -> status instantly changes to **Payment Claimed**.

---

### Step 6: Automated Follow-Ups & One-Click Reminders
1. Return to your dashboard at `https://paynudge-mcp.vercel.app/dashboard`.
2. Notice **`INV-0006`** (Neha Kapoor / Mumbai Retail Solutions) is marked **Overdue**.
3. In the top right header, click **"Run reminders now"**.
4. The system:
   - Evaluates all receivables against Indian Standard Time (`Asia/Kolkata`).
   - Identifies the overdue invoice that had no recent reminder.
   - Dispatches or logs the follow-up without spamming (enforcing a 3-day cooldown).
   - Displays a live result notification on the dashboard!

---

## 🎯 Verification Highlights
- **Zero Internal AI**: `npm run check:no-ai` guarantees 0 AI SDKs, models, or tokens reside inside PayNudge.
- **Stateless MCP**: Claude connects directly over HTTPS without storing session state.
- **Indian Freelancer Native**: Per-workspace numbering, INR formatting, GSTIN calculations, and UPI QR codes.
