import { describe, it, expect } from 'vitest'
import { DEFAULT_QUOTES, dayNumber, normalizeQuotes, quoteOfTheDay } from '../quotes'

describe('quote of the day', () => {
  it('has 60 built-in quotes, all in both languages', () => {
    expect(DEFAULT_QUOTES).toHaveLength(60)
    for (const q of DEFAULT_QUOTES) {
      expect(q.RO.length).toBeGreaterThan(0)
      expect(q.EN.length).toBeGreaterThan(0)
    }
  })

  it('is the same all day and changes at local midnight', () => {
    const morning = new Date(2026, 11, 2, 0, 1)
    const night = new Date(2026, 11, 2, 23, 59)
    const next = new Date(2026, 11, 3, 0, 1)
    expect(quoteOfTheDay(DEFAULT_QUOTES, morning)).toBe(quoteOfTheDay(DEFAULT_QUOTES, night))
    expect(dayNumber(next)).toBe(dayNumber(morning) + 1)
    expect(quoteOfTheDay(DEFAULT_QUOTES, next)).not.toBe(quoteOfTheDay(DEFAULT_QUOTES, morning))
  })

  it('goes through the list in order and starts over', () => {
    expect(quoteOfTheDay(DEFAULT_QUOTES, new Date(2026, 0, 1))).toBe(DEFAULT_QUOTES[0])
    expect(quoteOfTheDay(DEFAULT_QUOTES, new Date(2026, 0, 2))).toBe(DEFAULT_QUOTES[1])
    expect(quoteOfTheDay(DEFAULT_QUOTES, new Date(2026, 2, 2))).toBe(DEFAULT_QUOTES[0]) // day 60
  })

  it('works before the start date and with an empty list', () => {
    expect(quoteOfTheDay(DEFAULT_QUOTES, new Date(2025, 11, 31))).toBe(DEFAULT_QUOTES[59])
    expect(quoteOfTheDay([], new Date(2026, 0, 1))).toBe(DEFAULT_QUOTES[0])
  })

  it('cleans stored lists', () => {
    expect(normalizeQuotes('nope')).toEqual([])
    expect(normalizeQuotes([{ RO: '  Salut ', EN: '' }, { RO: '', EN: '' }, null, { EN: 'Hi' }]))
      .toEqual([{ RO: 'Salut', EN: 'Salut' }, { RO: 'Hi', EN: 'Hi' }])
  })
})
