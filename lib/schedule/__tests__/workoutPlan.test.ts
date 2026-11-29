import { describe, it, expect } from 'vitest'
import {
  importSplit, parseDayLabel, parseTsv, splitPrescription, normalizeDays, initialWeek, initialDay, isWarmupOrCooldown,
} from '../workoutPlan'

describe('parseDayLabel', () => {
  it('reads day and duration, with or without diacritics', () => {
    expect(parseDayLabel('Luni 30.11, 2 ore')).toEqual({ day: 0, duration: '2 ore', focus: '' })
    expect(parseDayLabel('Marți 01.12, 45 min')).toEqual({ day: 1, duration: '45 min', focus: '' })
    expect(parseDayLabel('Sambata')).toEqual({ day: 5, duration: '', focus: '' })
    expect(parseDayLabel('Duminică 06.12')).toEqual({ day: 6, duration: '', focus: '' })
    expect(parseDayLabel('Joi 03.12, 17:00 · Pull')).toEqual({ day: 3, duration: '17:00', focus: 'Pull' })
    expect(parseDayLabel('Push A')).toBeNull()
    expect(parseDayLabel('Joi upper, vineri picioare și core.')).toBeNull()
  })
})

describe('splitPrescription', () => {
  it('splits sets from reps', () => {
    expect(splitPrescription('5 × 30–45 sec')).toEqual({ sets: '5', reps: '30–45 sec' })
    expect(splitPrescription('8 x 5 / picior')).toEqual({ sets: '8', reps: '5 / picior' })
    expect(splitPrescription('10 min')).toBeNull()
  })
})

describe('parseTsv', () => {
  it('handles quoted cells with newlines and CRLF', () => {
    expect(parseTsv('a\t"b\nc"\r\nd\te')).toEqual([['a', 'b\nc'], ['d', 'e']])
    expect(parseTsv('"x ""q"""\ty')).toEqual([['x "q"', 'y']])
  })
})

describe('importSplit', () => {
  const pasted = [
    'Antrenamente acasă: luni, marți, joi.',
    'Zi\tFocus\tExercițiu\tSeturi × rep/sec\tPauză\tNote',
    'Luni 30.11, 2 ore\tPush A\tÎncălzire: încheieturi\t10 min\t\t',
    '\t\tHandstand la perete\t5 × 30–45 sec\t90 s\tCorpul drept',
    '\t\tPike push-ups\t4 × 8–10\t2 min\t',
    'Joi 03.12, 2 ore\tPull\tTracțiuni strict\t5 × 5\t2–3 min\t',
    '\t\t\t\t\t',
    '\t\tNegative\t4 × 3\t2 min\tCobori în 4–5 s',
  ].join('\r\n')

  it('builds days with exercises and keeps the intro as note', () => {
    const r = importSplit(pasted)
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.note).toBe('Antrenamente acasă: luni, marți, joi.')
    expect(r.days.map(d => [d.day, d.focus, d.duration, d.exercises.length])).toEqual([
      [0, 'Push A', '2 ore', 3],
      [3, 'Pull', '2 ore', 2],
    ])
    expect(r.days[0].exercises[1]).toEqual({ name: 'Handstand la perete', prescription: '5 × 30–45 sec', rest: '90 s', notes: 'Corpul drept' })
  })

  it('skips the split title, merges label focus, drops bare rest days', () => {
    const r = importSplit([
      'Split săptămâna 30.11 – 06.12 (de la Andrei)',
      'Pull, legs, push de două ori.',
      'Luni 30.11, 17:00 · Pull\tForță\tPull ups\t4 × 5-8\t3 min',
      'Miercuri 02.12\tPauză activă\tStretching',
      'Duminică 06.12\tPauză',
    ].join('\n'))
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.note).toBe('Pull, legs, push de două ori.')
    expect(r.days.map(d => [d.day, d.focus, d.duration])).toEqual([[0, 'Pull · Forță', '17:00'], [2, 'Pauză activă', '']])
  })

  it('rejects text without days', () => {
    expect(importSplit('hello').ok).toBe(false)
    expect(importSplit('').ok).toBe(false)
  })
})

describe('normalizeDays', () => {
  it('drops invalid/duplicate days and empty exercises, sorts', () => {
    const d = normalizeDays([
      { day: 3, focus: 'Pull', exercises: [{ name: 'A' }, { name: ' ' }] },
      { day: 3, focus: 'dup' },
      { day: 9, focus: 'bad' },
      { day: 0, focus: '', exercises: [] },
      { day: 1, focus: 'Legs' },
    ])
    expect(d.map(x => [x.day, x.focus, x.exercises.length])).toEqual([[1, 'Legs', 0], [3, 'Pull', 1]])
  })
})

describe('initial selection', () => {
  it('prefers current week, then next, then latest', () => {
    expect(initialWeek(['2026-11-23', '2026-11-30'], '2026-11-23')).toBe('2026-11-23')
    expect(initialWeek(['2026-11-16', '2026-11-30'], '2026-11-23')).toBe('2026-11-30')
    expect(initialWeek(['2026-11-09', '2026-11-16'], '2026-11-23')).toBe('2026-11-16')
    expect(initialWeek([], '2026-11-23')).toBe('2026-11-23')
  })
  it('opens today or the next training day', () => {
    const days = normalizeDays([{ day: 0, focus: 'A' }, { day: 3, focus: 'B' }])
    expect(initialDay(days, 1)).toBe(3)
    expect(initialDay(days, 3)).toBe(3)
    expect(initialDay(days, 5)).toBe(0)
    expect(initialDay(days, null)).toBe(0)
  })
  it('detects warm-up rows', () => {
    expect(isWarmupOrCooldown('Încălzire: umeri')).toBe(true)
    expect(isWarmupOrCooldown('Stretching')).toBe(true)
    expect(isWarmupOrCooldown('Pistol squats')).toBe(false)
  })
})
