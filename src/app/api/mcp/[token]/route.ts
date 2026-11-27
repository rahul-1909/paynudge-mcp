import { NextResponse } from 'next/server'
import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js'
import { createSupabaseServiceClient } from '@/lib/supabase/service'
import { createPayNudgeMcpServer } from '@/lib/mcp-server'

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers':
    'Content-Type, Accept, mcp-session-id, mcp-protocol-version',
}

function jsonRpcError(
  status: number,
  code: number,
  message: string,
  extraHeaders?: Record<string, string>
) {
  return NextResponse.json(
    {
      jsonrpc: '2.0',
      error: { code, message },
      id: null,
    },
    {
      status,
      headers: {
        ...CORS_HEADERS,
        ...extraHeaders,
      },
    }
  )
}

function withCors(response: Response): Response {
  const headers = new Headers(response.headers)
  for (const [key, value] of Object.entries(CORS_HEADERS)) {
    headers.set(key, value)
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  })
}

export async function POST(
  req: Request,
  context: { params: Promise<{ token: string }> }
) {
  const { token } = await context.params

  // Basic format guard — never log tokens
  if (!token || token.length < 16 || !/^[a-zA-Z0-9_-]+$/.test(token)) {
    return jsonRpcError(401, -32001, 'Unauthorized: invalid MCP token.')
  }

  const supabase = createSupabaseServiceClient()
  const { data: workspace, error: wsError } = await supabase
    .from('workspaces')
    .select('id, name, business_name, gstin, upi_id')
    .eq('mcp_token', token)
    .maybeSingle()

  if (wsError || !workspace) {
    return jsonRpcError(401, -32001, 'Unauthorized: invalid MCP token.')
  }

  // Stateless Streamable HTTP transport: fresh server + transport per request
  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
  })
  const server = createPayNudgeMcpServer(supabase, workspace)

  try {
    await server.connect(transport)
    const response = await transport.handleRequest(req)
    return withCors(response)
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Internal server error'
    console.error('MCP request error:', message)
    return jsonRpcError(500, -32603, 'Internal server error.')
  } finally {
    await server.close().catch(() => {})
  }
}

export async function GET() {
  return jsonRpcError(405, -32000, 'Method not allowed.', {
    Allow: 'POST, OPTIONS',
  })
}

export async function DELETE() {
  return jsonRpcError(405, -32000, 'Method not allowed.', {
    Allow: 'POST, OPTIONS',
  })
}

export async function OPTIONS() {
  return new NextResponse(null, {
    status: 204,
    headers: CORS_HEADERS,
  })
}
