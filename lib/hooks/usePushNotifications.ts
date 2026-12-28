'use client'

import { useEffect, useState } from 'react'
import { arrayRemove, arrayUnion, doc, getDoc, setDoc, serverTimestamp } from 'firebase/firestore'
import { db } from '@/lib/firebase/firestore'

export type PushStatus = 'idle' | 'loading' | 'granted' | 'denied' | 'unsupported'

export function usePushNotifications(uid: string | undefined) {
  const [status, setStatus] = useState<PushStatus>('idle')

  useEffect(() => {
    if (!uid) return
    if (!('Notification' in window)) { setStatus('unsupported'); return }
    if (Notification.permission === 'granted') {
      setStatus('granted')
      // Tokens expire and change: refresh this device's once per app open
      if (refreshedFor !== uid) { refreshedFor = uid; void saveFcmToken(uid) }
    }
    else if (Notification.permission === 'denied') setStatus('denied')
  }, [uid])

  async function requestPermission(): Promise<boolean> {
    if (!uid || !('Notification' in window)) return false
    setStatus('loading')
    try {
      const permission = await Notification.requestPermission()
      if (permission === 'granted') {
        setStatus('granted')
        // Save FCM token if available (requires NEXT_PUBLIC_FIREBASE_VAPID_KEY)
        await saveFcmToken(uid)
        return true
      }
      setStatus('denied')
      return false
    } catch {
      setStatus('denied')
      return false
    }
  }

  return { status, requestPermission }
}

/** User whose token was already refreshed since the app was opened */
let refreshedFor: string | null = null

/** This device's FCM token, or null when push isn't available here */
async function currentFcmToken(): Promise<string | null> {
  const vapidKey = process.env.NEXT_PUBLIC_FIREBASE_VAPID_KEY
  if (!vapidKey) return null
  const { getMessaging, getToken } = await import('firebase/messaging')
  const { app } = await import('@/lib/firebase/config')
  if (!app) return null
  return await getToken(getMessaging(app), {
    vapidKey,
    serviceWorkerRegistration: await navigator.serviceWorker.ready,
  }) || null
}

/** Call before signing out, so this device stops getting the account's notifications */
export async function forgetPushToken(uid: string): Promise<void> {
  refreshedFor = null
  if (typeof window === 'undefined' || !('Notification' in window) || Notification.permission !== 'granted') return
  const forget = async () => {
    const token = await currentFcmToken()
    if (!token) return
    const ref = doc(db, 'fcm_tokens', uid)
    // `token` is the older one-device field; it may belong to another device
    const legacy = (await getDoc(ref)).data()?.token
    await setDoc(ref, { tokens: arrayRemove(token), ...(legacy === token && { token: null }) }, { merge: true })
  }
  // Never hold up the sign-out (e.g. no signal)
  await Promise.race([forget().catch(() => {}), new Promise(r => setTimeout(r, 2500))])
}

async function saveFcmToken(uid: string) {
  try {

    const token = await currentFcmToken()
    if (token) {
      await setDoc(doc(db, 'fcm_tokens', uid), {
        uid,
        // Every device of the user; the server drops the ones that stop working
        tokens: arrayUnion(token),
        updatedAt: serverTimestamp(),
      }, { merge: true })
    }
  } catch {
    // FCM not configured — notifications still work via SW push API
  }
}
