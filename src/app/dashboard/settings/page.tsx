import { redirect } from 'next/navigation'
import { createSupabaseServerClient } from '@/lib/supabase/server'
import { getAppUrl } from '@/lib/invoice-math'
import SettingsClient from '@/components/SettingsClient'
import type { Workspace } from '@/lib/types'

export const instant = false

export default async function SettingsPage() {
  const supabase = await createSupabaseServerClient()
  const { data: workspace } = (await supabase
    .from('workspaces')
    .select('*')
    .single()) as { data: Workspace | null }

  if (!workspace) {
    redirect('/login')
  }

  return <SettingsClient workspace={workspace} appUrl={getAppUrl()} />
}
