'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { runWorkspaceRemindersAction } from '@/app/actions/invoices'
import type { RunRemindersSummary } from '@/lib/reminders'

export default function RunRemindersButton() {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()
  const [summary, setSummary] = useState<RunRemindersSummary | null>(null)
  const [error, setError] = useState<string | null>(null)

  function handleRun() {
    setError(null)
    startTransition(async () => {
      const res = await runWorkspaceRemindersAction()
      if (res.error || !res.summary) {
        setError(res.error ?? 'Failed to run reminders.')
        return
      }
      setSummary(res.summary)
      router.refresh()
    })
  }

  return (
    <div className="space-y-2">
      <button
        type="button"
        onClick={handleRun}
        disabled={isPending}
        className="inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-60 px-3.5 py-2 text-sm font-semibold text-slate-700 shadow-2xs transition-colors"
      >
        {isPending ? 'Running reminders…' : 'Run reminders now'}
      </button>

      {error && (
        <p className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">
          {error}
        </p>
      )}

      {summary && (
        <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs text-slate-700 shadow-2xs space-y-1">
          <p className="font-semibold text-slate-900">
            Reminder sweep complete ({summary.today_ist} IST)
          </p>
          <p>
            Marked overdue: <strong>{summary.marked_overdue}</strong> · Sent:{' '}
            <strong>{summary.sent}</strong> · Logged:{' '}
            <strong>{summary.logged}</strong> · Skipped (no email):{' '}
            <strong>{summary.skipped}</strong> · Cooldown (3d):{' '}
            <strong>{summary.cooldown_skipped}</strong> · Failed:{' '}
            <strong>{summary.failed}</strong>
          </p>
        </div>
      )}
    </div>
  )
}
