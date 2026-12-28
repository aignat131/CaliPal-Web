'use client'

import {
  collection, deleteField, doc, increment, runTransaction, serverTimestamp, Timestamp, updateDoc,
} from 'firebase/firestore'
import { db } from '@/lib/firebase/firestore'
import { uploadWorkoutPhoto } from '@/lib/firebase/storage'
import { afterWorkoutSaved } from '@/lib/gamification/afterWorkout'
import type { ProgramEnrollment, WorkoutDoc } from '@/types'
import { deletePhoto, getPhoto, putPhoto } from './photoStore'
import { programDayProgress, streakAfter } from './saveRules'

// Finished workouts are written on the phone first and sent from here, so weak
// or missing signal in the park never loses one. Sending is repeatable: the
// document id is chosen up front and everything goes in a single transaction.

const KEY = 'calipal_workout_outbox'
const CHANGED = 'calipal-outbox-changed'

export interface OutboxEntry {
  id: string
  uid: string
  /** When "Save" was pressed (ms) */
  savedAt: number
  /** Local day it counts for in the streak, yyyy-MM-dd */
  day: string
  /** Set when logged for a past day (ms) */
  backdatedAt: number | null
  data: Pick<WorkoutDoc, 'exercises' | 'circuits' | 'programRef' | 'durationSeconds' | 'totalReps' | 'note'>
  hasPhoto: boolean
  /** The workout is on the server; only the photo is still waiting */
  docSaved?: boolean
}

// ── Storage ─────────────────────────────────────────────────────────────────

/** Used only when localStorage refuses the write (full or blocked) */
let memoryOnly: OutboxEntry[] | null = null
let version = 0

function read(): OutboxEntry[] {
  if (memoryOnly) return memoryOnly
  try {
    const list = JSON.parse(localStorage.getItem(KEY) ?? '[]')
    return Array.isArray(list) ? list : []
  } catch { return [] }
}

function write(list: OutboxEntry[]) {
  try {
    if (list.length > 0) localStorage.setItem(KEY, JSON.stringify(list))
    else localStorage.removeItem(KEY)
    memoryOnly = null
  } catch { memoryOnly = list }
  changed()
}

function changed() {
  version++
  window.dispatchEvent(new Event(CHANGED))
}

const patch = (id: string, p: Partial<OutboxEntry>) => write(read().map(e => (e.id === id ? { ...e, ...p } : e)))
const drop = (id: string) => write(read().filter(e => e.id !== id))

export function subscribeOutbox(cb: () => void): () => void {
  const onStorage = (e: StorageEvent) => { if (e.key === KEY) { version++; cb() } }
  window.addEventListener(CHANGED, cb)
  window.addEventListener('storage', onStorage)
  return () => { window.removeEventListener(CHANGED, cb); window.removeEventListener('storage', onStorage) }
}

/** Changes whenever the outbox does (for useSyncExternalStore) */
export const outboxVersion = () => version

export const outboxFor = (uid: string) => read().filter(e => e.uid === uid)

export const isSendingOutbox = () => sending

export async function addToOutbox(
  entry: Omit<OutboxEntry, 'id' | 'hasPhoto' | 'docSaved'>,
  photo: File | null,
): Promise<string> {
  const id = doc(collection(db, 'users', entry.uid, 'workouts')).id
  // Workout first: it must be safe even if storing the photo is slow or fails
  write([...read(), { ...entry, id, hasPhoto: !!photo }])
  if (photo) await putPhoto(id, photo)
  return id
}

export async function removeFromOutbox(id: string): Promise<void> {
  drop(id)
  await deletePhoto(id)
}

// ── Sending ─────────────────────────────────────────────────────────────────

let sending = false

class Unavailable extends Error { constructor(readonly code: string) { super(code) } }
const within = <T,>(ms: number, p: Promise<T>) =>
  Promise.race([p, new Promise<never>((_, reject) => setTimeout(() => reject(new Unavailable('timeout')), ms))])

