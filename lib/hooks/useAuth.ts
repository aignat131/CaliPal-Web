'use client'

import { useSyncExternalStore } from 'react'
import { onAuthStateChanged, User } from 'firebase/auth'
import { auth } from '@/lib/firebase/auth'

type AuthState = { user: User | null; loading: boolean; isSuperAdmin: boolean }

/**
 * One shared auth subscription for the whole app. Previously every useAuth() call
 * (40+ components) opened its own listener and force-refreshed the ID token over the
 * network before reporting the user, which slowed every page load and on slow/flaky
 * mobile connections kept the app on a spinner or briefly looking signed-out.
 */
let state: AuthState = { user: null, loading: true, isSuperAdmin: false }
const listeners = new Set<() => void>()
let started = false
let forcedRefreshUid: string | null = null

function emit(next: AuthState) {
  state = next
  listeners.forEach(l => l())
}

/** null = could not read (e.g. offline) — keep whatever we already know */
async function readSuperAdmin(u: User, forceRefresh: boolean): Promise<boolean | null> {
  try {
    const result = await u.getIdTokenResult(forceRefresh)
    return result.claims.superAdmin === true
  } catch {
    return null
  }
}

function start() {
  if (started) return
  started = true
  if (!auth) { emit({ user: null, loading: false, isSuperAdmin: false }); return }
  onAuthStateChanged(auth, async (u) => {
    if (!u) {
      forcedRefreshUid = null
      emit({ user: null, loading: false, isSuperAdmin: false })
      return
    }
    // Cached token claims are enough to render immediately (works offline too)
    const cached = await readSuperAdmin(u, false)
    if (auth.currentUser?.uid !== u.uid) return
    emit({ user: u, loading: false, isSuperAdmin: cached ?? false })
    // Pick up newly granted/revoked claims once per session, in the background
    if (forcedRefreshUid !== u.uid) {
      forcedRefreshUid = u.uid
      const fresh = await readSuperAdmin(u, true)
      if (auth.currentUser?.uid === u.uid && fresh !== null && fresh !== state.isSuperAdmin) {
        emit({ ...state, isSuperAdmin: fresh })
      }
    }
  })
}

function subscribe(listener: () => void) {
  start()
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

const getSnapshot = () => state
const serverSnapshot: AuthState = { user: null, loading: true, isSuperAdmin: false }
const getServerSnapshot = () => serverSnapshot

export function useAuth() {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot)
}
