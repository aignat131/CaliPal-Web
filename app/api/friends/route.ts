import { NextRequest, NextResponse } from 'next/server'
import { FieldValue } from 'firebase-admin/firestore'
import { adminAuth, adminDb } from '@/lib/firebase/admin'
import { parseBody } from '@/lib/api/parseBody'
import { notifyUser } from '@/lib/server/notify'

export const dynamic = 'force-dynamic'

// A friendship is written on both sides, and the rules (rightly) don't let one
// user write in another's list — so accepting and removing happen here.

const friendRef = (uid: string, friendUid: string) =>
  adminDb().doc(`users/${uid}/friends/${friendUid}`)
const requestRef = (fromUid: string, toUid: string) =>
  adminDb().doc(`friend_requests/${fromUid}_${toUid}`)

function friendEntry(uid: string, user: Record<string, unknown> | undefined) {
  return {
    friendUid: uid,
    friendName: (user?.displayName as string | undefined) ?? '',
    friendPhotoUrl: (user?.photoUrl as string | undefined) ?? '',
    since: FieldValue.serverTimestamp(),
  }
}

/** Recount instead of ±1, so counters that were already wrong get fixed too */
async function refreshCounts(...uids: string[]) {
  await Promise.all(uids.map(async uid => {
    const count = await adminDb().collection(`users/${uid}/friends`).count().get()
    await adminDb().doc(`users/${uid}`).update({ friendCount: count.data().count }).catch(() => {})
  }))
}

async function accept(me: string, other: string) {
  const db = adminDb()
  const result = await db.runTransaction(async tx => {
    const [req, mine, theirs, meDoc, otherDoc] = await tx.getAll(
      requestRef(other, me), friendRef(me, other), friendRef(other, me),
      db.doc(`users/${me}`), db.doc(`users/${other}`),
    )
    // Only a request the other person sent to me, and that I haven't answered
    if (!req.exists || req.data()?.fromUid !== other || req.data()?.toUid !== me || req.data()?.status !== 'PENDING') {
      return mine.exists && theirs.exists ? 'already' as const : null
    }
    if (!otherDoc.exists) return null
    if (!mine.exists) tx.set(mine.ref, friendEntry(other, otherDoc.data()))
    if (!theirs.exists) tx.set(theirs.ref, friendEntry(me, meDoc.data()))
    tx.update(req.ref, { status: 'ACCEPTED' })
    return {
      myName: (meDoc.data()?.displayName as string | undefined) ?? '',
      en: otherDoc.data()?.language === 'EN',
    }
  })
  if (!result) return NextResponse.json({ ok: false, reason: 'no-request' }, { status: 409 })
  if (result === 'already') return NextResponse.json({ ok: true })

  await refreshCounts(me, other)
  const name = result.myName || (result.en ? 'Someone' : 'Cineva')
  await notifyUser({
    toUid: other,
    fromUid: me,
    type: 'FRIEND_REQUEST_ACCEPTED',
    title: result.en ? 'Request accepted! 🎉' : 'Cerere acceptată! 🎉',
    body: result.en ? `${name} accepted your friend request.` : `${name} ți-a acceptat cererea de prietenie.`,
    relatedId: me,
    url: `/profile/${me}`,
    category: 'friends',
  }).catch(() => {})
  return NextResponse.json({ ok: true })
}

async function remove(me: string, other: string) {
  const batch = adminDb().batch()
  batch.delete(friendRef(me, other))
  batch.delete(friendRef(other, me))
  // Old requests too: they'd otherwise count as consent in `repair`
  batch.delete(requestRef(me, other))
  batch.delete(requestRef(other, me))
  await batch.commit()
  await refreshCounts(me, other)
  return NextResponse.json({ ok: true })
}

/**
 * Complete friendships that older versions saved on one side only.
 * Both people must have agreed: the request can only be written by its sender,
 * and an entry in the recipient's own list only by the recipient.
 */
async function repair(me: string) {
  const db = adminDb()
  const [sent, received] = await Promise.all([
    db.collection('friend_requests').where('fromUid', '==', me).where('status', '==', 'ACCEPTED').limit(300).get(),
    db.collection('friend_requests').where('toUid', '==', me).where('status', '==', 'ACCEPTED').limit(300).get(),
  ])
  const fixed = new Set<string>()
  for (const req of [...sent.docs, ...received.docs]) {
    const { fromUid, toUid } = req.data() as { fromUid: string; toUid: string }
    if (req.id !== `${fromUid}_${toUid}`) continue
    const done = await db.runTransaction(async tx => {
      const [recipientSide, senderSide, recipient] = await tx.getAll(
        friendRef(toUid, fromUid), friendRef(fromUid, toUid), db.doc(`users/${toUid}`),
      )
      if (!recipientSide.exists || senderSide.exists || !recipient.exists) return false
      tx.set(senderSide.ref, friendEntry(toUid, recipient.data()))
      return true
    })
    if (done) fixed.add(fromUid === me ? toUid : fromUid)
  }
  await refreshCounts(me, ...fixed)
  return NextResponse.json({ ok: true, fixed: fixed.size })
}

export async function POST(req: NextRequest) {
  const header = req.headers.get('authorization') ?? ''
  const token = header.startsWith('Bearer ') ? header.slice(7) : ''
  if (!token) return NextResponse.json({ ok: false, reason: 'no-token' }, { status: 401 })
  let me: string
  try {
    me = (await adminAuth().verifyIdToken(token)).uid
  } catch {
    return NextResponse.json({ ok: false, reason: 'invalid-token' }, { status: 401 })
  }

  const [body, err] = await parseBody(req, 2_000)
  if (err) return err
  const { action, uid } = (body ?? {}) as { action?: unknown; uid?: unknown }

  try {
    if (action === 'repair') return await repair(me)
    if (typeof uid !== 'string' || !/^[A-Za-z0-9_-]{1,128}$/.test(uid) || uid === me) {
      return NextResponse.json({ ok: false, reason: 'bad-user' }, { status: 400 })
    }
    if (action === 'accept') return await accept(me, uid)
    if (action === 'remove') return await remove(me, uid)
    return NextResponse.json({ ok: false, reason: 'bad-action' }, { status: 400 })
  } catch (e) {
    console.error('[friends]', action, e)
    return NextResponse.json({ ok: false, reason: 'server-error' }, { status: 500 })
  }
}
