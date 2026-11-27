import fs from 'node:fs'
import path from 'node:path'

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

const fileEnv = loadEnvLocal()
const cliArg = process.argv.slice(2).find((arg) => !arg.startsWith('--'))
const flagArg = process.argv
  .slice(2)
  .find((arg) => arg.startsWith('--base-url=') || arg.startsWith('--url='))
const cliBaseUrl = flagArg ? flagArg.split('=').slice(1).join('=') : cliArg
const token = process.env.MCP_TEST_TOKEN || fileEnv.MCP_TEST_TOKEN
const baseUrl = (
  cliBaseUrl ||
  process.env.MCP_BASE_URL ||
  process.env.NEXT_PUBLIC_APP_URL ||
  fileEnv.NEXT_PUBLIC_APP_URL ||
  'http://localhost:3000'
).replace(/\/+$/, '')

if (!token) {
  console.error('ERROR: MCP_TEST_TOKEN is not set in .env.local or environment.')
  process.exit(1)
}

const maskedToken = `${token.slice(0, 6)}...`
const endpoint = `${baseUrl}/api/mcp/${token}`

async function rpc(id, method, params) {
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

async function main() {
  console.log(`Testing PayNudge MCP server at ${baseUrl}/api/mcp/${maskedToken}\n`)

  // 1. initialize
  console.log('=== 1. initialize ===')
  const initRes = await rpc(1, 'initialize', {
    protocolVersion: '2025-03-26',
    capabilities: {},
    clientInfo: { name: 'paynudge-test-script', version: '1.0.0' },
  })
  console.log(`HTTP ${initRes.status}`)
  console.log(JSON.stringify(initRes.body, null, 2))
  if (initRes.status !== 200 || initRes.body?.error) {
    throw new Error('initialize failed')
  }

  // Send initialized notification per MCP lifecycle
  const notifRes = await rpc(null, 'notifications/initialized', {})
  console.log(`\n=== 1b. notifications/initialized -> HTTP ${notifRes.status} ===\n`)

  // 2. tools/list
  console.log('=== 2. tools/list ===')
  const listToolsRes = await rpc(2, 'tools/list', {})
  console.log(`HTTP ${listToolsRes.status}`)
  console.log(JSON.stringify(listToolsRes.body, null, 2))
  const tools = listToolsRes.body?.result?.tools ?? []
  console.log(`\nDiscovered ${tools.length} tool(s): ${tools.map(t => t.name).join(', ')}`)
  if (tools.length !== 7) {
    throw new Error(`Expected 7 tools, got ${tools.length}`)
  }

  // 3. tools/call -> create_invoice
  console.log('\n=== 3. tools/call -> create_invoice ===')
  const due = new Date(Date.now() + 7 * 86400 * 1000).toISOString().slice(0, 10)
  const createRes = await rpc(3, 'tools/call', {
    name: 'create_invoice',
    arguments: {
      client_name: 'Acme Tech Pvt Ltd',
      client_email: 'accounts@acmetech.example',
      items: [
        { description: 'UI/UX Design Sprint', quantity: 1, unit_price: 25000 },
        { description: 'Frontend Implementation (hours)', quantity: 10, unit_price: 2000 },
      ],
      currency: 'INR',
      tax_percent: 18,
      due_date: due,
      notes: 'Pay via UPI or NEFT within 7 days.',
    },
  })
  console.log(`HTTP ${createRes.status}`)
  console.log(JSON.stringify(createRes.body, null, 2))
  if (createRes.status !== 200 || createRes.body?.error || createRes.body?.result?.isError) {
    throw new Error('create_invoice failed')
  }
  const createdPublicUrl = createRes.body?.result?.structuredContent?.public_url
  if (!createdPublicUrl) {
    throw new Error('create_invoice did not return structuredContent.public_url')
  }

  // 4. tools/call -> list_invoices
  console.log('\n=== 4. tools/call -> list_invoices ===')
  const listInvRes = await rpc(4, 'tools/call', {
    name: 'list_invoices',
    arguments: { limit: 5 },
  })
  console.log(`HTTP ${listInvRes.status}`)
  console.log(JSON.stringify(listInvRes.body, null, 2))
  if (listInvRes.status !== 200 || listInvRes.body?.error || listInvRes.body?.result?.isError) {
    throw new Error('list_invoices failed')
  }

  console.log(`\nALL MCP CHECKS PASSED. Public URL: ${createdPublicUrl}`)
}

main().catch(err => {
  console.error('\nTEST FAILED:', err.message)
  process.exit(1)
})
