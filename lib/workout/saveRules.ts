import { advanceDay } from '@/lib/programs/progress'
import type { ProgramEnrollment } from '@/types'

/** yyyy-MM-dd of the day before `day` */
export function dayBefore(day: string): string {
  const [y, m, d] = day.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d - 1)).toISOString().slice(0, 10)
}

/**
 * Streak fields after a workout done on `day` (local yyyy-MM-dd), or null when
 * they stay as they are. A workout can reach the server days after it was done,
 * when a later one is already counted.
 */
export function streakAfter(
  user: { lastWorkoutDate?: string; currentStreak?: number } | undefined,
  day: string,
): { currentStreak: number; lastWorkoutDate: string } | null {
  const last = user?.lastWorkoutDate
  const streak = user?.currentStreak ?? 0
  if (last && last > day) return null
  if (last === day) return { currentStreak: Math.max(streak, 1), lastWorkoutDate: day }
  return { currentStreak: last === dayBefore(day) ? streak + 1 : 1, lastWorkoutDate: day }
}

/** What finishing a program day changes on the enrollment (timestamps are left to the caller) */
export function programDayProgress(
  enrollment: Pick<ProgramEnrollment, 'dayProgress' | 'completedDays' | 'totalDays' | 'totalWeeks' | 'daysPerWeek'>,
  week: number,
  day: number,
): { completedDays: number; finished: boolean; currentWeek: number; currentDay: number } {
  const already = !!enrollment.dayProgress?.[`w${week}_d${day}`]
  const completedDays = (enrollment.completedDays ?? 0) + (already ? 0 : 1)
  // Older enrollments don't store the week lengths: assume up to 7 days a week
  const perWeek = enrollment.daysPerWeek ?? Array.from({ length: enrollment.totalWeeks }, () => 7)
  const next = advanceDay(perWeek, week, day)
  return { completedDays, finished: completedDays >= enrollment.totalDays, currentWeek: next.week, currentDay: next.day }
}
