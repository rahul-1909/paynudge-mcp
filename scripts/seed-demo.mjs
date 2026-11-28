import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { createClient } from '@supabase/supabase-js'

function loadEnvLocal() {
  const envPath = path.resolve(process.cwd(), '.env.local')
  if (!fs.existsSync(envPath)) return {}
  const env = {}
  for (const rawLine of fs.readFileSync(envPath, 'utf8').replace(/^\uFEFF/, '').split(/\r?\n/)) {
    const line = rawLine.trim()
    if (!line || line.startsWith('#')) continue
    const eqIndex = line.indexOf('=')
    if (eqIndex === -1) continue
    const key = line.slice(0, eqIndex).trim()
    let val = line.slice(eqIndex + 1).trim()
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1)
    }
    env[key] = val
  }
  return env
}

const env = loadEnvLocal()
const supabaseUrl = (process.env.NEXT_PUBLIC_SUPABASE_URL || env.NEXT_PUBLIC_SUPABASE_URL || '').replace(/\/+$/, '')
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || env.SUPABASE_SERVICE_ROLE_KEY
// Always write SUBMISSION.local.txt with the live production URL.
// NEXT_PUBLIC_APP_URL in .env.local may point to localhost for local dev — ignore it here.
const PROD_URL = 'https://paynudge-mcp.vercel.app'
const appUrl = PROD_URL

if (!supabaseUrl || !serviceKey) {
  console.error('ERROR: NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY missing.')
  process.exit(1)
}

const supabase = createClient(supabaseUrl, serviceKey, {
  auth: { persistSession: false, autoRefreshToken: false },
})

const DEMO_EMAIL = 'demo@paynudge.app'
const DEMO_PASSWORD = process.env.DEMO_PASSWORD || 'PayNudge_Demo_2026_SecureKey!'
const DEMO_BUSINESS_NAME = 'PayNudge Demo Studio'
const DEMO_UPI_ID = 'demo.evaluator@fakeupi'
const DEMO_GSTIN = '29ABCDE1234F1Z5'

async function ensureDemoUserAndWorkspace() {
  // 1. Check if demo user already exists
  const { data: userList, error: listError } = await supabase.auth.admin.listUsers()
  if (listError) {
    throw new Error(`Failed to list users: ${listError.message}`)
  }

  let demoUser = userList.users.find((u) => u.email?.toLowerCase() === DEMO_EMAIL.toLowerCase())

  if (!demoUser) {
    console.log(`Creating fresh demo evaluator user: ${DEMO_EMAIL}`)
    const { data: created, error: createError } = await supabase.auth.admin.createUser({
      email: DEMO_EMAIL,
      password: DEMO_PASSWORD,
      email_confirm: true,
      user_metadata: {
        name: 'Demo Evaluator',
        business_name: DEMO_BUSINESS_NAME,
      },
    })
    if (createError || !created.user) {
      throw new Error(`Failed to create demo user: ${createError?.message}`)
    }
    demoUser = created.user
  } else {
    console.log(`Reusing existing demo evaluator user: ${DEMO_EMAIL} (${demoUser.id})`)
    const { error: updateError } = await supabase.auth.admin.updateUserById(demoUser.id, {
      password: DEMO_PASSWORD,
      email_confirm: true,
      user_metadata: {
        name: 'Demo Evaluator',
        business_name: DEMO_BUSINESS_NAME,
      },
    })
    if (updateError) {
      throw new Error(`Failed to update demo user password: ${updateError.message}`)
    }
  }

  // 2. Fetch or create the demo workspace
  let { data: workspace, error: wsError } = await supabase
    .from('workspaces')
    .select('*')
    .eq('owner_user_id', demoUser.id)
    .maybeSingle()

  if (wsError) {
    throw new Error(`Failed to fetch workspace: ${wsError.message}`)
  }

  if (!workspace) {
    console.log('Creating workspace for demo user...')
    const token = crypto.randomBytes(32).toString('hex')
    const { data: newWs, error: insertWsError } = await supabase
      .from('workspaces')
      .insert({
        owner_user_id: demoUser.id,
        name: 'Demo Evaluator',
        business_name: DEMO_BUSINESS_NAME,
        upi_id: DEMO_UPI_ID,
        gstin: DEMO_GSTIN,
        mcp_token: token,
      })
      .select('*')
      .single()
    if (insertWsError) throw insertWsError
    workspace = newWs
  } else {
    // Ensure demo workspace settings match exactly
    const { data: updatedWs, error: updWsError } = await supabase
      .from('workspaces')
      .update({
        business_name: DEMO_BUSINESS_NAME,
        upi_id: DEMO_UPI_ID,
        gstin: DEMO_GSTIN,
      })
      .eq('id', workspace.id)
      .select('*')
      .single()
    if (updWsError) throw updWsError
    workspace = updatedWs
  }

  // SAFETY CHECK: Verify this is strictly the demo user's workspace
  if (workspace.owner_user_id !== demoUser.id) {
    throw new Error('FATAL: Workspace does not belong to demo evaluator user!')
  }

  return { demoUser, workspace }
}

