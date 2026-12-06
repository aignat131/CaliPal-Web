// Who sees the "build me a program" invitation (pure, see invite.ts for the Firestore side)

/** Accounts younger than this count as new: they get the invitation without waiting for the admin */
export const NEW_USER_DAYS = 7

export function isNewUser(createdAtMs: number | null, now = Date.now()): boolean {
  return createdAtMs !== null && now - createdAtMs < NEW_USER_DAYS * 86_400_000
}

/**
 * New users (guests, fresh accounts) see the invitation straight away; everyone
 * else once an admin has sent it. Once skipped it stays hidden, until a later
 * re-send shows it again to people who skipped an earlier one.
 */
export function shouldShowInvite(sentAt: number | null, skippedAt: number | null, isNew: boolean): boolean {
  if (isNew) return skippedAt === null || (sentAt !== null && skippedAt < sentAt)
  return sentAt !== null && (skippedAt === null || skippedAt < sentAt)
}
