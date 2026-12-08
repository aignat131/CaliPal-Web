import { NextRequest, NextResponse } from 'next/server'
import { FieldValue } from 'firebase-admin/firestore'
import { adminAuth, adminDb } from '@/lib/firebase/admin'
import { parseBody } from '@/lib/api/parseBody'
import { notifyUser } from '@/lib/server/notify'

export const dynamic = 'force-dynamic'

const ID_RE = /^[A-Za-z0-9_-]{1,128}$/

/**
 * POST /api/admin/delete-community  { communityId, reason?: 'deleted' | 'rejected' }
 * Superadmin only. Runs on the server because every member's own `users/{uid}`
 * doc has to lose the community (joinedCommunityIds / favoriteCommunityId),
 * which the rules only let the owner write. From the client the stale ids stayed
 * behind and kept counting toward the 10-community limit.
 *
 * Also unlinks parks and drops pending park requests for it. Trainings and the
 * members subcollection are left in place: training history is never deleted
 * (see training_backups).
 */
export async function POST(req: NextRequest) {
  try {
    const authHeader = req.headers.get('authorization') ?? ''
    const idToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : ''
    if (!idToken) return NextResponse.json({ ok: false, reason: 'no-token' }, { status: 401 })

    let callerUid: string
    try {
      const decoded = await adminAuth().verifyIdToken(idToken)
      if (decoded.superAdmin !== true) {
        return NextResponse.json({ ok: false, reason: 'not-superadmin' }, { status: 403 })
      }
      callerUid = decoded.uid
    } catch {
      return NextResponse.json({ ok: false, reason: 'invalid-token' }, { status: 401 })
    }

    const [parsed, bodyErr] = await parseBody(req)
    if (bodyErr) return bodyErr
    const { communityId, reason } = parsed as { communityId?: string; reason?: string }
    if (!communityId || !ID_RE.test(communityId)) {
      return NextResponse.json({ ok: false, reason: 'bad-community' }, { status: 400 })
    }

    const db = adminDb()
    const communityRef = db.collection('communities').doc(communityId)
    const communitySnap = await communityRef.get()
    if (!communitySnap.exists) {
      return NextResponse.json({ ok: false, reason: 'not-found' }, { status: 404 })
    }
    const community = communitySnap.data() ?? {}
    const name = (community.name as string) || 'comunitate'
    const creatorId = (community.creatorId as string) || ''

    // Everyone who has it in their profile: current members plus anyone whose
    // users doc still lists it (e.g. a member doc that went missing)
    const [membersSnap, usersSnap, parksSnap, requestsSnap] = await Promise.all([
      communityRef.collection('members').get(),
      db.collection('users').where('joinedCommunityIds', 'array-contains', communityId).get(),
      db.collection('parks').where('communityId', '==', communityId).get(),
      db.collection('park_community_requests').where('communityId', '==', communityId).get(),
    ])
    const uids = new Set<string>([
      ...membersSnap.docs.map(d => d.id),
      ...usersSnap.docs.map(d => d.id),
    ])

    const userRefs = [...uids].map(uid => db.collection('users').doc(uid))
    const userDocs = userRefs.length ? await db.getAll(...userRefs) : []

    let batch = db.batch()
    let ops = 0
    const commits: Promise<unknown>[] = []
    const queue = (fn: (b: FirebaseFirestore.WriteBatch) => void) => {
      fn(batch)
      if (++ops >= 450) { commits.push(batch.commit()); batch = db.batch(); ops = 0 }
    }

    for (const u of userDocs) {
      if (!u.exists) continue
      const updates: Record<string, unknown> = { joinedCommunityIds: FieldValue.arrayRemove(communityId) }
      if (u.data()?.favoriteCommunityId === communityId) updates.favoriteCommunityId = ''
      queue(b => b.update(u.ref, updates))
    }
    for (const p of parksSnap.docs) queue(b => b.update(p.ref, { communityId: null }))
    for (const r of requestsSnap.docs) queue(b => b.delete(r.ref))
    queue(b => b.delete(communityRef))
    if (ops > 0) commits.push(batch.commit())
    await Promise.all(commits)

    if (creatorId) {
      const rejected = reason === 'rejected'
      await notifyUser({
        toUid: creatorId,
        fromUid: callerUid,
        type: rejected ? 'COMMUNITY_REQUEST_REJECTED' : 'COMMUNITY_DELETED',
        title: rejected ? 'Cerere respinsă' : 'Comunitate ștearsă',
        body: rejected
          ? `Cererea pentru comunitatea "${name}" a fost respinsă de administrator.`
          : `Ne pare rău, comunitatea "${name}" a fost ștearsă de administrator.`,
        url: '/map',
      }).catch(e => console.error('[delete-community notify]', e))
    }

    return NextResponse.json({ ok: true, membersCleaned: userDocs.filter(u => u.exists).length })
  } catch (err) {
    console.error('[delete-community]', err)
    return NextResponse.json({ ok: false, reason: 'server-error' }, { status: 500 })
  }
}
