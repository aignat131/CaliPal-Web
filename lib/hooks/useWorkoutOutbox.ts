'use client'

import { useEffect, useMemo, useSyncExternalStore } from 'react'
import { Timestamp } from 'firebase/firestore'
import { isSendingOutbox, outboxFor, outboxVersion, sendOutbox, subscribeOutbox } from '@/lib/workout/outbox'
import { useToast } from '@/lib/context/ToastContext'
import { useT } from '@/lib/context/LanguageContext'
import type { WorkoutDoc } from '@/types'

/** Workouts saved on this phone that haven't reached the server yet, newest first */
export function useWorkoutOutbox(uid: string | undefined): { waiting: WorkoutDoc[]; sending: boolean } {
  const version = useSyncExternalStore(subscribeOutbox, outboxVersion, () => 0)
  return useMemo(() => ({
    waiting: !uid || typeof window === 'undefined' ? [] : outboxFor(uid)
      .filter(e => !e.docSaved)
      .map(e => ({
        ...e.data, id: e.id, userId: e.uid,
        ...(e.backdatedAt !== null && { backdated: true }),
        createdAt: Timestamp.fromMillis(e.backdatedAt ?? e.savedAt),
      }))
      .reverse(),
    sending: isSendingOutbox(),
  }), [uid, version]) // eslint-disable-line react-hooks/exhaustive-deps
}

/** Mounted once in the app layout: sends waiting workouts as soon as there is signal */
export function WorkoutOutboxSender({ uid }: { uid: string | undefined }) {
  const { showToast } = useToast()
  const t = useT()

  useEffect(() => {
    if (!uid) return
    let known = 0
    const send = async () => {
      const { late, photosFailed } = await sendOutbox(uid)
      if (late > 0) showToast(t('workout.synced_late'))
      if (photosFailed > 0) showToast(t('workout.photo_failed'), 'error')
    }
    // New workout saved → send it now
    const onChange = () => {
      const n = outboxFor(uid).length
      if (n > known) void send()
      known = n
    }
    const onVisible = () => { if (!document.hidden) void send() }
    onChange()
    const unsubscribe = subscribeOutbox(onChange)
    window.addEventListener('online', send)
    document.addEventListener('visibilitychange', onVisible)
    // Weak signal doesn't fire 'online' → keep trying while something is waiting
    const timer = setInterval(send, 30_000)
    return () => {
      unsubscribe()
      window.removeEventListener('online', send)
      document.removeEventListener('visibilitychange', onVisible)
      clearInterval(timer)
    }
  }, [uid]) // eslint-disable-line react-hooks/exhaustive-deps

  return null
}
