import { FieldValue } from 'firebase-admin/firestore'
import { adminDb, adminMessaging } from '@/lib/firebase/admin'

/** Categories the user can switch off in Settings → field on the user doc */
const OPT_OUT_FIELD = {
  messages: 'pushNotifMessages',
  trainings: 'pushNotifTrainings',
  community: 'pushNotifCommunity',
  friends: 'pushNotifFriends',
} as const

export type PushCategory = keyof typeof OPT_OUT_FIELD

export function isPushCategory(v: unknown): v is PushCategory {
  return typeof v === 'string' && Object.hasOwn(OPT_OUT_FIELD, v)
}

/** FCM errors meaning the device will never get pushes on this token again */
const DEAD_TOKEN = new Set([
  'messaging/registration-token-not-registered',
  'messaging/invalid-registration-token',
])

/** The user's device tokens. `token` is the older one-device field. */
export function deviceTokens(data: Record<string, unknown> | undefined): string[] {
  const list = Array.isArray(data?.tokens) ? data.tokens : []
  // Newest devices are appended last; keep the 10 most recent
  return [...new Set([data?.token, ...list])]
    .filter((t): t is string => typeof t === 'string' && t.length > 0)
    .slice(-10)
}

/** Send a web push to every device of a user, respecting their opt-out. */
export async function sendPushToUser(
  uid: string,
  msg: { title: string; body?: string; url?: string; category?: PushCategory },
): Promise<'sent' | 'no-token' | 'user-opted-out' | 'failed'> {
  const db = adminDb()
  const tokenRef = db.collection('fcm_tokens').doc(uid)
  const [tokenSnap, userSnap] = await Promise.all([
    tokenRef.get(),
    msg.category ? db.collection('users').doc(uid).get() : null,
  ])
  const tokens = deviceTokens(tokenSnap.data())
  if (tokens.length === 0) return 'no-token'
  if (msg.category && userSnap?.data()?.[OPT_OUT_FIELD[msg.category]] === false) return 'user-opted-out'

  const url = msg.url ?? '/home'
  const res = await adminMessaging().sendEachForMulticast({
    tokens,
    notification: { title: msg.title, body: msg.body },
    webpush: {
      notification: { icon: '/icons/icon-192.png', badge: '/icons/icon-192.png' },
      fcmOptions: { link: url },
      data: { url },
    },
  })

  const dead = tokens.filter((_, i) => DEAD_TOKEN.has(res.responses[i].error?.code ?? ''))
  if (dead.length > 0) {
    await tokenRef.update({
      tokens: FieldValue.arrayRemove(...dead),
      ...(dead.includes(tokenSnap.data()?.token) && { token: FieldValue.delete() }),
    }).catch(() => {})
  }
  return res.successCount > 0 ? 'sent' : 'failed'
}
