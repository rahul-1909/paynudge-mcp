import { createClient } from '@supabase/supabase-js'

/**
 * Service-role client — bypasses RLS.
 * NEVER expose this to the browser. Only import in Server Actions, Route Handlers, and Cron jobs.
 */
export function createSupabaseServiceClient() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { persistSession: false } }
  )
}
