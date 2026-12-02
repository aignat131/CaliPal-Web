'use client'

import { useSyncExternalStore } from 'react'
import { doc, onSnapshot, serverTimestamp, setDoc } from 'firebase/firestore'
import { db } from '@/lib/firebase/firestore'
import { DEFAULT_QUOTES, normalizeQuotes, type Quote } from './quotes'

/**
 * The quotes list, editable by a superadmin in Admin → Citate.
 * Stored in app_config/quotes as { quotes: Quote[] } (order = rotation order).
 * Until that doc exists (or if it can't be read) DEFAULT_QUOTES are used.
 */
export const QUOTES_DOC = ['app_config', 'quotes'] as const

export interface QuotesState {
  list: Quote[]
  /** True once the list came from Firestore (false = built-in fallback). */
  custom: boolean
}

const FALLBACK: QuotesState = { list: DEFAULT_QUOTES, custom: false }
let current: QuotesState = FALLBACK
const listeners = new Set<() => void>()
let unsub: (() => void) | null = null

function subscribe(cb: () => void) {
  listeners.add(cb)
  if (!unsub) {
    unsub = onSnapshot(doc(db, ...QUOTES_DOC), snap => {
      const list = normalizeQuotes(snap.data()?.quotes)
      current = list.length ? { list, custom: true } : FALLBACK
      listeners.forEach(l => l())
    }, () => { /* keep whatever we have */ })
  }
  return () => {
    listeners.delete(cb)
    if (!listeners.size && unsub) { unsub(); unsub = null }
  }
}

export function useQuotes(): QuotesState {
  return useSyncExternalStore(subscribe, () => current, () => FALLBACK)
}

/** Superadmin only (rules). */
export async function saveQuotes(quotes: Quote[], uid: string): Promise<void> {
  await setDoc(doc(db, ...QUOTES_DOC), {
    quotes: normalizeQuotes(quotes),
    updatedAt: serverTimestamp(),
    updatedBy: uid,
  })
}
