import { describe, expect, it } from 'vitest'
import { isNewUser, shouldShowInvite } from '../inviteRules'

const DAY = 86_400_000
const now = 1_800_000_000_000

describe('isNewUser', () => {
  it('counts accounts from the last 7 days as new', () => {
    expect(isNewUser(now - 2 * DAY, now)).toBe(true)
    expect(isNewUser(now - 8 * DAY, now)).toBe(false)
    expect(isNewUser(null, now)).toBe(false)
  })
})

describe('shouldShowInvite', () => {
  it('existing users wait for the admin to send it', () => {
    expect(shouldShowInvite(null, null, false)).toBe(false)
    expect(shouldShowInvite(now, null, false)).toBe(true)
  })
  it('new users get it straight away', () => {
    expect(shouldShowInvite(null, null, true)).toBe(true)
  })
  it('stays hidden once skipped, until a later re-send', () => {
    expect(shouldShowInvite(null, now, true)).toBe(false)
    expect(shouldShowInvite(now - DAY, now, false)).toBe(false)
    expect(shouldShowInvite(now + DAY, now, false)).toBe(true)
    expect(shouldShowInvite(now + DAY, now, true)).toBe(true)
  })
})
