'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { logout } from '@/app/actions/auth'

interface Props {
  userEmail: string
}

const NAV_LINKS = [
  { href: '/dashboard', label: 'Overview', exact: true },
  { href: '/dashboard/invoices', label: 'Invoices', exact: false },
  { href: '/dashboard/settings', label: 'Settings', exact: false },
]

export default function DashboardNav({ userEmail }: Props) {
  const pathname = usePathname()

  return (
    <header className="bg-white/95 backdrop-blur border-b border-slate-200 sticky top-0 z-20 print:hidden">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-4">
        <div className="flex items-center gap-6">
          <Link
            href="/dashboard"
            className="flex items-center gap-2 font-semibold text-slate-900 text-base tracking-tight"
          >
            <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-indigo-600 text-white text-xs font-bold">
              P
            </span>
            <span>PayNudge</span>
          </Link>

          <nav className="flex items-center gap-1 sm:gap-2">
            {NAV_LINKS.map(link => {
              const active = link.exact
                ? pathname === link.href
                : pathname.startsWith(link.href)
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  className={`px-2.5 py-1.5 rounded-lg text-sm font-medium transition-colors ${
                    active
                      ? 'bg-slate-100 text-slate-900'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                  }`}
                >
                  {link.label}
                </Link>
              )
            })}
          </nav>
        </div>

        <div className="flex items-center gap-3 sm:gap-4 text-sm">
          <span className="text-slate-500 hidden md:block truncate max-w-[200px]">
            {userEmail}
          </span>
          <form action={logout}>
            <button
              type="submit"
              className="px-2.5 py-1.5 rounded-lg text-slate-600 hover:text-rose-600 hover:bg-rose-50 font-medium transition-colors"
            >
              Sign out
            </button>
          </form>
        </div>
      </div>
    </header>
  )
}
