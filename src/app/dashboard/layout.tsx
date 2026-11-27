import type { Metadata } from 'next'
import { redirect } from 'next/navigation'

export const instant = false
import { createSupabaseServerClient } from '@/lib/supabase/server'
import DashboardNav from '@/components/DashboardNav'

export const metadata: Metadata = {
  title: 'Dashboard — PayNudge',
}

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const supabase = await createSupabaseServerClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    redirect('/login')
  }

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col">
      <DashboardNav userEmail={user.email ?? ''} />
      <main className="flex-1 max-w-5xl w-full mx-auto px-4 py-8">
        {children}
      </main>
    </div>
  )
}