async function sendWorkout(e: OutboxEntry): Promise<void> {
  const userRef = doc(db, 'users', e.uid)
  const workoutRef = doc(userRef, 'workouts', e.id)
  const program = e.data.programRef
  const enrollmentRef = program ? doc(userRef, 'program_enrollments', program.programId) : null

  await runTransaction(db, async tx => {
    const [workoutSnap, userSnap, enrollmentSnap] = await Promise.all([
      tx.get(workoutRef), tx.get(userRef), enrollmentRef ? tx.get(enrollmentRef) : null,
    ])
    if (workoutSnap.exists()) return // an earlier attempt got through

    // Sent right away → server clock; sent later → the moment it was saved
    const justNow = Math.abs(Date.now() - e.savedAt) < 60_000
    tx.set(workoutRef, {
      ...e.data,
      userId: e.uid,
      ...(e.backdatedAt !== null && { backdated: true }),
      createdAt: e.backdatedAt !== null ? Timestamp.fromMillis(e.backdatedAt)
        : justNow ? serverTimestamp() : Timestamp.fromMillis(e.savedAt),
    })

    const userUpdate: Record<string, unknown> = {
      totalWorkouts: increment(1),
      // Workouts logged for a past day never touch the streak
      ...(e.backdatedAt === null && streakAfter(userSnap.data(), e.day)),
    }

    if (program && enrollmentRef && enrollmentSnap?.exists()) {
      const p = programDayProgress(enrollmentSnap.data() as ProgramEnrollment, program.week, program.day)
      tx.update(enrollmentRef, {
        [`dayProgress.w${program.week}_d${program.day}`]: { completedAt: new Date(e.savedAt).toISOString(), workoutId: e.id },
        completedDays: p.completedDays,
        ...(p.finished
          ? { status: 'completed', completedAt: serverTimestamp() }
          : { currentWeek: p.currentWeek, currentDay: p.currentDay }),
      })
      if (p.finished && enrollmentSnap.data().status !== 'completed') {
        userUpdate.completedPrograms = increment(1)
        userUpdate.activeProgramId = deleteField()
      }
    }
    if (userSnap.exists()) tx.update(userRef, userUpdate)
  })
}

async function sendPhoto(e: OutboxEntry): Promise<void> {
  const photo = await getPhoto(e.id).catch(() => { throw new Unavailable('photo-store') })
  if (!photo) return
  const url = await uploadWorkoutPhoto(e.uid, e.savedAt, photo as File)
  await updateDoc(doc(db, 'users', e.uid, 'workouts', e.id), { photoUrl: url })
}

/** Errors that trying again can't fix: unsupported image, no permission, workout deleted meanwhile */
function photoIsHopeless(err: unknown): boolean {
  const code = (err as { code?: unknown } | null)?.code
  return typeof code !== 'string' || ['storage/unauthorized', 'permission-denied', 'not-found'].includes(code)
}

/** Send everything waiting for `uid`. Safe to call at any time; never throws. */
export async function sendOutbox(uid: string): Promise<{ late: number; photosFailed: number }> {
  const report = { late: 0, photosFailed: 0 }
  if (sending || !navigator.onLine || outboxFor(uid).length === 0) return report
  sending = true
  changed()
  const tried = new Set<string>()
  try {
    // Re-read each time: a workout may be added or removed while sending
    for (let e; (e = outboxFor(uid).find(x => !tried.has(x.id)));) {
      tried.add(e.id)
      if (!e.docSaved) {
        try {
          await within(20_000, sendWorkout(e))
        } catch (err) {
          console.warn('[workout] not sent yet, will retry', err)
          continue
        }
        if (Date.now() - e.savedAt > 60_000) report.late++
        void afterWorkoutSaved(uid, e.id)
        if (!e.hasPhoto) { drop(e.id); continue }
        patch(e.id, { docSaved: true })
      }
      try {
        await within(60_000, sendPhoto(e))
        await removeFromOutbox(e.id)
      } catch (err) {
        console.warn('[workout] photo not sent', err)
        if (photoIsHopeless(err)) { report.photosFailed++; await removeFromOutbox(e.id) }
      }
    }
  } finally {
    sending = false
    changed()
  }
  return report
}
