import { describe, expect, it } from 'vitest'
import {
  buildProgram, computeLevel, diffAssessments, recommendProgramIds, sessionShape,
  type PlanPrefs, type SurveyAnswers,
} from '../generate'
import { advanceDay, nextProgramDay } from '../progress'
import { ALL_PROGRAMS, getProgramById } from '@/lib/data/training-programs'
import { DEFAULT_EXERCISE_CATALOGUE } from '@/lib/data/exercise-catalogue'

const beginner: SurveyAnswers = { pushVariant: 'knee', pushReps: 8, squats: 15, pullVariant: 'hang', pullReps: 20, plankSec: 30 }
const intermediate: SurveyAnswers = { pushVariant: 'regular', pushReps: 20, squats: 30, pullVariant: 'regular', pullReps: 6, plankSec: 60 }
const advanced: SurveyAnswers = { pushVariant: 'regular', pushReps: 45, squats: 70, pullVariant: 'regular', pullReps: 22, plankSec: 120 }

const sessions = (days: 2 | 3 | 4 | 5, minutes: 30 | 45 | 60 | 90 = 45): PlanPrefs =>
  ({ time: { kind: 'sessions', days, minutes }, style: 'progress', focus: [] })

const allNames = (p: ReturnType<typeof buildProgram>) =>
  p.weeks.flatMap(w => w.days.flatMap(d => d.exercises.map(e => e.name)))

describe('computeLevel', () => {
  it('rates by push and pull ability', () => {
    expect(computeLevel(beginner)).toBe('beginner')
    expect(computeLevel(intermediate)).toBe('intermediate')
    expect(computeLevel(advanced)).toBe('advanced')
  })
  it('rates on pushing alone without a bar', () => {
    expect(computeLevel({ ...intermediate, pullVariant: null, pullReps: 0 })).toBe('intermediate')
    expect(computeLevel({ ...beginner, pullVariant: null, pullReps: 0 })).toBe('beginner')
  })
})

describe('buildProgram', () => {
  it('has one training day per chosen day, for 4 weeks', () => {
    for (const days of [2, 3, 4, 5] as const) {
      const p = buildProgram(intermediate, sessions(days), { lang: 'EN' })
      expect(p.weeks).toHaveLength(4)
      p.weeks.forEach(w => expect(w.days).toHaveLength(days))
    }
  })

  it('gives guests a one-week preview', () => {
    expect(buildProgram(beginner, sessions(3), { lang: 'RO', weeks: 1 }).weeks).toHaveLength(1)
  })

  it('fits the number of exercises to the session length', () => {
    const p30 = buildProgram(intermediate, sessions(3, 30), { lang: 'EN' })
    const p90 = buildProgram(intermediate, sessions(3, 90), { lang: 'EN' })
    expect(p30.weeks[0].days[0].exercises).toHaveLength(4)
    expect(p90.weeks[0].days[0].exercises.length).toBeGreaterThan(5)
  })

  it('never repeats an exercise within a day', () => {
    for (const a of [beginner, intermediate, advanced]) {
      for (const days of [2, 3, 4, 5] as const) {
        const p = buildProgram(a, sessions(days, 90), { lang: 'EN' })
        p.weeks.flatMap(w => w.days).forEach(d => {
          const names = d.exercises.map(e => e.name)
          expect(new Set(names).size).toBe(names.length)
        })
      }
    }
  })

  it('starts at the right push-up variation', () => {
    const incline = buildProgram({ ...beginner, pushVariant: 'incline', pushReps: 10 }, sessions(3), { lang: 'EN' })
    expect(incline.weeks[0].days[0].exercises[0].name).toBe('Flotări înclinate')
    const knee = buildProgram(beginner, sessions(3), { lang: 'EN' })
    expect(knee.weeks[0].days[0].exercises[0].name).toBe('Flotări pe genunchi')
  })

  it('uses no bar exercises when there is no bar', () => {
    const p = buildProgram({ ...beginner, pullVariant: null, pullReps: 0 }, sessions(3), { lang: 'EN' })
    const names = allNames(p)
    expect(names).not.toContain('Dead Hang')
    expect(names).not.toContain('Tracțiuni')
    expect(names).not.toContain('Tracțiuni negative')
  })

  it('keeps simple plans to push-ups, squats and core', () => {
    const p = buildProgram(intermediate, { time: { kind: 'daily', minutes: 10 }, style: 'simple', focus: [] }, { lang: 'EN' })
    const names = new Set(allNames(p))
    for (const n of names) expect(n).toMatch(/^(Flotări|Squat|Plank|Hollow|Leg Raises|Mountain|L-Sit|Dragon)/)
  })

  it('daily plans are short circuits, 6 days a week', () => {
    const p = buildProgram(beginner, { time: { kind: 'daily', minutes: 10 }, style: 'progress', focus: [] }, { lang: 'RO' })
    expect(p.weeks[0].days).toHaveLength(6)
    expect(p.weeks[0].days[0].exercises).toHaveLength(3)
    expect(sessionShape({ kind: 'daily', minutes: 20 }, 'progress')).toEqual({ exercises: 4, sets: 4 })
  })

  it('adds goal work for a first pull-up', () => {
    const p = buildProgram({ ...beginner, pullVariant: 'australian', pullReps: 5 }, { ...sessions(4), focus: ['first-pull-up'] }, { lang: 'EN' })
    const upper = p.weeks[0].days[0]
    expect(upper.exercises[0].name).toBe('Tracțiuni negative')
  })

  it('progresses volume through week 3, then eases off for the test', () => {
    const p = buildProgram(intermediate, sessions(3), { lang: 'EN' })
    const first = (w: number) => p.weeks[w].days[0].exercises[0].repsPerSet
    expect(first(1)).toBeGreaterThanOrEqual(first(0))
    expect(first(2)).toBeGreaterThan(first(0))
    expect(first(3)).toBeLessThan(first(2))
    expect(p.weeks[3].days[2].exercises[0].notes).toMatch(/test/i)
  })

  it('only uses exercises the tracker knows', () => {
    const known = new Set(DEFAULT_EXERCISE_CATALOGUE.map(e => e.name))
    for (const a of [beginner, intermediate, advanced, { ...beginner, pushVariant: 'incline' as const }, { ...intermediate, pullVariant: null }]) {
      for (const days of [2, 3, 4, 5] as const) {
        for (const n of allNames(buildProgram(a, { ...sessions(days, 90), focus: ['muscle-up', 'core', 'first-pull-up'] }, { lang: 'EN' }))) {
          expect(known, n).toContain(n)
        }
      }
    }
  })
})

