import { describe, expect, it } from 'vitest'
import { dayBefore, programDayProgress, streakAfter } from '../saveRules'

describe('dayBefore', () => {
  it('crosses months, years and the clock change', () => {
    expect(dayBefore('2026-03-01')).toBe('2026-02-28')
    expect(dayBefore('2027-01-01')).toBe('2026-12-31')
    expect(dayBefore('2026-03-30')).toBe('2026-03-29')
  })
})

describe('streakAfter', () => {
  it('starts, continues, keeps and restarts', () => {
    expect(streakAfter(undefined, '2026-12-28')?.currentStreak).toBe(1)
    expect(streakAfter({ lastWorkoutDate: '2026-12-27', currentStreak: 4 }, '2026-12-28')?.currentStreak).toBe(5)
    expect(streakAfter({ lastWorkoutDate: '2026-12-28', currentStreak: 4 }, '2026-12-28')?.currentStreak).toBe(4)
    expect(streakAfter({ lastWorkoutDate: '2026-12-20', currentStreak: 4 }, '2026-12-28')?.currentStreak).toBe(1)
  })
  it('leaves the streak alone when a later workout is already counted', () => {
    expect(streakAfter({ lastWorkoutDate: '2026-12-28', currentStreak: 4 }, '2026-12-26')).toBeNull()
  })
})

describe('programDayProgress', () => {
  const e = { dayProgress: { w1_d1: { completedAt: '', workoutId: 'a' } }, completedDays: 1, totalDays: 3, totalWeeks: 2, daysPerWeek: [2, 1] }
  it('counts a new day once and moves on', () => {
    expect(programDayProgress(e, 1, 2)).toEqual({ completedDays: 2, finished: false, currentWeek: 2, currentDay: 1 })
    expect(programDayProgress(e, 1, 1).completedDays).toBe(1)
  })
  it('finishes with the last day', () => {
    expect(programDayProgress({ ...e, completedDays: 2 }, 2, 1).finished).toBe(true)
  })
})
