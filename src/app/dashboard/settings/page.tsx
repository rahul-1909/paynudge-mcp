import { createSupabaseServerClient } from '@/lib/supabase/server'
import type { Workspace } from '@/lib/types'

export const instant = false

export default async function SettingsPage() {
  const supabase = await createSupabaseServerClient()
  const { data: workspace } = await supabase
    .from('workspaces')
    .select('*')
    .single() as { data: Workspace | null }

  return (
    <div className="space-y-6 max-w-lg">
      <h1 className="text-2xl font-bold text-gray-900">Settings</h1>

      <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-6 space-y-4">
        <h2 className="font-semibold text-gray-800">Workspace</h2>

        <div>
          <label className="block text-xs font-medium text-gray-500 uppercase tracking-wide mb-1">
            Business name
          </label>
          <p className="text-gray-900">{workspace?.business_name || '—'}</p>
        </div>

        <div>
          <label className="block text-xs font-medium text-gray-500 uppercase tracking-wide mb-1">
            GSTIN
          </label>
          <p className="text-gray-900">{workspace?.gstin || 'Not set'}</p>
        </div>

        <div>
          <label className="block text-xs font-medium text-gray-500 uppercase tracking-wide mb-1">
            UPI ID
          </label>
          <p className="text-gray-900">{workspace?.upi_id || 'Not set'}</p>
        </div>

        <div>
          <label className="block text-xs font-medium text-gray-500 uppercase tracking-wide mb-1">
            MCP Token (keep secret — give this to Claude)
          </label>
          <code className="block bg-gray-50 border border-gray-200 rounded-lg px-3 py-2 text-xs font-mono break-all text-gray-700">
            {workspace?.mcp_token ?? '—'}
          </code>
          <p className="text-xs text-gray-400 mt-1">
            MCP endpoint: {process.env.NEXT_PUBLIC_APP_URL}/api/mcp
          </p>
        </div>
      </div>
    </div>
  )
}
