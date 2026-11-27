import { timingSafeEqual } from 'node:crypto'
import { NextResponse } from 'next/server'
import { runReminders } from '@/lib/reminders'

function verifyBearerSecret(authHeader: string | null, expected: string): boolean {
  if (!authHeader || !expected) return false
  const expectedHeader = `Bearer ${expected}`
  const a = Buffer.from(authHeader)
  const b = Buffer.from(expectedHeader)
  if (a.length !== b.length) return false
  return timingSafeEqual(a, b)
}

export async function GET(req: Request) {
  const cronSecret = process.env.CRON_SECRET?.trim()
  if (!cronSecret) {
    return NextResponse.json(
      { error: 'Unauthorized: CRON_SECRET is not configured.' },
      { status: 401 }
    )
  }

  const authHeader = req.headers.get('authorization')
  if (!verifyBearerSecret(authHeader, cronSecret)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  try {
    const summary = await runReminders()
    return NextResponse.json({ ok: true, ...summary }, { status: 200 })
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Cron execution failed'
    console.error('Daily reminders cron error:', message)
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
