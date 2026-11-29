import type { User } from 'firebase/auth'
import { doc, getDoc, writeBatch, serverTimestamp, increment, arrayUnion } from 'firebase/firestore'
import { db } from '@/lib/firebase/firestore'

/** Join a community as a regular MEMBER (same writes as the community page's Join button). */
export async function joinCommunityAsMember(user: User, communityId: string) {
  const userSnap = await getDoc(doc(db, 'users', user.uid))
  const userData = userSnap.data()
  const batch = writeBatch(db)
  batch.set(doc(db, 'communities', communityId, 'members', user.uid), {
    userId: user.uid,
    displayName: userData?.displayName || user.displayName || '',
    role: 'MEMBER',
    level: 1,
    points: 0,
    photoUrl: userData?.photoUrl || user.photoURL || null,
    joinedAt: serverTimestamp(),
  })
  batch.update(doc(db, 'communities', communityId), { memberCount: increment(1) })
  batch.update(doc(db, 'users', user.uid), { joinedCommunityIds: arrayUnion(communityId) })
  await batch.commit()
}

/** Great-circle distance in km */
export function distanceKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371
  const toRad = (d: number) => (d * Math.PI) / 180
  const dLat = toRad(lat2 - lat1)
  const dLon = toRad(lon2 - lon1)
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(a))
}
