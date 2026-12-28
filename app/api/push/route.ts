import { NextRequest, NextResponse } from 'next/server'
import { adminDb, adminAuth } from '@/lib/firebase/admin'
import { FieldValue } from 'firebase-admin/firestore'
import { parseBody } from '@/lib/api/parseBody'
import { isPushCategory, sendPushToUser } from '@/lib/server/push'

export const dynamic = 'force-dynamic'

const PUSH_LIMIT = 20 // max pushes per sender per hour

export async function POST(req: NextRequest) {
  try {
  // ── Auth — any signed-in user ─────────────────────────────────────────────
  const authHeader = req.headers.get('authorization') ?? ''
  const idToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : ''
  if (!idToken) return NextResponse.json({ ok: false }, { status: 401 })

  let callerUid: string
  try {
    const decoded = await adminAuth().verifyIdToken(idToken)
    callerUid = decoded.uid
  } catch {
    return NextResponse.json({ ok: false }, { status: 401 })
  }

  // ── Rate limit: 20 pushes / hour per sender ───────────────────────────────
  const now = Date.now()
  const windowStart = now - 60 * 60 * 1000
  const rateRef = adminDb().collection('push_rate').doc(callerUid)
  const rateSnap = await rateRef.get()
  const rateData = rateSnap.data() ?? {}
  const windowTs: number = rateData.windowStart ?? 0
  const count: number = windowTs > windowStart ? (rateData.count ?? 0) : 0

  if (count >= PUSH_LIMIT) {
    return NextResponse.json({ ok: false, reason: 'rate-limited' }, { status: 429 })
  }

  await rateRef.set({
    windowStart: windowTs > windowStart ? windowTs : now,
    count: FieldValue.increment(1),
  }, { merge: true })

  // ── Parse & validate ──────────────────────────────────────────────────────
  const [parsed, err] = await parseBody(req)
  if (err) return err
  const { toUid, title, body, url, notifType } = parsed as Record<string, string>
  if (typeof toUid !== 'string' || !toUid || typeof title !== 'string' || !title) {
    return NextResponse.json({ ok: false }, { status: 400 })
  }
  if (title.length > 100 || (body != null && (typeof body !== 'string' || body.length > 300))) {
    return NextResponse.json({ ok: false, reason: 'too-long' }, { status: 400 })
  }
  // Links stay inside CaliPal: a relative path only (no "//evil.com", no "https://…")
  const safeUrl = typeof url === 'string' && /^\/(?![/\\])\S*$/.test(url) && url.length <= 300 ? url : '/home'

  try {
    const category = isPushCategory(notifType) ? notifType : undefined
    const result = await sendPushToUser(toUid, { title, body, url: safeUrl, category })
    return NextResponse.json(result === 'sent' ? { ok: true } : { ok: false, reason: result })
  } catch {
    return NextResponse.json({ ok: false }, { status: 500 })
  }
  } catch {
    return NextResponse.json({ ok: false, reason: 'server-error' }, { status: 500 })
  }
}
