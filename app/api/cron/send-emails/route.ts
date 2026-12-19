import { NextRequest, NextResponse } from 'next/server'
import { drainOutbox } from '@/src/server/email/outbox'

// ---------------------------------------------------------------------------
// GET /api/cron/send-emails
// Retry path for the EmailOutbox table. New mail is already sent right after
// the request that queued it; call this from a host cron to retry failures.
// Auth: `x-cron-secret` header, `Authorization: Bearer <CRON_SECRET>` (what
// Vercel cron sends), or ?secret= (kept for compatibility).
// ---------------------------------------------------------------------------

export async function GET(req: NextRequest): Promise<NextResponse> {
  const bearer = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '')
  const secret = req.headers.get('x-cron-secret') ?? bearer ?? req.nextUrl.searchParams.get('secret')

  if (!process.env.CRON_SECRET || secret !== process.env.CRON_SECRET) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  try {
    const result = await drainOutbox()
    return NextResponse.json({ success: true, ...result })
  } catch (error) {
    console.error('[CRON send-emails]', error)
    return NextResponse.json({ success: false }, { status: 500 })
  }
}
