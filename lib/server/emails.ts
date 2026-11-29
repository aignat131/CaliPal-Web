import { adminAuth } from '@/lib/firebase/admin'

/**
 * Email addresses come from Firebase Auth, never from users/{uid}: user docs are
 * readable by every signed-in user, so they must not hold an address.
 */
export async function getEmails(uids: string[]): Promise<Map<string, string>> {
  const out = new Map<string, string>()
  const unique = [...new Set(uids)]
  for (let i = 0; i < unique.length; i += 100) {
    const res = await adminAuth().getUsers(unique.slice(i, i + 100).map(uid => ({ uid })))
    for (const u of res.users) {
      if (u.email && u.email.includes('@') && !u.disabled) out.set(u.uid, u.email)
    }
  }
  return out
}

export async function getEmail(uid: string): Promise<string> {
  return (await getEmails([uid])).get(uid) ?? ''
}