async function seed() {
  console.log('🌱 Starting PayNudge Evaluator Demo Seeder...\n')

  const { demoUser, workspace } = await ensureDemoUserAndWorkspace()
  console.log(`Target Workspace: "${workspace.business_name}" (${workspace.id})`)
  console.log(`UPI ID: ${workspace.upi_id} (obviously fake / non-payable)`)

  // 3. Reset ONLY the demo workspace (never touches user's personal workspace)
  console.log('\nCleaning existing invoices from Demo workspace only...')
  const { error: delError } = await supabase
    .from('invoices')
    .delete()
    .eq('workspace_id', workspace.id)

  if (delError) {
    throw new Error(`Failed to clear demo invoices: ${delError.message}`)
  }

  // Calculate realistic dates in Asia/Kolkata
  const today = new Date()
  const daysAgoIso = (n) => {
    const d = new Date(today)
    d.setDate(d.getDate() - n)
    return d.toISOString()
  }
  const daysAgoDate = (n) => daysAgoIso(n).slice(0, 10)
  const daysAheadDate = (n) => {
    const d = new Date(today)
    d.setDate(d.getDate() + n)
    return d.toISOString().slice(0, 10)
  }

  // Exactly 6 invoices: draft, sent, viewed, payment_claimed, paid, overdue
  const demoInvoices = [
    {
      number: 'INV-0001',
      status: 'draft',
      client_name: 'Aditi Sen (Kolkata Crafts Pvt Ltd)',
      client_email: 'aditi@kolkatacrafts.example.com',
      currency: 'INR',
      issue_date: daysAgoDate(2),
      due_date: daysAheadDate(14),
      tax_percent: 18,
      notes: 'Demo - do not pay. Draft proposal for handmade product packaging.',
      created_via: 'dashboard',
      line_items: [
        { description: 'Handmade Packaging & Box Design', qty: 2, unit_price: 15000 },
        { description: 'Typography & Brand Identity Kit', qty: 1, unit_price: 20000 },
      ],
    },
    {
      number: 'INV-0002',
      status: 'sent',
      client_name: 'Rohan Mehra (Delhi CloudOps)',
      client_email: 'rohan@delhicloudops.example.com',
      currency: 'INR',
      issue_date: daysAgoDate(3),
      due_date: daysAheadDate(7),
      tax_percent: 18,
      notes: 'Demo - do not pay. DevOps pipeline and Kubernetes orchestration.',
      created_via: 'mcp',
      line_items: [
        { description: 'Cloud Architecture & Docker Containerization', qty: 1, unit_price: 45000 },
      ],
    },
    {
      number: 'INV-0003',
      status: 'viewed',
      client_name: 'Vikram Malhotra (Bengaluru Analytics)',
      client_email: 'vikram@bengaluruanalytics.example.com',
      currency: 'INR',
      issue_date: daysAgoDate(6),
      due_date: daysAheadDate(5),
      tax_percent: 18,
      notes: 'Demo - do not pay. User cohort analysis and funnel optimization.',
      created_via: 'mcp',
      viewed_at: daysAgoIso(2),
      line_items: [
        { description: 'Product Analytics Dashboard & UX Audit', qty: 1, unit_price: 40000 },
      ],
    },
    {
      number: 'INV-0004',
      status: 'payment_claimed',
      client_name: 'Pooja Reddy (Hyderabad Fintech Labs)',
      client_email: 'pooja@hyderabadfintech.example.com',
      currency: 'INR',
      issue_date: daysAgoDate(10),
      due_date: daysAheadDate(3),
      tax_percent: 18,
      notes: 'Demo - do not pay. Client reported payment completed via UPI.',
      created_via: 'dashboard',
      viewed_at: daysAgoIso(4),
      line_items: [
        { description: 'Core Banking Microservice Wireframing', qty: 1, unit_price: 60000 },
      ],
    },
    {
      number: 'INV-0005',
      status: 'paid',
      client_name: 'Siddharth Joshi (Pune Robotics)',
      client_email: 'siddharth@punerobotics.example.com',
      currency: 'INR',
      issue_date: daysAgoDate(20),
      due_date: daysAgoDate(10),
      tax_percent: 18,
      notes: 'Demo - do not pay. Paid in full via NEFT.',
      created_via: 'mcp',
      viewed_at: daysAgoIso(18),
      paid_at: daysAgoIso(10),
      line_items: [
        { description: 'Robotics Telemetry Web UI Sprint 1', qty: 1, unit_price: 75000 },
      ],
    },
    {
      number: 'INV-0006',
      status: 'overdue',
      client_name: 'Neha Kapoor (Mumbai Retail Solutions)',
      client_email: 'neha@mumbairetail.example.com',
      currency: 'INR',
      issue_date: daysAgoDate(25),
      due_date: daysAgoDate(8),
      tax_percent: 18,
      notes: 'Demo - do not pay. Overdue payment follow-up.',
      created_via: 'mcp',
      viewed_at: daysAgoIso(12),
      last_reminded_at: null, // CRITICAL: no recent reminder so running reminders immediately picks this up
      line_items: [
        { description: 'E-commerce Catalog & Mobile UI Optimization', qty: 1, unit_price: 35000 },
      ],
    },
  ]

  console.log('\nSeeding 6 demo invoices (INV-0001 through INV-0006):')
  const seeded = []
  for (const inv of demoInvoices) {
    const publicSlug = crypto.randomBytes(16).toString('hex')
    const { data: inserted, error: insErr } = await supabase
      .from('invoices')
      .insert({
        workspace_id: workspace.id,
        number: inv.number,
        client_name: inv.client_name,
        client_email: inv.client_email,
        currency: inv.currency,
        line_items: inv.line_items,
        tax_percent: inv.tax_percent,
        notes: inv.notes,
        issue_date: inv.issue_date,
        due_date: inv.due_date,
        status: inv.status,
        public_slug: publicSlug,
        created_via: inv.created_via,
        viewed_at: inv.viewed_at || null,
        paid_at: inv.paid_at || null,
        last_reminded_at: inv.last_reminded_at || null,
      })
      .select('id, number, status, public_slug')
      .single()

    if (insErr) {
      throw new Error(`Failed to insert ${inv.number}: ${insErr.message}`)
    }
    seeded.push(inserted)
    console.log(`  [${inserted.number}] ${inserted.status.padEnd(16)} -> ${inv.client_name}`)
  }

  // Next invoice will be INV-0007!
  console.log('\n✅ Successfully seeded exactly 6 invoices (INV-0001 .. INV-0006).')
  console.log('The next invoice created by Claude or dashboard will be INV-0007.')

  // 4. Update / write SUBMISSION.local.txt
  const submissionPath = path.resolve(process.cwd(), 'SUBMISSION.local.txt')
  const mcpUrl = `${appUrl}/api/mcp/${workspace.mcp_token}`
  const submissionContent = `# PayNudge — Submission & Evaluator Credentials
(DO NOT COMMIT — Keep local)

## 🌐 Live Application
- App URL: ${appUrl}
- Login URL: ${appUrl}/login

## 👤 Evaluator Demo Account
- Email: ${DEMO_EMAIL}
- Password: ${DEMO_PASSWORD}
- Business Name: ${DEMO_BUSINESS_NAME}
- Fake Non-Payable UPI ID: ${DEMO_UPI_ID}

## 🤖 Remote MCP Connector for Claude
- MCP Server URL:
  ${mcpUrl}

## ⚡ Quick Connect Steps in Claude
1. Open Claude (Web or Desktop) and go to Settings / Plugins -> Connectors.
2. Click "Add" (or "Add custom connector").
3. Fill in:
   - Name: PayNudge Demo
   - MCP server URL: ${mcpUrl}
4. Leave "No sign-in (Detected)" selected and click "Add".
5. Start a new chat and ask:
   "What invoices do I currently have in PayNudge?"
`
  fs.writeFileSync(submissionPath, submissionContent, 'utf8')
  console.log(`\nWritten evaluator credentials to SUBMISSION.local.txt (gitignored).`)

  return {
    appUrl,
    demoEmail: DEMO_EMAIL,
    workspaceId: workspace.id,
    mcpUrl,
    invoiceCount: seeded.length,
  }
}

seed().catch((err) => {
  console.error('\nSeed failed:', err.message)
  process.exit(1)
})
