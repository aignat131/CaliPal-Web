import { NextRequest, NextResponse } from 'next/server'
import { FieldValue, type Timestamp } from 'firebase-admin/firestore'
import { adminDb } from '@/lib/firebase/admin'
import { parseBody } from '@/lib/api/parseBody'
import { getCommunityCaller } from '@/lib/server/communityAuth'
import { notifyUser } from '@/lib/server/notify'
import { can } from '@/lib/schedule/permissions'
import { isDateKey, weekRangeLabel, weekStartOf } from '@/lib/schedule/week'
import { normalizeDays } from '@/lib/schedule/workoutPlan'

export const dynamic = 'force-dynamic'

const UID_RE = /^[A-Za-z0-9_-]{1,128}$/
/** One notification per member+week at most this often, however many times the coach presses. */
const COOLDOWN_MS = 10 * 60 * 1000

/**
 * POST /api/community/{id}/members/{uid}/workout-plan  { weekKey }
 * A Fondator/Antrenor tells the member their plan for that week is ready.
 * The coach presses it on purpose (saving the plan does not notify), so a
 * series of small edits doesn't spam the member.
 */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string; uid: string }> }) {
  try {
    const { id: communityId, uid } = await params
    const [caller, err] = await getCommunityCaller(req, communityId)
    if (err) return err
    if (!UID_RE.test(uid)) return NextResponse.json({ ok: false, reason: 'bad-uid' }, { status: 400 })
    if (!can(caller.role, 'assignExercises', caller.isSuperAdmin)) {
      return NextResponse.json({ ok: false, reason: 'forbidden' }, { status: 403 })
    }
    const [body, bodyErr] = await parseBody<{ weekKey?: unknown }>(req, 1_000)
    if (bodyErr) return bodyErr
    const weekKey = body.weekKey
    if (!isDateKey(weekKey) || weekStartOf(weekKey) !== weekKey) {
      return NextResponse.json({ ok: false, reason: 'bad-week' }, { status: 400 })
    }
    if (uid === caller.uid) return NextResponse.json({ ok: false, reason: 'self' }, { status: 400 })

    const db = adminDb()
    const base = db.collection('communities').doc(communityId)
    const planRoot = base.collection('memberPlans').doc(uid)
    const [memberSnap, communitySnap, planSnap, rootSnap] = await Promise.all([
      base.collection('members').doc(uid).get(),
      base.get(),
      planRoot.collection('workoutWeeks').doc(weekKey).get(),
      planRoot.get(),
    ])
    if (!memberSnap.exists) return NextResponse.json({ ok: false, reason: 'not-member' }, { status: 404 })
    const days = normalizeDays(planSnap.data()?.days)
    if (!planSnap.exists || days.length === 0) {
      return NextResponse.json({ ok: false, reason: 'no-plan' }, { status: 404 })
    }

    const last = (rootSnap.data()?.planNotifiedAt?.[weekKey] as Timestamp | undefined)?.toMillis?.() ?? 0
    if (Date.now() - last < COOLDOWN_MS) {
      return NextResponse.json({ ok: false, reason: 'cooldown' }, { status: 429 })
    }
    await planRoot.set({ planNotifiedAt: { [weekKey]: FieldValue.serverTimestamp() } }, { merge: true })

    const focuses = days.map(d => d.focus).filter(Boolean)
    const summary = focuses.length ? `: ${focuses.slice(0, 4).join(', ')}${focuses.length > 4 ? '…' : ''}` : ''
    await notifyUser({
      toUid: uid,
      fromUid: caller.uid,
      type: 'COACH_PLAN',
      title: `📋 Plan de antrenament · ${(communitySnap.data()?.name as string) || 'Comunitate'}`,
      body: `${caller.displayName || 'Antrenorul'} ți-a pregătit ${days.length} ${days.length === 1 ? 'antrenament' : 'antrenamente'} pentru ${weekRangeLabel(weekKey)}${summary}`,
      relatedId: communityId,
      url: `/community/${communityId}/member/${uid}`,
    })
    return NextResponse.json({ ok: true })
  } catch (e) {
    console.error('[workout-plan notify]', e)
    return NextResponse.json({ ok: false, reason: 'server-error' }, { status: 500 })
  }
}
