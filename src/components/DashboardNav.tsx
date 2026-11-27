'use client'

import Link from 'next/link'
import { logout } from '@/app/actions/auth'

interface Props {
  userEmail: string
}

export default function DashboardNav({ userEmail }: Props) {
  return (
    <nav className="bg-white border-b border-gray-200 sticky top-0 z-10">
      <div className="max-w-5xl mx-auto px-4 h-14 flex items-center justify-between">
        <Link href="/dashboard" className="font-bold text-indigo-600 text-lg tracking-tight">
          PayNudge
        </Link>
        <div className="flex items-center gap-6 text-sm">
          <Link href="/dashboard/invoices" className="text-gray-600 hover:text-gray-900 transition-colors">
            Invoices
          </Link>
          <Link href="/dashboard/settings" className="text-gray-600 hover:text-gray-900 transition-colors">
            Settings
          </Link>
          <span className="text-gray-400 hidden sm:block">{userEmail}</span>
          <form action={logout}>
            <button
              type="submit"
              className="text-gray-500 hover:text-red-600 transition-colors"
            >
              Sign out
            </button>
          </form>
        </div>
      </div>
    </nav>
  )
}
