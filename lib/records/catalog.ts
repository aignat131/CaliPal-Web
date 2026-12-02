'use client'

import { useSyncExternalStore } from 'react'
import { doc, onSnapshot, serverTimestamp, setDoc } from 'firebase/firestore'
import { db } from '@/lib/firebase/firestore'
import { PR_EXERCISES, normalizeCatalog, type PRExercise } from './exercises'

/**
 * The PR exercise list, editable by a superadmin in Admin → PR.
 * Stored in app_config/prExercises as { exercises: PRExercise[] } (order = display order).
 * Until that doc exists (or if it can't be read) the built-in PR_EXERCISES are used.
 */
export const CATALOG_DOC = ['app_config', 'prExercises'] as const

export interface PRCatalog {
  /** Everything, including exercises an admin removed (for names of old records). */
  all: PRExercise[]
  /** What users see and can pick, in the admin's order. */
  list: PRExercise[]
  byId: Map<string, PRExercise>
  /** True once the stored list came from Firestore (false = built-in fallback). */
  custom: boolean
}

function build(all: PRExercise[], custom: boolean): PRCatalog {
  return { all, list: all.filter(e => !e.hidden), byId: new Map(all.map(e => [e.id, e])), custom }
}

const FALLBACK = build(PR_EXERCISES, false)
let current: PRCatalog = FALLBACK
const listeners = new Set<() => void>()
let unsub: (() => void) | null = null

function subscribe(cb: () => void) {
  listeners.add(cb)
  if (!unsub) {
    unsub = onSnapshot(doc(db, ...CATALOG_DOC), snap => {
      const all = normalizeCatalog(snap.data()?.exercises)
      current = all.some(e => !e.hidden) ? build(all, true) : FALLBACK
      listeners.forEach(l => l())
    }, () => { /* keep whatever we have */ })
  }
  return () => {
    listeners.delete(cb)
    if (!listeners.size && unsub) { unsub(); unsub = null }
  }
}

export function usePRCatalog(): PRCatalog {
  return useSyncExternalStore(subscribe, () => current, () => FALLBACK)
}

/** Superadmin only (rules). */
export async function savePRCatalog(exercises: PRExercise[], uid: string): Promise<void> {
  await setDoc(doc(db, ...CATALOG_DOC), {
    exercises: normalizeCatalog(exercises),
    updatedAt: serverTimestamp(),
    updatedBy: uid,
  })
}
