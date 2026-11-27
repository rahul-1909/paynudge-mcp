'use client'

import { useActionState, useState, useTransition } from 'react'
import {
  regenerateMcpTokenAction,
  updateWorkspaceSettingsAction,
  type WorkspaceActionResult,
} from '@/app/actions/workspace'
import type { Workspace } from '@/lib/types'

interface Props {
  workspace: Workspace
  appUrl: string
}

const initialState: WorkspaceActionResult = {}

export default function SettingsClient({ workspace, appUrl }: Props) {
  const [state, formAction, pending] = useActionState(
    updateWorkspaceSettingsAction,
    initialState
  )

  const [businessName, setBusinessName] = useState(
    workspace.business_name || workspace.name || ''
  )
  const [gstin, setGstin] = useState(workspace.gstin ?? '')
  const [upiId, setUpiId] = useState(workspace.upi_id ?? '')

  const [mcpToken, setMcpToken] = useState(workspace.mcp_token)
  const [copied, setCopied] = useState(false)
  const [confirmRegen, setConfirmRegen] = useState(false)
  const [regenMessage, setRegenMessage] = useState<string | null>(null)
  const [regenError, setRegenError] = useState<string | null>(null)
  const [isRegenerating, startRegenerating] = useTransition()

  const connectorUrl = `${appUrl}/api/mcp/${mcpToken}`

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(connectorUrl)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      // Ignore clipboard failure
    }
  }

  function handleRegenerate() {
    setRegenError(null)
    setRegenMessage(null)
    startRegenerating(async () => {
      const res = await regenerateMcpTokenAction()
      setConfirmRegen(false)
      if (res.error) {
        setRegenError(res.error)
        return
      }
      if (res.mcp_token) {
        setMcpToken(res.mcp_token)
      }
      setRegenMessage(res.success ?? 'Token regenerated.')
    })
  }

  return (
    <div className="space-y-6 max-w-2xl">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Settings
        </h1>
        <p className="text-sm text-slate-500 mt-1">
          Configure your invoice profile, UPI payment ID, and Claude MCP connector.
        </p>
      </div>

      {/* Business & Payment Settings */}
      <form
        action={formAction}
        className="bg-white rounded-xl border border-slate-200 shadow-2xs p-6 space-y-5"
      >
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            Business &amp; Payment Profile
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Shown on your invoices and used to generate UPI QR codes.
          </p>
        </div>

        <div className="space-y-4">
          <div>
            <label
              htmlFor="business_name"
              className="block text-sm font-medium text-slate-700 mb-1"
            >
              Business / Freelancer Name
            </label>
            <input
              id="business_name"
              name="business_name"
              type="text"
              required
              value={businessName}
              onChange={e => setBusinessName(e.target.value)}
              placeholder="Rahul Design Studio"
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="gstin"
                className="block text-sm font-medium text-slate-700 mb-1"
              >
                GSTIN <span className="text-slate-400 font-normal">(optional)</span>
              </label>
              <input
                id="gstin"
                name="gstin"
                type="text"
                value={gstin}
                onChange={e => setGstin(e.target.value)}
                placeholder="29ABCDE1234F1Z5"
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-mono uppercase text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500"
              />
            </div>

            <div>
              <label
                htmlFor="upi_id"
                className="block text-sm font-medium text-slate-700 mb-1"
              >
                UPI ID <span className="text-slate-400 font-normal">(for QR pay)</span>
              </label>
              <input
                id="upi_id"
                name="upi_id"
                type="text"
                value={upiId}
                onChange={e => setUpiId(e.target.value)}
                placeholder="rahul@okicici"
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500"
              />
            </div>
          </div>
        </div>

        {state.error && (
          <p className="text-sm text-rose-600 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">
            {state.error}
          </p>
        )}

        {state.success && (
          <p className="text-sm text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2">
            {state.success}
          </p>
        )}

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={pending}
            className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white text-sm font-semibold transition-colors"
          >
            {pending ? 'Saving…' : 'Save settings'}
          </button>
        </div>
      </form>

      {/* MCP Connector Card */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-2xs p-6 space-y-5">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            Claude Remote MCP Connector
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Keep this URL private — anyone with it can create and manage invoices in this workspace.
          </p>
        </div>

        <div className="space-y-2">
          <label className="block text-xs font-medium uppercase tracking-wider text-slate-500">
            MCP Connector URL
          </label>
          <div className="flex flex-col sm:flex-row gap-2">
            <code className="flex-1 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-mono text-slate-800 break-all select-all">
              {connectorUrl}
            </code>
            <button
              type="button"
              onClick={handleCopy}
              className="shrink-0 px-3.5 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold transition-colors"
            >
              {copied ? 'Copied!' : 'Copy URL'}
            </button>
          </div>
        </div>

        {/* Regenerate token with inline confirmation */}
        <div className="pt-1">
          {!confirmRegen ? (
            <button
              type="button"
              onClick={() => setConfirmRegen(true)}
              className="text-xs font-medium text-rose-600 hover:text-rose-700 hover:underline"
            >
              Regenerate token…
            </button>
          ) : (
            <div className="rounded-lg border border-rose-200 bg-rose-50/70 p-3 space-y-2.5">
              <p className="text-xs text-rose-800">
                Regenerating immediately invalidates your current MCP URL. Existing Claude connections will stop working until updated.
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleRegenerate}
                  disabled={isRegenerating}
                  className="px-3 py-1.5 rounded-md bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white text-xs font-semibold"
                >
                  {isRegenerating ? 'Regenerating…' : 'Yes, regenerate token'}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmRegen(false)}
                  disabled={isRegenerating}
                  className="px-3 py-1.5 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-medium"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}

          {regenError && (
            <p className="text-xs text-rose-600 mt-2">{regenError}</p>
          )}
          {regenMessage && (
            <p className="text-xs text-emerald-700 mt-2">{regenMessage}</p>
          )}
        </div>

        {/* Plain-English steps matching Claude's UI */}
        <div className="border-t border-slate-100 pt-4">
          <h3 className="text-sm font-semibold text-slate-800 mb-2.5">
            How to connect in Claude
          </h3>
          <ol className="space-y-2 text-sm text-slate-600 list-decimal list-inside">
            <li>
              In Claude, open <strong className="font-medium text-slate-800">Plugins / Connectors</strong> and click{' '}
              <strong className="font-medium text-slate-800">Add</strong> (or <em>Add custom connector</em>).
            </li>
            <li>
              In the <strong className="font-medium text-slate-800">Name</strong> field, enter{' '}
              <code className="bg-slate-100 px-1.5 py-0.5 rounded text-indigo-600 font-mono text-xs">PayNudge</code>.
            </li>
            <li>
              In the <strong className="font-medium text-slate-800">MCP server URL</strong> field, paste your copied connector URL from above.
            </li>
            <li>
              Click <strong className="font-medium text-slate-800">Continue</strong> / <strong className="font-medium text-slate-800">Add</strong>. Claude is now connected to your invoices!
            </li>
          </ol>
        </div>
      </div>
    </div>
  )
}
