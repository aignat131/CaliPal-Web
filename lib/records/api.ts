import {
  arrayRemove, arrayUnion, collection, deleteDoc, doc, getCountFromServer, getDoc, getDocs,
  limit, orderBy, query, runTransaction, serverTimestamp, updateDoc, where,
} from 'firebase/firestore'
import type { User } from 'firebase/auth'
import { db } from '@/lib/firebase/firestore'
import { type PRRecord, PR_EXERCISE_BY_ID, cleanFavorites, compareRank, recordId } from './exercises'

const col = () => collection(db, 'records')
const toRecord = (d: { id: string; data: () => Record<string, unknown> }) =>
  ({ id: d.id, reactedBy: [], history: [], ...d.data() }) as unknown as PRRecord

export type SaveResult =
  | { ok: true; improvedFrom: number | null }
  | { ok: false; reason: 'not-better'; current: number }

/**
 * Save a PR. One document per user+exercise (deterministic id), written in a
 * transaction so double taps / two tabs can't create duplicates or lose a best.
 * A lower score is rejected unless `correction` is set (fixing a typo).
 */
export async function savePR(
  user: User,
  exerciseId: string,
  score: number,
  videoUrl: string | null,
  correction = false,
): Promise<SaveResult> {
  const exercise = PR_EXERCISE_BY_ID.get(exerciseId)
  if (!exercise) throw new Error('unknown-exercise')
  const ref = doc(db, 'records', recordId(user.uid, exerciseId))
  // Fresh name/photo/gender from the profile (Auth's copy can be stale)
  const profile = (await getDoc(doc(db, 'users', user.uid))).data() ?? {}
  const displayName = (profile.displayName as string) || user.displayName || 'Utilizator'
  const photoUrl = (profile.photoUrl as string) || user.photoURL || null
  const gender = profile.gender === 'Feminin' ? 'F' : profile.gender === 'Masculin' ? 'M' : null

  return runTransaction(db, async tx => {
    const snap = await tx.get(ref)
    if (!snap.exists()) {
      tx.set(ref, {
        userId: user.uid, displayName, photoUrl, gender,
        exerciseId, category: exercise.category, score, videoUrl,
        reactedBy: [], history: [],
        createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
      })
      return { ok: true, improvedFrom: null } as const
    }
    const cur = snap.data() as PRRecord
    if (score === cur.score && !correction) {
      // Same score: just update the proof link, keep date and reactions
      tx.update(ref, { videoUrl, displayName, photoUrl, gender })
      return { ok: true, improvedFrom: null } as const
    }
    if (score < cur.score && !correction) return { ok: false, reason: 'not-better', current: cur.score } as const
    if (correction) {
      // Fixing a mistake: replace the value, no new history entry
      tx.update(ref, { score, videoUrl, displayName, photoUrl, gender })
      return { ok: true, improvedFrom: null } as const
    }
    const history = [...(cur.history ?? []), { score: cur.score, at: cur.updatedAt?.toMillis() ?? Date.now() }].slice(-30)
    tx.update(ref, {
      score, videoUrl, displayName, photoUrl, gender, history,
      reactedBy: [], // a new PR collects its own 🔥
      updatedAt: serverTimestamp(),
    })
    return { ok: true, improvedFrom: cur.score } as const
  })
}

export async function deletePR(uid: string, exerciseId: string) {
  await deleteDoc(doc(db, 'records', recordId(uid, exerciseId)))
}

export async function toggleFire(record: PRRecord, uid: string, on: boolean) {
  await updateDoc(doc(db, 'records', record.id), { reactedBy: on ? arrayUnion(uid) : arrayRemove(uid) })
}

export async function getMyPRs(uid: string): Promise<PRRecord[]> {
  const snap = await getDocs(query(col(), where('userId', '==', uid)))
  return snap.docs.map(toRecord)
}

export async function getLeaderboard(exerciseId: string, womenOnly: boolean): Promise<PRRecord[]> {
  const snap = await getDocs(query(col(),
    where('exerciseId', '==', exerciseId),
    ...(womenOnly ? [where('gender', '==', 'F')] : []),
    orderBy('score', 'desc'),
    limit(50),
  ))
  return snap.docs.map(toRecord).sort(compareRank)
}

/** Your place when you're outside the top 50 (people with a strictly better score + 1) */
export async function getMyRank(exerciseId: string, score: number, womenOnly: boolean): Promise<number> {
  const snap = await getCountFromServer(query(col(),
    where('exerciseId', '==', exerciseId),
    ...(womenOnly ? [where('gender', '==', 'F')] : []),
    where('score', '>', score),
  ))
  return snap.data().count + 1
}

export async function getRecentPRs(): Promise<PRRecord[]> {
  const snap = await getDocs(query(col(), orderBy('updatedAt', 'desc'), limit(40)))
  return snap.docs.map(toRecord)
}

/** The user's pinned PR exercises (shown first in the exercise chips). */
export async function getFavoriteExercises(uid: string): Promise<string[]> {
  const snap = await getDoc(doc(db, 'users', uid))
  return cleanFavorites(snap.data()?.favoritePRExercises)
}

export async function saveFavoriteExercises(uid: string, ids: string[]): Promise<void> {
  await updateDoc(doc(db, 'users', uid), { favoritePRExercises: cleanFavorites(ids) })
}
