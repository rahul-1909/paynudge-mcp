'use server'

import { randomBytes } from 'node:crypto'
import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import { createSupabaseServerClient } from '@/lib/supabase/server'

const workspaceSettingsSchema = z.object({
  business_name: z.string().trim().min(1, 'Business name is required').max(160),
  gstin: z
    .string()
    .trim()
    .max(30)
    .optional()
    .transform(v => (v ? v.toUpperCase() : null)),
  upi_id: z
    .string()
    .trim()
    .max(120)
    .optional()
    .transform(v => v || null),
})

export interface WorkspaceActionResult {
  error?: string
  success?: string
  mcp_token?: string
}

export async function updateWorkspaceSettingsAction(
  _prevState: WorkspaceActionResult,
  formData: FormData
): Promise<WorkspaceActionResult> {
  const supabase = await createSupabaseServerClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return { error: 'Not authenticated.' }
  }

  const parsed = workspaceSettingsSchema.safeParse({
    business_name: String(formData.get('business_name') ?? ''),
    gstin: String(formData.get('gstin') ?? ''),
    upi_id: String(formData.get('upi_id') ?? ''),
  })

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? 'Invalid input.' }
  }

  const { error } = await supabase
    .from('workspaces')
    .update({
      business_name: parsed.data.business_name,
      gstin: parsed.data.gstin,
      upi_id: parsed.data.upi_id,
    })
    .eq('owner_user_id', user.id)

  if (error) {
    return { error: `Failed to save settings: ${error.message}` }
  }

  revalidatePath('/dashboard', 'layout')
  return { success: 'Workspace settings saved.' }
}

export async function regenerateMcpTokenAction(): Promise<WorkspaceActionResult> {
  const supabase = await createSupabaseServerClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return { error: 'Not authenticated.' }
  }

  const newToken = randomBytes(32).toString('hex')
  const { data, error } = await supabase
    .from('workspaces')
    .update({ mcp_token: newToken })
    .eq('owner_user_id', user.id)
    .select('mcp_token')
    .single()

  if (error || !data) {
    return { error: `Failed to regenerate token: ${error?.message ?? 'unknown error'}` }
  }

  revalidatePath('/dashboard', 'layout')
  return {
    success: 'New MCP token generated. Update your Claude connector URL.',
    mcp_token: data.mcp_token,
  }
}