describe('recommendProgramIds', () => {
  it('points beginners to the goal programs that fit', () => {
    const ids = recommendProgramIds(beginner, sessions(3))
    expect(ids).toContain('prima-flotare')
    expect(ids.length).toBeLessThanOrEqual(2)
  })
  it('only recommends programs that exist', () => {
    for (const a of [beginner, intermediate, advanced]) {
      for (const focus of [[], ['muscle-up'], ['core'], ['first-pull-up']] as PlanPrefs['focus'][]) {
        recommendProgramIds(a, { ...sessions(3), focus }).forEach(id => expect(getProgramById(id), id).toBeDefined())
      }
    }
  })
})

describe('diffAssessments', () => {
  it('counts a harder variation as progress even with fewer reps', () => {
    const d = diffAssessments(beginner, { ...beginner, pushVariant: 'regular', pushReps: 3 }, (_k, v, n) => `${v} ${n}`)
    expect(d[0]).toMatchObject({ key: 'push', trend: 1, levelUp: true })
  })
  it('reports squats and plank changes', () => {
    const d = diffAssessments(beginner, { ...beginner, squats: 10, plankSec: 30 }, () => '')
    expect(d.find(x => x.key === 'squats')?.trend).toBe(-1)
    expect(d.find(x => x.key === 'plank')?.trend).toBe(0)
  })
})

describe('library programs', () => {
  it('only use exercises the tracker knows', () => {
    const known = new Set(DEFAULT_EXERCISE_CATALOGUE.map(e => e.name))
    for (const p of ALL_PROGRAMS.filter(p => ['prima-flotare', 'prima-tractiune', 'zece-minute-zilnic', 'forta-avansat'].includes(p.id))) {
      p.weeks.flatMap(w => w.days.flatMap(d => d.exercises)).forEach(e => expect(known, `${p.id}: ${e.name}`).toContain(e.name))
      expect(p.weeks).toHaveLength(p.durationWeeks)
    }
  })
})

describe('progress helpers', () => {
  const weeks = [
    { weekNumber: 1, days: [{ restDay: false }, { restDay: false }, { restDay: false }] },
    { weekNumber: 2, days: [{ restDay: false }, { restDay: false }, { restDay: false }] },
  ] as Parameters<typeof nextProgramDay>[0]

  it('finds the first unfinished day', () => {
    expect(nextProgramDay(weeks, {})).toEqual({ week: 1, day: 1 })
    expect(nextProgramDay(weeks, { w1_d1: 1, w1_d2: 1, w1_d3: 1 })).toEqual({ week: 2, day: 1 })
    expect(nextProgramDay(weeks, { w1_d1: 1, w1_d3: 1 })).toEqual({ week: 1, day: 2 })
    expect(nextProgramDay(weeks, { w1_d1: 1, w1_d2: 1, w1_d3: 1, w2_d1: 1, w2_d2: 1, w2_d3: 1 })).toBeNull()
  })

  it('moves to the next week after the last day of a week', () => {
    expect(advanceDay([3, 3], 1, 2)).toEqual({ week: 1, day: 3 })
    expect(advanceDay([3, 3], 1, 3)).toEqual({ week: 2, day: 1 })
    expect(advanceDay([3, 3], 2, 3)).toEqual({ week: 2, day: 3 })
  })
})
