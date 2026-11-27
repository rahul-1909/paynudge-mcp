import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { createClient } from '@supabase/supabase-js'

function loadEnvLocal() {
  const envPath = path.resolve(process.cwd(), '.env.local')
  if (!fs.existsSync(envPath)) return {}
  const env = {}
  for (const rawLine of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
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
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || env.NEXT_PUBLIC_SUPABASE_URL
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || env.SUPABASE_SERVICE_ROLE_KEY
const appUrl = (
  process.env.NEXT_PUBLIC_APP_URL ||
  env.NEXT_PUBLIC_APP_URL ||
  'http://localhost:3000'
).replace(/\/+$/, '')

if (!supabaseUrl || !serviceKey) {
  console.error('ERROR: NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY missing in .env.local')
  process.exit(1)
}

const supabase = createClient(supabaseUrl, serviceKey, {
  auth: { persistSession: false, autoRefreshToken: false },
})

async function seed() {
  console.log('🌱 Starting PayNudge sample invoice seeding...')

  // Find target workspace
  const { data: workspaces, error: wsError } = await supabase
    .from('workspaces')
    .select('id, name, business_name, upi_id, mcp_token')
    .order('created_at', { ascending: true })
    .limit(1)

  if (wsError || !workspaces || workspaces.length === 0) {
    console.error('❌ Could not find a workspace. Please sign up or create a workspace first.')
    process.exit(1)
  }

  const workspace = workspaces[0]
  console.log(`Using workspace: "${workspace.business_name || workspace.name}" (${workspace.id})`)

  // Ensure workspace has sample UPI ID if missing
  if (!workspace.upi_id) {
    await supabase
      .from('workspaces')
      .update({
        upi_id: 'rahuldesign@icici',
        business_name: workspace.business_name || 'Rahul Design Studio',
      })
      .eq('id', workspace.id)
    console.log('Updated workspace UPI ID to rahuldesign@icici')
  }

  const today = new Date()
  const daysAgo = (n) => {
    const d = new Date(today)
    d.setDate(d.getDate() - n)
    return d.toISOString().split('T')[0]
  }
  const daysAhead = (n) => {
    const d = new Date(today)
    d.setDate(d.getDate() + n)
    return d.toISOString().split('T')[0]
  }

  const sampleInvoices = [
    {
      client_name: 'Kavya Sharma (FinFlow Tech)',
      client_email: 'kavya@finflow.example.com',
      currency: 'INR',
      issue_date: daysAgo(35),
      due_date: daysAgo(20),
      status: 'paid',
      created_via: 'mcp',
      tax_percent: 18,
      notes: 'Brand design system and typography guidelines. Paid via UPI.',
      line_items: [
        { description: 'Design System & Figma Component Library', quantity: 1, unit_price: 60000 },
        { description: 'Brand Identity Guidelines & Asset Export', quantity: 1, unit_price: 25000 },
      ],
      paid_at: new Date(Date.now() - 15 * 86400000).toISOString(),
      viewed_at: new Date(Date.now() - 30 * 86400000).toISOString(),
    },
    {
      client_name: 'Arjun Mehta (SwiftScale Media)',
      client_email: 'arjun@swiftscale.example.com',
      currency: 'INR',
      issue_date: daysAgo(10),
      due_date: daysAhead(5),
      status: 'payment_claimed',
      created_via: 'dashboard',
      tax_percent: 18,
      notes: 'Fullstack Next.js web application milestone 1 deliverables.',
      line_items: [
        { description: 'Frontend Next.js App Router Architecture', quantity: 1, unit_price: 50000 },
        { description: 'Tailwind CSS UI Implementation & Responsiveness', quantity: 1, unit_price: 20000 },
      ],
      viewed_at: new Date(Date.now() - 8 * 86400000).toISOString(),
    },
    {
      client_name: 'Priya Nair (UrbanNest Interiors)',
      client_email: 'priya@urbannest.example.com',
      currency: 'INR',
      issue_date: daysAgo(25),
      due_date: daysAgo(10),
      status: 'overdue',
      created_via: 'mcp',
      tax_percent: 0,
      notes: 'Monthly design retainer for ongoing promotional creatives.',
      line_items: [
        { description: 'Social Media & Ad Creative Design Retainer (Month 1)', quantity: 1, unit_price: 45000 },
      ],
      viewed_at: new Date(Date.now() - 22 * 86400000).toISOString(),
      last_reminded_at: new Date(Date.now() - 4 * 86400000).toISOString(),
    },
    {
      client_name: 'Rohan Verma (ZetaLogistics)',
      client_email: 'rohan@zetalogistics.example.com',
      currency: 'INR',
      issue_date: daysAgo(5),
      due_date: daysAhead(10),
      status: 'viewed',
      created_via: 'mcp',
      tax_percent: 18,
      notes: 'API performance optimization and indexing audit.',
      line_items: [
        { description: 'Postgres Query Optimization & Indexing Review', quantity: 1, unit_price: 35000 },
        { description: 'Serverless Caching Layer Architecture', quantity: 1, unit_price: 15000 },
      ],
      viewed_at: new Date(Date.now() - 2 * 86400000).toISOString(),
    },
    {
      client_name: 'Ananya Deshmukh (Zenith Edutech)',
      client_email: 'ananya@zenithedutech.example.com',
      currency: 'INR',
      issue_date: daysAgo(1),
      due_date: daysAhead(14),
      status: 'sent',
      created_via: 'dashboard',
      tax_percent: 18,
      notes: 'Interactive learning dashboard wireframes & UI specs.',
      line_items: [
        { description: 'Student Dashboard UX Wireframing', quantity: 1, unit_price: 30000 },
      ],
    },
  ]

  let count = 0
  for (const item of sampleInvoices) {
    // Get next invoice number
    const { data: numData, error: numError } = await supabase.rpc('next_invoice_number', {
      ws_id: workspace.id,
    })

    const invoiceNumber = numError || !numData ? `INV-${String(Date.now()).slice(-4)}` : numData
    const publicSlug = crypto.randomBytes(16).toString('hex')

    const { data: inserted, error: insertError } = await supabase
      .from('invoices')
      .insert({
        workspace_id: workspace.id,
        number: invoiceNumber,
        client_name: item.client_name,
        client_email: item.client_email,
        currency: item.currency,
        line_items: item.line_items,
        tax_percent: item.tax_percent,
        notes: item.notes,
        issue_date: item.issue_date,
        due_date: item.due_date,
        status: item.status,
        public_slug: publicSlug,
        created_via: item.created_via,
        viewed_at: item.viewed_at || null,
        paid_at: item.paid_at || null,
        last_reminded_at: item.last_reminded_at || null,
      })
      .select('id, number, status, public_slug')
      .single()

    if (insertError) {
      console.error(`Failed to insert invoice for ${item.client_name}:`, insertError.message)
      continue
    }

    count++
    console.log(
      `  [${inserted.number}] ${inserted.status.padEnd(16)} -> ${item.client_name} (${appUrl}/i/${inserted.public_slug})`
    )

    // Add a reminder record for overdue invoice
    if (item.status === 'overdue') {
      await supabase.from('reminders_log').insert({
        invoice_id: inserted.id,
        channel: 'email',
        note: 'Payment overdue follow-up sent via automated reminder.',
        sent_at: item.last_reminded_at,
        status: 'logged',
      })
    }
  }

  console.log(`\n🎉 Successfully seeded ${count} sample invoices!`)
  console.log(`Visit your dashboard at: ${appUrl}/dashboard`)
}

seed().catch((err) => {
  console.error('Seed script error:', err)
  process.exit(1)
})
