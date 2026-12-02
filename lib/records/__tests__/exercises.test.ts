import { describe, expect, it } from 'vitest'
import { Timestamp } from 'firebase/firestore'
import { PR_EXERCISES, cleanVideoUrl, compareRank, formatScore, parseScore, type PRRecord } from '../exercises'

describe('PR exercises', () => {
  it('ids are unique', () => {
    const ids = PR_EXERCISES.map(e => e.id)
    expect(new Set(ids).size).toBe(ids.length)
  })
})

describe('formatScore', () => {
  it('formats each category', () => {
    expect(formatScore('reps', 12)).toBe('12 rep')
    expect(formatScore('reps', 1, 'EN')).toBe('1 rep')
    expect(formatScore('reps', 12, 'EN')).toBe('12 reps')
    expect(formatScore('static', 45)).toBe('45s')
    expect(formatScore('static', 90)).toBe('1:30')
    expect(formatScore('static', 605)).toBe('10:05')
    expect(formatScore('weighted', 22.5)).toBe('+22.5 kg')
  })
})

describe('parseScore', () => {
  it('accepts sensible values only', () => {
    expect(parseScore('reps', '15')).toBe(15)
    expect(parseScore('reps', '1.5')).toBeNull()
    expect(parseScore('reps', '0')).toBeNull()
    expect(parseScore('reps', '-3')).toBeNull()
    expect(parseScore('reps', '')).toBeNull()
    expect(parseScore('reps', '5000')).toBeNull()
    expect(parseScore('static', '3600')).toBe(3600)
    expect(parseScore('static', '3601')).toBeNull()
    expect(parseScore('weighted', '22,5')).toBe(22.5)
    expect(parseScore('weighted', '20.3')).toBe(20.5)
  })
})

describe('cleanVideoUrl', () => {
  it('only allows https links', () => {
    expect(cleanVideoUrl('')).toBeNull()
    expect(cleanVideoUrl('  ')).toBeNull()
    expect(cleanVideoUrl('https://youtu.be/abc')).toBe('https://youtu.be/abc')
    expect(cleanVideoUrl('http://youtu.be/abc')).toBe('invalid')
    expect(cleanVideoUrl('javascript:alert(1)')).toBe('invalid')
    expect(cleanVideoUrl('not a url')).toBe('invalid')
  })
})

describe('compareRank', () => {
  const r = (score: number, ms: number) =>
    ({ score, updatedAt: Timestamp.fromMillis(ms) }) as unknown as PRRecord
  it('higher score first, earlier achiever wins ties', () => {
    const list = [r(10, 3), r(20, 5), r(20, 1), r(5, 0)].sort(compareRank)
    expect(list.map(x => [x.score, x.updatedAt!.toMillis()])).toEqual([[20, 1], [20, 5], [10, 3], [5, 0]])
  })
})

describe('favourite exercises', () => {
  it('puts favourites first in the order picked, keeps the rest in order', async () => {
    const { orderWithFavorites } = await import('../exercises')
    const ids = orderWithFavorites(['planche', 'dips']).map(e => e.id)
    expect(ids.slice(0, 3)).toEqual(['planche', 'dips', 'pull-ups'])
    expect(ids).toHaveLength(PR_EXERCISES.length)
    expect(new Set(ids).size).toBe(ids.length)
  })

  it('cleans stored values: unknown ids, duplicates, junk', async () => {
    const { cleanFavorites } = await import('../exercises')
    const known = new Set(PR_EXERCISES.map(e => e.id))
    expect(cleanFavorites(['dips', 'nope', 'dips', 3, 'l-sit'], known)).toEqual(['dips', 'l-sit'])
    // Without a catalogue, unknown ids are kept (the admin may add them back)
    expect(cleanFavorites(['dips', 'nope', 'dips', 3])).toEqual(['dips', 'nope'])
    expect(cleanFavorites('dips')).toEqual([])
  })

  it('toggles and respects the cap', async () => {
    const { toggleFavorite, MAX_FAVORITES } = await import('../exercises')
    expect(toggleFavorite(['dips'], 'dips')).toEqual([])
    expect(toggleFavorite(['dips'], 'l-sit')).toEqual(['dips', 'l-sit'])
    const full = PR_EXERCISES.slice(0, MAX_FAVORITES).map(e => e.id)
    expect(toggleFavorite(full, PR_EXERCISES[MAX_FAVORITES].id)).toBeNull()
  })
})

describe('editable PR catalogue', () => {
  it('normalizes the stored list: keeps order, drops bad/duplicate entries', async () => {
    const { normalizeCatalog } = await import('../exercises')
    const out = normalizeCatalog([
      { id: 'dips', name: { RO: ' Dips ', EN: 'Dips' }, category: 'reps' },
      { id: 'dips', name: { RO: 'Again', EN: 'Again' }, category: 'reps' },       // duplicate id
      { id: 'Bad Id', name: { RO: 'x', EN: 'x' }, category: 'reps' },              // unsafe id
      { id: 'flag', name: { RO: 'Steag' }, category: 'static', hidden: true },     // EN falls back to RO
      { id: 'x', name: { RO: 'X', EN: 'X' }, category: 'cardio' },                 // unknown category
      'junk',
    ])
    expect(out).toEqual([
      { id: 'dips', name: { RO: 'Dips', EN: 'Dips' }, category: 'reps' },
      { id: 'flag', name: { RO: 'Steag', EN: 'Steag' }, category: 'static', hidden: true },
    ])
    expect(normalizeCatalog(null)).toEqual([])
  })

  it('makes safe, unique ids from names', async () => {
    const { makeExerciseId, normalizeCatalog } = await import('../exercises')
    expect(makeExerciseId('Ring Muscle-ups!', [])).toBe('ring-muscle-ups')
    expect(makeExerciseId('Tracțiuni șold', [])).toBe('tractiuni-sold')
    expect(makeExerciseId('Dips', ['dips', 'dips-2'])).toBe('dips-3')
    expect(makeExerciseId('!!!', [])).toBe('exercise')
    const long = makeExerciseId('a'.repeat(80), [])
    expect(normalizeCatalog([{ id: long, name: { RO: 'a', EN: 'a' }, category: 'reps' }])).toHaveLength(1)
  })

  it('the built-in list passes its own validation', async () => {
    const { normalizeCatalog } = await import('../exercises')
    expect(normalizeCatalog(PR_EXERCISES)).toEqual(PR_EXERCISES)
  })
})
