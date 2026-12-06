'use client'

import { useSyncExternalStore } from 'react'
import { doc, getDoc, serverTimestamp, setDoc, type Timestamp } from 'firebase/firestore'
import { db } from '@/lib/firebase/firestore'

/**
 * When the "build me a program" invitation goes out to existing users, decided
 * by a superadmin in Admin → Programe. Stored in app_config/programInvite as
 * { sentAt }. New users get it right away (see shouldShowInvite). Everyone else
 * only has the smaller "Build my program" button until it's sent.
 */
export const INVITE_DOC = ['app_config', 'programInvite'] as const

export interface InviteState {
  /** ms; null = not sent / stopped */
  sentAt: number | null
  loaded: boolean
}

const INITIAL: InviteState = { sentAt: null, loaded: false }
let current: InviteState = INITIAL
const listeners = new Set<() => void>()
let fetching: Promise<void> | null = null

function emit(next: InviteState) {
  current = next
  listeners.forEach(l => l())
}

/**
 * Read once per session (no live listener): it changes rarely, and a listener
 * that's torn down and re-added while a read is refused trips a Firestore SDK
 * assertion. The admin's own changes update the cache directly.
 */
function load() {
  if (fetching) return
  fetching = getDoc(doc(db, ...INVITE_DOC))
    .then(snap => {
      const at = snap.data()?.sentAt as Timestamp | null | undefined
      emit({ sentAt: at ? at.toMillis() : null, loaded: true })
    })
    .catch(() => emit({ ...current, loaded: true }))
}

function subscribe(cb: () => void) {
  listeners.add(cb)
  load()
  return () => { listeners.delete(cb) }
}

export function useProgramInvite(): InviteState {
  return useSyncExternalStore(subscribe, () => current, () => INITIAL)
}

/** Superadmin only (rules). `send` false stops the invitation. */
export async function setProgramInvite(send: boolean, uid: string): Promise<void> {
  await setDoc(doc(db, ...INVITE_DOC), {
    sentAt: send ? serverTimestamp() : null,
    updatedAt: serverTimestamp(),
    updatedBy: uid,
  })
  emit({ sentAt: send ? Date.now() : null, loaded: true })
}

export { NEW_USER_DAYS, isNewUser, shouldShowInvite } from './inviteRules'
