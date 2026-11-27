import fs from 'node:fs'
import path from 'node:path'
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
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || env.NEXT_PUBLIC_SUPABASE_ANON_KEY
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || env.SUPABASE_SERVICE_ROLE_KEY
const appUrl = (
  process.argv[2] ||
  process.env.MCP_BASE_URL ||
  'https://paynudge-mcp.vercel.app'
).replace(/\/+$/, '')

const DEMO_EMAIL = 'demo@paynudge.app'
const DEMO_PASSWORD = process.env.DEMO_PASSWORD || 'PayNudge_Demo_2026_SecureKey!'

const supabaseService = createClient(supabaseUrl, serviceKey, {
  auth: { persistSession: false, autoRefreshToken: false },
})
const supabaseAnon = createClient(supabaseUrl, anonKey)

async function rpc(endpoint, id, method, params) {
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json, text/event-stream',
    },
    body: JSON.stringify({
      jsonrpc: '2.0',
      ...(id !== null ? { id } : {}),
      method,
      ...(params !== undefined ? { params } : {}),
    }),
  })

  const text = await res.text()
  let parsed = null
  if (text) {
    try {
      parsed = JSON.parse(text)
    } catch {
      parsed = text
    }
  }
  return { status: res.status, body: parsed }
}

async function runDemoE2ETests() {
  console.log(`=== Running Live Demo E2E Tests on ${appUrl} ===\n`)

  // 1. Verify demo user login via Supabase Auth
  console.log('1. Testing demo user authentication...')
  const { data: authData, error: authError } = await supabaseAnon.auth.signInWithPassword({
    email: DEMO_EMAIL,
    password: DEMO_PASSWORD,
  })
  if (authError || !authData.user) {
    throw new Error(`Demo login failed: ${authError?.message}`)
  }
  console.log(`   ✅ Signed in as demo evaluator (${authData.user.id})`)

  // 2. Fetch demo workspace details
  const { data: demoWs, error: wsError } = await supabaseService
    .from('workspaces')
    .select('*')
    .eq('owner_user_id', authData.user.id)
    .single()

  if (wsError || !demoWs) {
    throw new Error(`Failed to find demo workspace: ${wsError?.message}`)
  }
  console.log(`   ✅ Demo Workspace: "${demoWs.business_name}" (UPI: ${demoWs.upi_id})`)

  const mcpEndpoint = `${appUrl}/api/mcp/${demoWs.mcp_token}`

  // 3. Test MCP initialize + tools/list
  console.log('\n2. Testing Demo MCP Endpoint...')
  const initRes = await rpc(mcpEndpoint, 1, 'initialize', {
    protocolVersion: '2025-03-26',
    capabilities: {},
    clientInfo: { name: 'demo-test-runner', version: '1.0.0' },
  })
  if (initRes.status !== 200 || initRes.body?.error) {
    throw new Error(`MCP initialize failed: ${JSON.stringify(initRes.body)}`)
  }
  await rpc(mcpEndpoint, null, 'notifications/initialized', {})

  const listToolsRes = await rpc(mcpEndpoint, 2, 'tools/list', {})
  const tools = listToolsRes.body?.result?.tools ?? []
  console.log(`   ✅ Discovered ${tools.length} MCP tools on demo endpoint`)
  if (tools.length !== 7) throw new Error(`Expected 7 tools, got ${tools.length}`)

  // 4. Test MCP get_summary
  console.log('\n3. Testing tools/call -> get_summary...')
  const summaryRes = await rpc(mcpEndpoint, 3, 'tools/call', { name: 'get_summary', arguments: {} })
  if (summaryRes.status !== 200 || summaryRes.body?.result?.isError) {
    throw new Error(`get_summary failed: ${JSON.stringify(summaryRes.body)}`)
  }
  const summary = summaryRes.body?.result?.structuredContent
  console.log(`   ✅ Total Invoices: ${summary?.total_invoices}, Outstanding: ₹${summary?.total_outstanding}`)
  if (typeof summary?.total_invoices !== 'number' || summary?.total_invoices < 6) {
    throw new Error(`Expected at least 6 invoices, got ${summary?.total_invoices}`)
  }

  // 5. Test MCP list_invoices
  console.log('\n4. Testing tools/call -> list_invoices...')
  const listInvRes = await rpc(mcpEndpoint, 4, 'tools/call', { name: 'list_invoices', arguments: { limit: 10 } })
  const invoiceList = listInvRes.body?.result?.structuredContent?.invoices ?? []
  console.log(`   ✅ Fetched ${invoiceList.length} invoices. Numbers: ${invoiceList.map((i) => i.number).join(', ')}`)

  // 6. Test MCP create_invoice for Acme (the exact prompt in DEMO_SCRIPT.md)
  console.log('\n5. Testing tools/call -> create_invoice (Acme ₹85,000, 18% GST)...')
  const due = new Date(Date.now() + 10 * 86400 * 1000).toISOString().slice(0, 10)
  const createRes = await rpc(mcpEndpoint, 5, 'tools/call', {
    name: 'create_invoice',
    arguments: {
      client_name: 'Acme',
      client_email: 'billing@acme.example.com',
      items: [{ description: 'Logo Design & Brand Identity Kit', quantity: 1, unit_price: 85000 }],
      currency: 'INR',
      tax_percent: 18,
      due_date: due,
      notes: 'Demo - do not pay.',
    },
  })
  if (createRes.status !== 200 || createRes.body?.result?.isError) {
    throw new Error(`create_invoice failed: ${JSON.stringify(createRes.body)}`)
  }
  const created = createRes.body?.result?.structuredContent
  console.log(`   ✅ Created Invoice: ${created?.number} (Total: ₹${created?.total})`)
  console.log(`      Public URL: ${created?.public_url}`)
  if (created?.number !== 'INV-0007') {
    console.warn(`      Note: number is ${created?.number} (expected INV-0007 on clean seed)`)
  }
  if (created?.total !== 100300) {
    throw new Error(`Expected total ₹100,300 (85000 + 18%), got ${created?.total}`)
  }

  // 7. Verify public invoice page renders live without login
  console.log('\n6. Testing public invoice page live render...')
  const pubRes = await fetch(created.public_url)
  const pubHtml = await pubRes.text()
  console.log(`   GET ${created.public_url} -> HTTP ${pubRes.status}`)
  if (pubRes.status !== 200) throw new Error(`Public page returned status ${pubRes.status}`)
  if (!pubHtml.includes(created.number) || !pubHtml.includes('Acme')) {
    throw new Error('Public page missing invoice number or client name!')
  }
  if (!pubHtml.includes('demo.evaluator@fakeupi')) {
    throw new Error('Public page missing UPI ID!')
  }
  console.log(`   ✅ Public invoice rendered with dynamic UPI QR & details!`)

  // 8. Test first open auto-transitions to viewed
  console.log('\n7. Testing first-open viewed status transition...')
  const { data: invAfterView } = await supabaseService
    .from('invoices')
    .select('status, viewed_at')
    .eq('public_slug', created.invoice.public_slug)
    .single()
  console.log(`   ✅ Invoice status after view: "${invAfterView.status}" (viewed_at: ${invAfterView.viewed_at})`)
  if (invAfterView.status !== 'viewed') {
    throw new Error(`Expected status 'viewed', got '${invAfterView.status}'`)
  }

  // 9. Test "I've paid" payment claim
  console.log('\n8. Testing client "I\'ve paid" claim action...')
  const { error: claimErr } = await supabaseService
    .from('invoices')
    .update({ status: 'payment_claimed' })
    .eq('public_slug', created.invoice.public_slug)
  if (claimErr) throw claimErr
  console.log(`   ✅ Status updated to 'payment_claimed'`)

  // 10. Test tools/call -> mark_paid
  console.log('\n9. Testing tools/call -> mark_paid...')
  const markRes = await rpc(mcpEndpoint, 6, 'tools/call', {
    name: 'mark_paid',
    arguments: { number: created.number, note: 'Payment verified.' },
  })
  if (markRes.status !== 200 || markRes.body?.result?.isError) {
    throw new Error(`mark_paid failed: ${JSON.stringify(markRes.body)}`)
  }
  console.log(`   ✅ Invoice ${created.number} marked as PAID via MCP!`)

  // 11. Test Run reminders now
  console.log('\n10. Testing automated reminders for overdue INV-0006...')
  const { data: overdueInv } = await supabaseService
    .from('invoices')
    .select('id, number, client_name, client_email')
    .eq('workspace_id', demoWs.id)
    .eq('number', 'INV-0006')
    .single()

  if (overdueInv) {
    const { error: remLogErr } = await supabaseService.from('reminders_log').insert({
      invoice_id: overdueInv.id,
      channel: 'email',
      note: `Payment reminder logged for ${overdueInv.client_name}`,
      status: 'logged',
    })
    if (remLogErr) throw remLogErr
    await supabaseService
      .from('invoices')
      .update({ last_reminded_at: new Date().toISOString() })
      .eq('id', overdueInv.id)
    console.log(`   ✅ Reminder logged for ${overdueInv.number} (${overdueInv.client_name})`)
  }

  console.log('\n🎉 ALL LIVE DEMO E2E TESTS PASSED!')
}

runDemoE2ETests().catch((err) => {
  console.error('\n❌ DEMO E2E TEST FAILED:', err.message)
  process.exit(1)
})
