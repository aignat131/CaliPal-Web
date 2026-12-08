import { auth } from '@/lib/firebase/auth'

/** POST to an admin API route with the caller's ID token. Throws on failure. */
export async function adminPost(path: string, body: unknown): Promise<Record<string, unknown>> {
  const token = await auth.currentUser?.getIdToken()
  if (!token) throw new Error('not-signed-in')
  const res = await fetch(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify(body),
  })
  const data = await res.json().catch(() => ({})) as Record<string, unknown>
  if (!res.ok || !data.ok) throw new Error(String(data.reason ?? res.status))
  return data
}

/** Delete a community and clean it out of every member's profile (server-side). */
export function deleteCommunity(communityId: string, reason: 'deleted' | 'rejected' = 'deleted') {
  return adminPost('/api/admin/delete-community', { communityId, reason })
}
