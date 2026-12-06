import type { ProgramWeek } from '@/lib/data/training-programs'

/**
 * The first training day not yet completed, in program order.
 * Works from the program itself, so it's right for any number of days per week
 * (the enrollment's currentWeek/currentDay can point past the end of a week).
 */
export function nextProgramDay(
  weeks: Pick<ProgramWeek, 'weekNumber' | 'days'>[],
  dayProgress: Record<string, unknown> | undefined,
): { week: number; day: number } | null {
  for (const w of weeks) {
    for (let i = 0; i < w.days.length; i++) {
      if (w.days[i].restDay) continue
      if (!dayProgress?.[`w${w.weekNumber}_d${i + 1}`]) return { week: w.weekNumber, day: i + 1 }
    }
  }
  return null
}

/** Training days per week, stored on the enrollment so the next day can be found without the program */
export function daysPerWeek(weeks: Pick<ProgramWeek, 'days'>[]): number[] {
  return weeks.map(w => w.days.length)
}

/** Next position after finishing (week, day), given the number of days in each week */
export function advanceDay(perWeek: number[], week: number, day: number): { week: number; day: number } {
  const inWeek = perWeek[week - 1] ?? 7
  if (day < inWeek) return { week, day: day + 1 }
  if (week < perWeek.length) return { week: week + 1, day: 1 }
  return { week, day }
}
