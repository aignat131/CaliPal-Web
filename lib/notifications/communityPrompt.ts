/**
 * Single source of truth for the "get notifications from this community?" prompt.
 * It must appear at most once per community, and never when the browser can't
 * ask anymore (permission already granted/denied, or no Notification API — e.g.
 * iOS Safari outside a home-screen app).
 */
const key = (communityId: string) => `calipal_comm_notif_asked_${communityId}`

export function shouldAskCommunityNotif(communityId: string): boolean {
  if (typeof window === 'undefined') return false
  if (!('Notification' in window) || Notification.permission !== 'default') return false
  try { return !localStorage.getItem(key(communityId)) } catch { return false }
}

export function markCommunityNotifAsked(communityId: string) {
  try { localStorage.setItem(key(communityId), '1') } catch { /* storage blocked */ }
}
