import { createSupabaseServerClient } from '@/lib/supabase/server'
import type { Workspace, Invoice } from '@/lib/types'

export const instant = false

export default async function DashboardPage() {
  const supabase = await createSupabaseServerClient()

  // Fetch workspace
  const { data: workspace } = await supabase
    .from('workspaces')
    .select('*')
    .single() as { data: Workspace | null }

  // Fetch recent invoices
  const { data: invoices } = await supabase
    .from('invoices')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(10) as { data: Invoice[] | null }

  const statusColors: Record<string, string> = {
    draft: 'bg-gray-100 text-gray-700',
    sent: 'bg-blue-100 text-blue-700',
    viewed: 'bg-yellow-100 text-yellow-700',
    payment_claimed: 'bg-purple-100 text-purple-700',
    paid: 'bg-green-100 text-green-700',
    overdue: 'bg-red-100 text-red-700',
  }

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">
            {workspace?.business_name || workspace?.name || 'Dashboard'}
          </h1>
          <p className="text-sm text-gray-500 mt-1">
            MCP token:{' '}
            <code className="bg-gray-100 px-2 py-0.5 rounded text-xs font-mono">
              {workspace?.mcp_token ?? '—'}
            </code>
          </p>
        </div>
        <a
          href="/dashboard/invoices/new"
          className="bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold px-4 py-2 rounded-lg transition-colors"
        >
          + New Invoice
        </a>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        {(['draft', 'sent', 'paid', 'overdue'] as const).map(s => {
          const count = invoices?.filter(i => i.status === s).length ?? 0
          return (
            <div key={s} className="bg-white rounded-xl shadow-sm p-5 border border-gray-100">
              <p className="text-xs uppercase tracking-wide text-gray-400 font-medium">{s}</p>
              <p className="text-3xl font-bold text-gray-900 mt-1">{count}</p>
            </div>
          )
        })}
      </div>

      {/* Recent invoices table */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
        <div className="px-6 py-4 border-b border-gray-100">
          <h2 className="font-semibold text-gray-800">Recent Invoices</h2>
        </div>
        {!invoices || invoices.length === 0 ? (
          <div className="px-6 py-12 text-center text-gray-400 text-sm">
            No invoices yet. Create one above or ask Claude via MCP.
          </div>
        ) : (
          <table className="w-full text-sm">
            <thead className="bg-gray-50 text-xs uppercase text-gray-400">
              <tr>
                <th className="text-left px-6 py-3">Number</th>
                <th className="text-left px-6 py-3">Client</th>
                <th className="text-left px-6 py-3">Due</th>
                <th className="text-left px-6 py-3">Status</th>
                <th className="text-left px-6 py-3">Via</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {invoices.map(inv => (
                <tr key={inv.id} className="hover:bg-gray-50 transition-colors">
                  <td className="px-6 py-4 font-mono font-medium">{inv.number}</td>
                  <td className="px-6 py-4">
                    <div>{inv.client_name}</div>
                    <div className="text-gray-400 text-xs">{inv.client_email}</div>
                  </td>
                  <td className="px-6 py-4 text-gray-600">{inv.due_date}</td>
                  <td className="px-6 py-4">
                    <span className={`inline-block px-2 py-0.5 rounded-full text-xs font-medium ${statusColors[inv.status]}`}>
                      {inv.status}
                    </span>
                  </td>
                  <td className="px-6 py-4 text-gray-400 capitalize">{inv.created_via}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  )
}
