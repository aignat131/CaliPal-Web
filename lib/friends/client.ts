'use client'

import { useEffect } from 'react'
import { callApi } from '@/lib/schedule/client'

/** Accept a pending request; the server writes the friendship on both sides. */
export const acceptFriend = (fromUid: string) => callApi('/api/friends', { action: 'accept', uid: fromUid })

/** Unfriend on both sides. */
export const removeFriendship = (uid: string) => callApi('/api/friends', { action: 'remove', uid })

/** Once per user and device: complete friendships saved on one side only by older versions. */
export function useFriendsRepair(uid: string | undefined) {
  useEffect(() => {
    if (!uid) return
    const key = `calipal_friends_repaired_${uid}`
    try { if (localStorage.getItem(key)) return } catch { return }
    void callApi('/api/friends', { action: 'repair' }).then(res => {
      if (res.ok) try { localStorage.setItem(key, '1') } catch { /* storage blocked */ }
    })
  }, [uid])
}
