import { NextRequest, NextResponse } from 'next/server'
import { FieldValue } from 'firebase-admin/firestore'
import { adminDb } from '@/lib/firebase/admin'
import { getCommunityCaller } from '@/lib/server/communityAuth'
import { notifyUser } from '@/lib/server/notify'

export const dynamic = 'force-dynamic'

const UID_RE = /^[A-Za-z0-9_-]{1,128}$/

/**
 * DELETE /api/community/{id}/members/{uid}
 * The Fondator (or a superadmin) removes a member. Runs on the server because
 * it also has to clean the removed user's own `users/{uid}` doc
 * (joinedCommunityIds / favoriteCommunityId), which the rules only let the
 * owner write — from the client the whole batch was rejected.
 */
export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string; uid: string }> }) {
  try {
    const { id: communityId, uid } = await params
    const [caller, err] = await getCommunityCaller(req, communityId)
    if (err) return err
    if (!UID_RE.test(uid)) return NextResponse.json({ ok: false, reason: 'bad-uid' }, { status: 400 })
    if (caller.role !== 'ADMIN' && !caller.isSuperAdmin) {
      return NextResponse.json({ ok: false, reason: 'forbidden' }, { status: 403 })
    }
    if (uid === caller.uid) return NextResponse.json({ ok: false, reason: 'self' }, { status: 400 })

    const db = adminDb()
    const communityRef = db.collection('communities').doc(communityId)
    const memberRef = communityRef.collection('members').doc(uid)
    const userRef = db.collection('users').doc(uid)

    const result = await db.runTransaction(async tx => {
      const [memberSnap, userSnap] = await Promise.all([tx.get(memberRef), tx.get(userRef)])
      if (!memberSnap.exists) return { code: 404, reason: 'not-member' } as const
      if (memberSnap.data()?.role === 'ADMIN') return { code: 403, reason: 'forbidden' } as const
      tx.delete(memberRef)
      tx.update(communityRef, { memberCount: FieldValue.increment(-1) })
      if (userSnap.exists) {
        const updates: Record<string, unknown> = { joinedCommunityIds: FieldValue.arrayRemove(communityId) }
        if (userSnap.data()?.favoriteCommunityId === communityId) updates.favoriteCommunityId = ''
        tx.update(userRef, updates)
      }
      return { code: 200, name: (memberSnap.data()?.displayName as string) ?? '' } as const
    })
    if (result.code !== 200) {
      return NextResponse.json({ ok: false, reason: result.reason }, { status: result.code })
    }

    const communityName = ((await communityRef.get()).data()?.name as string) || 'comunitate'
    await notifyUser({
      toUid: uid,
      fromUid: caller.uid,
      type: 'COMMUNITY_REMOVED',
      title: 'Ai fost eliminat din comunitate',
      body: `Ne pare rău, dar ai fost eliminat din "${communityName}". Poți explora alte comunități.`,
      relatedId: communityId,
      url: '/community?browse',
    }).catch(e => console.error('[kick notify]', e))

    return NextResponse.json({ ok: true })
  } catch (e) {
    console.error('[member DELETE]', e)
    return NextResponse.json({ ok: false, reason: 'server-error' }, { status: 500 })
  }
}
