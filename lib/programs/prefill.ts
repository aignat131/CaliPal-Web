// Pre-fill the Program survey from what we already know: PRs, the last
// assessment and the profile's basic-strength answers (in that order).

import type { BasicStrength } from '@/types'
import type { PullVariant, PushVariant, SurveyAnswers } from './generate'

export type PrefillSource = 'pr' | 'last' | 'profile'

/** The survey's input boxes; '' = not answered yet */
export interface SurveyDraft {
  pushRegular: string
  pushKnee: string
  pushIncline: string
  squats: string
  hasBar: boolean
  pullRegular: string
  pullAustralian: string
  pullHang: string
  plank: string
}

export type DraftKey = Exclude<keyof SurveyDraft, 'hasBar'>

export const EMPTY_DRAFT: SurveyDraft = {
  pushRegular: '', pushKnee: '', pushIncline: '', squats: '',
  hasBar: true, pullRegular: '', pullAustralian: '', pullHang: '', plank: '',
}

const str = (n: number) => String(Math.max(0, Math.round(n)))

function fillPush(d: SurveyDraft, v: PushVariant, n: number) {
  d.pushRegular = v === 'regular' ? str(n) : '0'
  if (v !== 'regular') d.pushKnee = v === 'knee' ? str(n) : '0'
  if (v === 'incline') d.pushIncline = str(n)
}

function fillPull(d: SurveyDraft, v: PullVariant, n: number) {
  d.pullRegular = v === 'regular' ? str(n) : '0'
  if (v !== 'regular') d.pullAustralian = v === 'australian' ? str(n) : '0'
  if (v === 'hang') d.pullHang = str(n)
}

/** PR scores by exercise id (reps, or seconds for holds) */
export type PRScores = Partial<Record<'push-ups' | 'squats' | 'pull-ups' | 'dead-hang' | 'plank', number>>

export function prefillDraft(
  prs: PRScores,
  last: SurveyAnswers | null,
  basic: BasicStrength | null | undefined,
): { draft: SurveyDraft; sources: Partial<Record<DraftKey, PrefillSource>> } {
  const d: SurveyDraft = { ...EMPTY_DRAFT }
  const src: Partial<Record<DraftKey, PrefillSource>> = {}
  const mark = (source: PrefillSource, ...keys: DraftKey[]) => keys.forEach(k => { if (d[k] !== '') src[k] = source })

  // Push
  if (prs['push-ups']) { fillPush(d, 'regular', prs['push-ups']); mark('pr', 'pushRegular') }
  else if (last) { fillPush(d, last.pushVariant, last.pushReps); mark('last', 'pushRegular', 'pushKnee', 'pushIncline') }
  else if (basic?.pushups && basic.pushups.type !== 'none') {
    fillPush(d, basic.pushups.type, basic.pushups.count); mark('profile', 'pushRegular', 'pushKnee')
  }

  // Squats
  if (prs.squats) { d.squats = str(prs.squats); mark('pr', 'squats') }
  else if (last) { d.squats = str(last.squats); mark('last', 'squats') }
  else if (basic?.squats?.count) { d.squats = str(basic.squats.count); mark('profile', 'squats') }

  // Pull
  if (prs['pull-ups']) { fillPull(d, 'regular', prs['pull-ups']); mark('pr', 'pullRegular') }
  else if (last && last.pullVariant) { fillPull(d, last.pullVariant, last.pullReps); mark('last', 'pullRegular', 'pullAustralian', 'pullHang') }
  else if (last && last.pullVariant === null) { d.hasBar = false }
  else if (basic?.pullups && basic.pullups.type !== 'none') {
    fillPull(d, basic.pullups.type, basic.pullups.count); mark('profile', 'pullRegular', 'pullAustralian')
  } else if (prs['dead-hang']) { fillPull(d, 'hang', prs['dead-hang']); mark('pr', 'pullHang') }

  // Plank
  if (prs.plank) { d.plank = str(prs.plank); mark('pr', 'plank') }
  else if (last?.plankSec != null) { d.plank = str(last.plankSec); mark('last', 'plank') }

  return { draft: d, sources: src }
}

const num = (s: string): number | null => (s.trim() === '' ? null : Math.max(0, Math.floor(Number(s)) || 0))

/** Which push box the user still has to fill, or the resolved answer */
export function resolvePush(d: SurveyDraft): { variant: PushVariant; reps: number } | { missing: 'pushRegular' | 'pushKnee' | 'pushIncline' } {
  const r = num(d.pushRegular)
  if (r === null) return { missing: 'pushRegular' }
  if (r > 0) return { variant: 'regular', reps: r }
  const k = num(d.pushKnee)
  if (k === null) return { missing: 'pushKnee' }
  if (k > 0) return { variant: 'knee', reps: k }
  const i = num(d.pushIncline)
  if (i === null) return { missing: 'pushIncline' }
  return { variant: 'incline', reps: i }
}

export function resolvePull(d: SurveyDraft): { variant: PullVariant | null; reps: number } | { missing: 'pullRegular' | 'pullAustralian' | 'pullHang' } {
  if (!d.hasBar) return { variant: null, reps: 0 }
  const r = num(d.pullRegular)
  if (r === null) return { missing: 'pullRegular' }
  if (r > 0) return { variant: 'regular', reps: r }
  const a = num(d.pullAustralian)
  if (a === null) return { missing: 'pullAustralian' }
  if (a > 0) return { variant: 'australian', reps: a }
  const h = num(d.pullHang)
  if (h === null) return { missing: 'pullHang' }
  return { variant: 'hang', reps: h }
}

/** The finished answers, or null while something required is empty */
export function draftToAnswers(d: SurveyDraft): SurveyAnswers | null {
  const push = resolvePush(d)
  const pull = resolvePull(d)
  const squats = num(d.squats)
  if ('missing' in push || 'missing' in pull || squats === null) return null
  return {
    pushVariant: push.variant, pushReps: push.reps,
    squats,
    pullVariant: pull.variant, pullReps: pull.reps,
    plankSec: num(d.plank),
  }
}
