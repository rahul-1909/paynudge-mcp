'use client'

import { useEffect, useState } from 'react'
import QRCode from 'qrcode'

interface Props {
  upiId: string
  businessName: string
  amount: number
  currency: string
  invoiceNumber: string
}

export default function UpiQrCode({
  upiId,
  businessName,
  amount,
  currency,
  invoiceNumber,
}: Props) {
  const [dataUrl, setDataUrl] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)

  const cleanAmount = Number.isInteger(amount) ? String(amount) : amount.toFixed(2)
  const cu = (currency || 'INR').toUpperCase()
  const upiUri = `upi://pay?pa=${encodeURIComponent(upiId)}&pn=${encodeURIComponent(
    businessName
  )}&am=${encodeURIComponent(cleanAmount)}&cu=${encodeURIComponent(cu)}&tn=${encodeURIComponent(
    invoiceNumber
  )}`

  useEffect(() => {
    let active = true
    QRCode.toDataURL(upiUri, {
      width: 200,
      margin: 1,
      color: { dark: '#0f172a', light: '#ffffff' },
    })
      .then(url => {
        if (active) setDataUrl(url)
      })
      .catch(() => {
        if (active) setDataUrl(null)
      })
    return () => {
      active = false
    }
  }, [upiUri])

  async function handleCopyUpi() {
    try {
      await navigator.clipboard.writeText(upiId)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      // Ignore clipboard failure
    }
  }

  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 sm:p-5 flex flex-col sm:flex-row items-center gap-5">
      <div className="shrink-0 bg-white p-2.5 rounded-xl border border-slate-200 shadow-xs">
        {dataUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={dataUrl}
            alt={`UPI QR code for ${invoiceNumber}`}
            width={148}
            height={148}
            className="block rounded"
          />
        ) : (
          <div className="w-[148px] h-[148px] flex items-center justify-center text-xs text-slate-400">
            Generating QR…
          </div>
        )}
      </div>

      <div className="space-y-2 text-center sm:text-left">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Scan &amp; Pay via UPI
          </p>
          <p className="text-sm text-slate-700 mt-0.5">
            Works with GPay, PhonePe, Paytm, BHIM, or any UPI app.
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
          <code className="px-2.5 py-1 rounded-md bg-white border border-slate-200 text-xs font-mono text-slate-800">
            {upiId}
          </code>
          <button
            type="button"
            onClick={handleCopyUpi}
            className="print:hidden text-xs font-medium text-indigo-600 hover:text-indigo-700 px-2 py-1 rounded hover:bg-indigo-50 transition-colors"
          >
            {copied ? 'Copied!' : 'Copy UPI ID'}
          </button>
        </div>

        <div className="pt-1 print:hidden">
          <a
            href={upiUri}
            className="inline-flex items-center justify-center px-3.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium transition-colors sm:hidden"
          >
            Open UPI App
          </a>
        </div>
      </div>
    </div>
  )
}
