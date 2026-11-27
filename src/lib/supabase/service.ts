import { createClient } from '@supabase/supabase-js'

/**
 * Service-role client — bypasses RLS.
 * NEVER expose this to the browser. Only import in Server Actions, Route Handlers, and Cron jobs.
 */
export function createSupabaseServiceClient() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!.trim().replace(/\/+$/, '')
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY!.trim()

  return createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false },
  })
}
