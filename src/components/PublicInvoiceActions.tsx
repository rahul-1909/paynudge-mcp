'use client'

import { useState, useTransition } from 'react'
import { claimInvoicePaymentAction } from '@/app/actions/public-invoice'
import type { InvoiceStatus } from '@/lib/types'

interface Props {
  publicSlug: string
  status: InvoiceStatus
}

export default function PublicInvoiceActions({ publicSlug, status }: Props) {
  const [currentStatus, setCurrentStatus] = useState<InvoiceStatus>(status)
  const [error, setError] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()

  const canClaimPayment =
    currentStatus === 'sent' ||
    currentStatus === 'viewed' ||
    currentStatus === 'overdue'

  function handleClaim() {
    setError(null)
    startTransition(async () => {
      const res = await claimInvoicePaymentAction(publicSlug)
      if (res.error) {
        setError(res.error)
        return
      }
      setCurrentStatus('payment_claimed')
    })
  }

  return (
    <div className="print:hidden space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          {canClaimPayment && (
            <button
              type="button"
              onClick={handleClaim}
              disabled={isPending}
              className="inline-flex items-center justify-center px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white text-sm font-semibold shadow-xs transition-colors"
            >
              {isPending ? 'Recording…' : "I've paid"}
            </button>
          )}

          {currentStatus === 'payment_claimed' && (
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-violet-50 text-violet-700 border border-violet-200 text-sm font-medium">
              Payment reported — awaiting sender confirmation
            </span>
          )}

          {currentStatus === 'paid' && (
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 text-sm font-medium">
              Paid in full
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex items-center justify-center px-3.5 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-sm font-medium shadow-2xs transition-colors"
        >
          Print / Save PDF
        </button>
      </div>

      {error && (
        <p className="text-xs text-rose-600 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">
          {error}
        </p>
      )}
    </div>
  )
}
