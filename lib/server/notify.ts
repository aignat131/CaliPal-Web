import { FieldValue } from 'firebase-admin/firestore'
import { adminDb } from '@/lib/firebase/admin'
import { sendPushToUser, type PushCategory } from '@/lib/server/push'
import type { NotificationType } from '@/types'

/**
 * Server-side notification: in-app item + best-effort web push
 * (same storage as lib/firebase/notifications.ts and /api/push).
 * Push respects the user's opt-out for `category` (default: community).
 */
export async function notifyUser(opts: {
  toUid: string
  fromUid: string
  type: NotificationType
  title: string
  body: string
  relatedId?: string
  url?: string
  category?: PushCategory
}): Promise<void> {
  const db = adminDb()
  await db.collection('notifications').doc(opts.toUid).collection('items').add({
    type: opts.type,
    title: opts.title,
    body: opts.body,
    isRead: false,
    relatedId: opts.relatedId ?? null,
    fromUid: opts.fromUid,
    createdAt: FieldValue.serverTimestamp(),
  })

  await sendPushToUser(opts.toUid, {
    title: opts.title,
    body: opts.body,
    url: opts.url,
    category: opts.category ?? 'community',
  }).catch(() => { /* push is best-effort; the in-app notification is already stored */ })
}
