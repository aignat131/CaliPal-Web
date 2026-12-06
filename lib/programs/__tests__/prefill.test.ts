import { describe, expect, it } from 'vitest'
import { EMPTY_DRAFT, draftToAnswers, prefillDraft, resolvePull, resolvePush } from '../prefill'
import type { BasicStrength } from '@/types'

const basic: BasicStrength = {
  level: 'beginner', cardio: 'rarely',
  pushups: { type: 'knee', count: 7 }, pullups: { type: 'australian', count: 4 }, squats: { count: 18 },
}

describe('prefillDraft', () => {
  it('prefers PRs over the profile', () => {
    const { draft, sources } = prefillDraft({ 'push-ups': 12, squats: 40 }, null, basic)
    expect(draft.pushRegular).toBe('12')
    expect(sources.pushRegular).toBe('pr')
    expect(draft.squats).toBe('40')
    // No pull-up PR: falls back to the profile
    expect(draft.pullRegular).toBe('0')
    expect(draft.pullAustralian).toBe('4')
    expect(sources.pullAustralian).toBe('profile')
  })

  it('fills the cascade from a knee push-up profile', () => {
    const { draft } = prefillDraft({}, null, basic)
    expect(draft.pushRegular).toBe('0')
    expect(draft.pushKnee).toBe('7')
    expect(draft.pushIncline).toBe('')
  })

  it('uses the last assessment, including "no bar"', () => {
    const { draft, sources } = prefillDraft({}, { pushVariant: 'incline', pushReps: 9, squats: 10, pullVariant: null, pullReps: 0, plankSec: 25 }, basic)
    expect(draft.pushIncline).toBe('9')
    expect(draft.hasBar).toBe(false)
    expect(draft.plank).toBe('25')
    expect(sources.plank).toBe('last')
  })

  it('leaves everything empty with nothing known', () => {
    expect(prefillDraft({}, null, null).draft).toEqual(EMPTY_DRAFT)
  })
})

describe('resolving the cascade', () => {
  it('asks for the next easier variation when the answer is 0', () => {
    expect(resolvePush({ ...EMPTY_DRAFT })).toEqual({ missing: 'pushRegular' })
    expect(resolvePush({ ...EMPTY_DRAFT, pushRegular: '0' })).toEqual({ missing: 'pushKnee' })
    expect(resolvePush({ ...EMPTY_DRAFT, pushRegular: '0', pushKnee: '0' })).toEqual({ missing: 'pushIncline' })
    expect(resolvePush({ ...EMPTY_DRAFT, pushRegular: '0', pushKnee: '5' })).toEqual({ variant: 'knee', reps: 5 })
    expect(resolvePull({ ...EMPTY_DRAFT, pullRegular: '0', pullAustralian: '0', pullHang: '15' })).toEqual({ variant: 'hang', reps: 15 })
    expect(resolvePull({ ...EMPTY_DRAFT, hasBar: false })).toEqual({ variant: null, reps: 0 })
  })

  it('builds answers once everything required is filled', () => {
    expect(draftToAnswers({ ...EMPTY_DRAFT, pushRegular: '10' })).toBeNull()
    expect(draftToAnswers({ ...EMPTY_DRAFT, pushRegular: '10', squats: '20', pullRegular: '3' })).toEqual({
      pushVariant: 'regular', pushReps: 10, squats: 20, pullVariant: 'regular', pullReps: 3, plankSec: null,
    })
  })
})
