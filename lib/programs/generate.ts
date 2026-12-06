// Personalized program builder: turns the Program-tab survey into a 4-week plan.
// Pure and deterministic (no Firebase, no AI) so it can be unit-tested.

import type { ProgramDay, ProgramExercise, ProgramWeek, TrainingProgram } from '@/lib/data/training-programs'

export type Lang = 'RO' | 'EN'

/** Hardest push variation the user can do at least once */
export type PushVariant = 'regular' | 'knee' | 'incline'
/** Hardest pull variation the user can do; 'hang' is measured in seconds */
export type PullVariant = 'regular' | 'australian' | 'hang'

export interface SurveyAnswers {
  pushVariant: PushVariant
  pushReps: number
  squats: number
  /** null = no access to a bar */
  pullVariant: PullVariant | null
  /** reps, or seconds for 'hang' */
  pullReps: number
  /** null = skipped */
  plankSec: number | null
}

export type TimePlan =
  | { kind: 'daily'; minutes: 10 | 15 | 20 }
  | { kind: 'sessions'; days: 2 | 3 | 4 | 5; minutes: 30 | 45 | 60 | 90 }

export type GoalStyle = 'simple' | 'progress'
export type Focus = 'first-push-up' | 'first-pull-up' | 'muscle-up' | 'core' | 'strength'

export interface PlanPrefs {
  time: TimePlan
  style: GoalStyle
  focus: Focus[]
}

export type PlanLevel = 'beginner' | 'intermediate' | 'advanced'

// ── Level ────────────────────────────────────────────────────────────────────

/** 0 (incline push-ups) … 5 (40+ push-ups) */
export function pushScore(a: Pick<SurveyAnswers, 'pushVariant' | 'pushReps'>): number {
  if (a.pushVariant === 'incline') return 0
  if (a.pushVariant === 'knee') return 1
  const r = a.pushReps
  return r < 10 ? 2 : r < 25 ? 3 : r < 40 ? 4 : 5
}

/** 0 (dead hang / no bar) … 5 (20+ pull-ups) */
export function pullScore(a: Pick<SurveyAnswers, 'pullVariant' | 'pullReps'>): number {
  if (a.pullVariant === null || a.pullVariant === 'hang') return 0
  if (a.pullVariant === 'australian') return 1
  const r = a.pullReps
  return r < 5 ? 2 : r < 12 ? 3 : r < 20 ? 4 : 5
}

/** 0 … 3 */
export function legScore(squats: number): number {
  return squats < 20 ? 0 : squats < 40 ? 1 : squats < 60 ? 2 : 3
}

export function computeLevel(a: SurveyAnswers): PlanLevel {
  const push = pushScore(a)
  // Without a bar we can't judge pulling: rate on pushing alone
  const upper = a.pullVariant === null ? push * 2 : push + pullScore(a)
  if (upper >= 8) return 'advanced'
  if (upper >= 5) return 'intermediate'
  return 'beginner'
}

// ── Exercise pools ───────────────────────────────────────────────────────────

/** One exercise "slot" before weekly progression is applied */
interface Slot {
  name: string
  /** week-1 reps or seconds per set */
  base: number
  metric: 'reps' | 'seconds'
  /** don't scale with weeks (negatives, skill work) */
  fixed?: boolean
  /** cap reached by progression */
  cap?: number
  note?: { RO: string; EN: string }
}

const N = (RO: string, EN: string) => ({ RO, EN })

/** Sets of 60% of the max, at least `min` */
const pct = (max: number, min: number, cap: number) => Math.min(cap, Math.max(min, Math.round(max * 0.6)))

export function pushPool(a: SurveyAnswers, focus: Focus[]): Slot[] {
  const s = pushScore(a)
  const r = a.pushReps
  const wantFirst = focus.includes('first-push-up')
  if (s === 0) return [
    { name: 'Flotări înclinate', base: pct(r, 4, 20), metric: 'reps', cap: 25, note: N('Mâinile pe o bancă sau pe masă — cu cât mai jos, cu atât mai greu', 'Hands on a bench or table — the lower, the harder') },
    { name: 'Flotări', base: 3, metric: 'reps', fixed: true, note: N('Doar coborârea, lent (3-4 secunde). Revino pe genunchi', 'Lowering only, slowly (3-4 seconds). Come back up on your knees') },
    { name: 'Flotare izometrică', base: 15, metric: 'seconds', cap: 40, note: N('Ține poziția de sus, corpul drept', 'Hold the top position, body straight') },
  ]
  if (s === 1) return [
    { name: 'Flotări pe genunchi', base: pct(r, 4, 20), metric: 'reps', cap: 25 },
    { name: 'Flotări', base: wantFirst ? 4 : 3, metric: 'reps', fixed: true, note: N('Doar coborârea, lent (3-4 secunde)', 'Lowering only, slowly (3-4 seconds)') },
    { name: 'Flotări înclinate', base: 10, metric: 'reps', cap: 20 },
  ]
  if (s === 2) return [
    { name: 'Flotări', base: pct(r, 2, 10), metric: 'reps', cap: 12 },
    { name: 'Flotări pe genunchi', base: 10, metric: 'reps', cap: 20, note: N('Volum în plus după flotările clasice', 'Extra volume after the regular push-ups') },
    { name: 'Dips', base: 4, metric: 'reps', cap: 10, note: N('Pe o bancă sau pe bare paralele', 'On a bench or parallel bars') },
  ]
  if (s === 3) return [
    { name: 'Flotări', base: pct(r, 8, 20), metric: 'reps', cap: 25 },
    { name: 'Dips', base: 6, metric: 'reps', cap: 15 },
    { name: 'Diamond Push-up', base: 6, metric: 'reps', cap: 15 },
    { name: 'Pike Push-up', base: 5, metric: 'reps', cap: 12 },
  ]
  return [
    { name: 'Dips', base: 10, metric: 'reps', cap: 20 },
    { name: 'Pike Push-up', base: 8, metric: 'reps', cap: 15 },
    { name: 'Diamond Push-up', base: 12, metric: 'reps', cap: 25 },
    { name: s >= 5 ? 'Handstand Hold' : 'Flotări', base: s >= 5 ? 20 : pct(r, 15, 30), metric: s >= 5 ? 'seconds' : 'reps', cap: s >= 5 ? 45 : 35, ...(s >= 5 && { note: N('La perete', 'Against a wall') }) },
  ]
}

const NO_BAR_PULL: Slot[] = [
  { name: 'Arch Body Hold', base: 20, metric: 'seconds', cap: 45, note: N('Spatele — fără bară', 'Back work — no bar needed') },
  { name: 'Australian Pull-up', base: 6, metric: 'reps', cap: 15, note: N('Sub o masă solidă sau cu un prosop în ușă', 'Under a sturdy table, or with a towel in a door') },
]

export function pullPool(a: SurveyAnswers, focus: Focus[]): Slot[] {
  if (a.pullVariant === null) return NO_BAR_PULL
  const s = pullScore(a)
  const r = a.pullReps
  if (s === 0) return [
    { name: 'Dead Hang', base: Math.max(10, Math.round(r * 0.6)), metric: 'seconds', cap: 60 },
    { name: 'Australian Pull-up', base: 4, metric: 'reps', cap: 10, note: N('Genunchii îndoiți ca să fie mai ușor', 'Knees bent to make it easier') },
    { name: 'Atârnat cu brațele flexate', base: 5, metric: 'seconds', cap: 20, note: N('Sari sus, ține bărbia peste bară', 'Jump up, keep your chin above the bar') },
  ]
  if (s === 1) return [
    { name: 'Australian Pull-up', base: pct(r, 4, 15), metric: 'reps', cap: 20 },
    { name: 'Tracțiuni negative', base: 3, metric: 'reps', fixed: true, note: N('Sari sus și coboară în 4-5 secunde', 'Jump up and lower yourself in 4-5 seconds') },
    { name: 'Dead Hang', base: 30, metric: 'seconds', cap: 60 },
  ]
  if (s === 2) return [
    { name: 'Tracțiuni', base: Math.max(1, Math.round(r * 0.5)), metric: 'reps', cap: 6 },
    { name: 'Tracțiuni negative', base: 3, metric: 'reps', fixed: true },
    { name: 'Australian Pull-up', base: 10, metric: 'reps', cap: 20 },
  ]
  if (s === 3) return [
    { name: 'Tracțiuni', base: pct(r, 3, 10), metric: 'reps', cap: 12 },
    { name: 'Chin-up', base: pct(r, 3, 10), metric: 'reps', cap: 12 },
    { name: 'Australian Pull-up', base: 12, metric: 'reps', cap: 20 },
  ]
  const mu = focus.includes('muscle-up')
  return [
    { name: 'Tracțiuni', base: pct(r, 8, 15), metric: 'reps', cap: 20 },
    { name: mu ? 'Tracțiuni înalte' : 'Chest-to-Bar', base: 4, metric: 'reps', cap: 8, note: mu ? N('Trage exploziv, cât mai sus', 'Pull explosively, as high as you can') : undefined },
    { name: s >= 5 && mu ? 'Muscle-Up' : 'Chin-up', base: s >= 5 && mu ? 1 : 10, metric: 'reps', cap: s >= 5 && mu ? 5 : 15 },
  ]
}

export function legPool(squats: number): Slot[] {
  const s = legScore(squats)
  if (s === 0) return [
    { name: 'Squaturi', base: pct(squats, 8, 20), metric: 'reps', cap: 25 },
    { name: 'Squat izometric', base: 20, metric: 'seconds', cap: 45, note: N('Spatele la perete, coapsele paralele cu podeaua', 'Back against a wall, thighs parallel to the floor') },
    { name: 'Calf Raise', base: 12, metric: 'reps', cap: 25 },
  ]
  if (s === 1) return [
    { name: 'Squaturi', base: pct(squats, 15, 25), metric: 'reps', cap: 35 },
    { name: 'Lunges', base: 8, metric: 'reps', cap: 15, note: N('Pe fiecare picior', 'Per leg') },
    { name: 'Calf Raise', base: 15, metric: 'reps', cap: 30 },
  ]
  return [
    { name: 'Lunges', base: 12, metric: 'reps', cap: 20, note: N('Pe fiecare picior', 'Per leg') },
    { name: 'Pistol Squat', base: s >= 3 ? 4 : 3, metric: 'reps', cap: 8, note: N('Ține-te de ceva dacă e nevoie — pe fiecare picior', 'Hold onto something if needed — per leg') },
    { name: 'Squaturi', base: pct(squats, 25, 40), metric: 'reps', cap: 50 },
    { name: 'Box Jump', base: 8, metric: 'reps', cap: 15 },
  ]
}

export function corePool(plankSec: number | null, level: PlanLevel): Slot[] {
  const plank = plankSec ?? (level === 'beginner' ? 30 : 60)
  if (plank < 45) return [
    { name: 'Plank', base: Math.max(15, Math.round(plank * 0.6)), metric: 'seconds', cap: 60 },
    { name: 'Leg Raises', base: 6, metric: 'reps', cap: 15, note: N('Întins pe spate, genunchii pot fi îndoiți', 'Lying on your back, knees can be bent') },
    { name: 'Mountain Climbers', base: 20, metric: 'reps', cap: 40 },
  ]
  if (plank < 90 || level !== 'advanced') return [
    { name: 'Hollow Body Hold', base: 20, metric: 'seconds', cap: 45 },
    { name: 'Leg Raises', base: 10, metric: 'reps', cap: 20 },
    { name: 'Plank', base: Math.round(plank * 0.6), metric: 'seconds', cap: 90 },
  ]
  return [
    { name: 'L-Sit', base: 10, metric: 'seconds', cap: 30 },
    { name: 'Hollow Body Hold', base: 30, metric: 'seconds', cap: 60 },
    { name: 'Dragon Flag', base: 3, metric: 'reps', cap: 8 },
  ]
}

// ── Day templates ────────────────────────────────────────────────────────────

type Pattern = 'push' | 'pull' | 'legs' | 'core'
/** [pattern, index into that pattern's pool] */
type Ref = [Pattern, number]

interface DayTemplate {
  label: { RO: string; EN: string }
  order: Ref[]
}

const FULL_A: DayTemplate = { label: N('Full body A', 'Full body A'), order: [['push', 0], ['pull', 0], ['legs', 0], ['core', 0], ['push', 1], ['pull', 1], ['legs', 1], ['core', 1]] }
const FULL_B: DayTemplate = { label: N('Full body B', 'Full body B'), order: [['pull', 0], ['push', 0], ['legs', 1], ['core', 2], ['pull', 2], ['push', 2], ['legs', 0], ['core', 0]] }
const UPPER_A: DayTemplate = { label: N('Partea de sus A', 'Upper body A'), order: [['push', 0], ['pull', 0], ['push', 1], ['pull', 1], ['core', 0], ['push', 2], ['pull', 2], ['core', 1]] }
const UPPER_B: DayTemplate = { label: N('Partea de sus B', 'Upper body B'), order: [['pull', 0], ['push', 0], ['pull', 2], ['push', 2], ['core', 2], ['pull', 1], ['push', 1], ['core', 0]] }
const LOWER_A: DayTemplate = { label: N('Picioare & Core A', 'Legs & Core A'), order: [['legs', 0], ['legs', 1], ['core', 0], ['legs', 2], ['core', 1], ['legs', 3], ['core', 2], ['legs', 0]] }
const LOWER_B: DayTemplate = { label: N('Picioare & Core B', 'Legs & Core B'), order: [['legs', 1], ['legs', 0], ['core', 1], ['legs', 2], ['core', 2], ['legs', 3], ['core', 0], ['legs', 1]] }
const PUSH: DayTemplate = { label: N('Împingeri', 'Push'), order: [['push', 0], ['push', 1], ['push', 2], ['core', 0], ['push', 3], ['push', 0], ['core', 1], ['push', 1]] }
const PULL: DayTemplate = { label: N('Trageri', 'Pull'), order: [['pull', 0], ['pull', 1], ['pull', 2], ['core', 1], ['pull', 0], ['pull', 1], ['core', 2], ['pull', 2]] }

// Short daily sessions: A and B alternate
const DAILY_A: DayTemplate = { label: N('Flotări & Picioare', 'Push-ups & Legs'), order: [['push', 0], ['legs', 0], ['core', 0], ['push', 1]] }
const DAILY_B: DayTemplate = { label: N('Spate & Abdomen', 'Back & Abs'), order: [['pull', 0], ['core', 1], ['legs', 1], ['core', 0]] }
const DAILY_ABS: DayTemplate = { label: N('Abdomen', 'Abs'), order: [['core', 0], ['core', 1], ['core', 2], ['legs', 0]] }

function weekTemplates(time: TimePlan, style: GoalStyle, hasPull: boolean): DayTemplate[] {
  if (time.kind === 'daily') {
    // 6 short sessions, 1 rest day
    const b = style === 'simple' || !hasPull ? DAILY_ABS : DAILY_B
    return [DAILY_A, b, DAILY_A, b, DAILY_A, DAILY_ABS]
  }
  if (style === 'simple') return Array.from({ length: time.days }, (_, i) => (i % 2 === 0 ? DAILY_A : DAILY_ABS))
  switch (time.days) {
    case 2: return [FULL_A, FULL_B]
    case 3: return [FULL_A, FULL_B, FULL_A]
    case 4: return [UPPER_A, LOWER_A, UPPER_B, LOWER_B]
    case 5: return [PUSH, PULL, LOWER_A, UPPER_B, FULL_A]
  }
}

/** How many exercises and sets fit the session */
export function sessionShape(time: TimePlan, style: GoalStyle): { exercises: number; sets: number } {
  if (time.kind === 'daily') {
    // Circuit: each exercise once per round
    return { exercises: time.minutes === 10 ? 3 : 4, sets: time.minutes === 10 ? 3 : time.minutes === 15 ? 3 : 4 }
  }
  const base = { 30: { exercises: 4, sets: 3 }, 45: { exercises: 5, sets: 3 }, 60: { exercises: 6, sets: 4 }, 90: { exercises: 8, sets: 4 } }[time.minutes]
  return style === 'simple' ? { exercises: Math.min(3, base.exercises), sets: 3 } : base
}

// ── Build ────────────────────────────────────────────────────────────────────

/** Weekly volume multiplier; week 4 drops back (lighter than week 3) and ends with a test */
const WEEK_FACTOR = [1, 1.15, 1.3, 1]

function progress(slot: Slot, week: number): number {
  if (slot.fixed) return slot.base + (week >= 2 && week <= 3 ? 1 : 0)
  const v = Math.round(slot.base * WEEK_FACTOR[week - 1])
  return Math.max(1, slot.cap ? Math.min(slot.cap, v) : v)
}

/** Simple style keeps to push-ups, squats and core */
function simplePools(pools: Record<Pattern, Slot[]>): Record<Pattern, Slot[]> {
  return { ...pools, push: pools.push.slice(0, 1).concat(pools.push.slice(1).filter(s => s.name.startsWith('Flotări'))), legs: pools.legs.filter(s => s.name.startsWith('Squat')) }
}

function pickExercises(t: DayTemplate, pools: Record<Pattern, Slot[]>, count: number, extra: Slot[]): Slot[] {
  const out: Slot[] = []
  const seen = new Set<string>()
  const take = (s: Slot | undefined) => {
    if (!s || seen.has(s.name) || out.length >= count) return
    seen.add(s.name); out.push(s)
  }
  // Goal work first, so it never gets cut by a short session
  extra.forEach(take)
  t.order.forEach(([p, i]) => take(pools[p][i] ?? pools[p][0]))
  // Short pools (e.g. no bar) may leave room: fill from the day's own movements only,
  // so a leg day never picks up push-ups
  const own = new Set(t.order.map(r => r[0]))
  for (const p of ['push', 'legs', 'core', 'pull'] as Pattern[]) if (own.has(p)) pools[p].forEach(take)
  return out
}

/** Goal exercises added to every session that trains that movement */
function focusExtras(a: SurveyAnswers, prefs: PlanPrefs, pools: Record<Pattern, Slot[]>, t: DayTemplate): Slot[] {
  const patterns = new Set(t.order.map(r => r[0]))
  const out: Slot[] = []
  if (prefs.focus.includes('first-push-up') && a.pushVariant !== 'regular' && patterns.has('push')) {
    const neg = pools.push.find(s => s.name === 'Flotări')
    if (neg) out.push(neg)
  }
  if (prefs.focus.includes('first-pull-up') && a.pullVariant && a.pullVariant !== 'regular' && patterns.has('pull')) {
    out.push(pools.pull.find(s => s.name === 'Tracțiuni negative') ?? pools.pull[0])
  }
  if (prefs.focus.includes('core') && patterns.has('core')) out.push(pools.core[0])
  return out
}

export interface BuildOptions {
  lang: Lang
  /** Guests get a one-week preview */
  weeks?: number
  id?: string
}

export function buildProgram(a: SurveyAnswers, prefs: PlanPrefs, opts: BuildOptions): TrainingProgram {
  const { lang } = opts
  const level = computeLevel(a)
  let pools: Record<Pattern, Slot[]> = {
    push: pushPool(a, prefs.focus),
    pull: pullPool(a, prefs.focus),
    legs: legPool(a.squats),
    core: corePool(a.plankSec, level),
  }
  // Simple plans: push-ups, squats and core only
  if (prefs.style === 'simple') pools = { ...simplePools(pools), pull: [] }

  const strength = prefs.focus.includes('strength') && prefs.style === 'progress'
  const shape = sessionShape(prefs.time, prefs.style)
  const templates = weekTemplates(prefs.time, prefs.style, a.pullVariant !== null)
  const totalWeeks = opts.weeks ?? 4

  const weekLabels = lang === 'RO'
    ? ['Adaptare', 'Progres', 'Intensitate', 'Test']
    : ['Adaptation', 'Progress', 'Intensity', 'Test']
  const circuitNote = lang === 'RO' ? 'Circuit: fă exercițiile pe rând, apoi repetă' : 'Circuit: do the exercises in turn, then repeat'
  const testNote = lang === 'RO' ? 'Ultima serie: cât de multe poți (test)' : 'Last set: as many as you can (test)'

  const weeks: ProgramWeek[] = []
  for (let w = 1; w <= totalWeeks; w++) {
    const days: ProgramDay[] = templates.map((t, di) => {
      const slots = pickExercises(t, pools, shape.exercises, focusExtras(a, prefs, pools, t))
      const isFinalDay = w === 4 && di === templates.length - 1
      const exercises: ProgramExercise[] = slots.map((s, i) => {
        let reps = progress(s, w)
        let sets = shape.sets
        if (strength && s.metric === 'reps' && !s.fixed) {
          // Strength focus: more, shorter sets
          sets += 1
          reps = Math.max(1, Math.round(reps * 0.75))
        }
        const notes = [
          s.note?.[lang],
          prefs.time.kind === 'daily' && i === 0 ? circuitNote : undefined,
          isFinalDay && !s.fixed ? testNote : undefined,
        ].filter(Boolean).join(' · ')
        return { name: s.name, sets, repsPerSet: reps, metric: s.metric, ...(notes && { notes }) }
      })
      return { dayLabel: `${lang === 'RO' ? 'Zi' : 'Day'} ${di + 1} — ${t.label[lang]}`, restDay: false, exercises }
    })
    weeks.push({ weekNumber: w, weekLabel: `${lang === 'RO' ? 'Săptămâna' : 'Week'} ${w} — ${weekLabels[w - 1]}`, days })
  }

  const t = prefs.time
  const schedule = t.kind === 'daily'
    ? (lang === 'RO' ? `${t.minutes} minute pe zi` : `${t.minutes} minutes a day`)
    : (lang === 'RO' ? `${t.days} zile pe săptămână · ${t.minutes} min` : `${t.days} days a week · ${t.minutes} min`)

  return {
    id: opts.id ?? 'personal',
    name: lang === 'RO' ? 'Programul meu' : 'My program',
    description: lang === 'RO'
      ? `Construit pe nivelul tău actual: ${schedule}. Încălzește-te 5 minute înainte.${totalWeeks >= 4 ? ' Săptămâna 4 e mai ușoară și se termină cu un test — apoi refaci evaluarea și vezi cât ai progresat.' : ''}`
      : `Built on your current level: ${schedule}. Warm up for 5 minutes first.${totalWeeks >= 4 ? " Week 4 is lighter and ends with a test — then retake the assessment and see how far you've come." : ''}`,
    level,
    durationWeeks: totalWeeks,
    focusEmoji: prefs.style === 'simple' ? '🔥' : '🎯',
    focusLabel: schedule,
    weeks,
  }
}

// ── Recommendations from the built-in library ───────────────────────────────

/** Ids from ALL_PROGRAMS (lib/data/training-programs.ts), best match first */
export function recommendProgramIds(a: SurveyAnswers, prefs: PlanPrefs): string[] {
  const level = computeLevel(a)
  const ids: string[] = []
  const add = (id: string) => { if (!ids.includes(id)) ids.push(id) }
  if (prefs.focus.includes('first-push-up') && a.pushVariant !== 'regular') add('prima-flotare')
  if (prefs.focus.includes('first-pull-up') && a.pullVariant !== null && a.pullVariant !== 'regular') add('prima-tractiune')
  if (prefs.focus.includes('muscle-up')) add(pullScore(a) >= 3 ? 'skill-muscle-up' : 'prima-tractiune')
  if (prefs.focus.includes('core')) add('core-statics')
  if (prefs.time.kind === 'daily' || prefs.style === 'simple') add('zece-minute-zilnic')
  if (a.pushVariant !== 'regular') add('prima-flotare')
  if (a.pullVariant === 'australian' || a.pullVariant === 'hang') add('prima-tractiune')
  if (level === 'beginner') add('fundament-calistenie')
  if (level === 'intermediate') add('ppl-split')
  if (level === 'advanced') add('forta-avansat')
  return ids.slice(0, 2)
}

// ── Progress between assessments ────────────────────────────────────────────

export interface AssessmentDiff {
  key: 'push' | 'pull' | 'squats' | 'plank'
  before: string
  after: string
  /** -1 worse, 0 same, 1 better */
  trend: -1 | 0 | 1
  /** moved to a harder variation (e.g. knee → regular) */
  levelUp: boolean
}

const PUSH_RANK: Record<PushVariant, number> = { incline: 0, knee: 1, regular: 2 }
const PULL_RANK: Record<PullVariant, number> = { hang: 0, australian: 1, regular: 2 }

function cmp(rankA: number, valA: number, rankB: number, valB: number): -1 | 0 | 1 {
  if (rankB !== rankA) return rankB > rankA ? 1 : -1
  return valB > valA ? 1 : valB < valA ? -1 : 0
}

export function diffAssessments(
  before: SurveyAnswers,
  after: SurveyAnswers,
  label: (key: 'push' | 'pull', variant: string, value: number) => string,
): AssessmentDiff[] {
  const out: AssessmentDiff[] = [
    {
      key: 'push',
      before: label('push', before.pushVariant, before.pushReps),
      after: label('push', after.pushVariant, after.pushReps),
      trend: cmp(PUSH_RANK[before.pushVariant], before.pushReps, PUSH_RANK[after.pushVariant], after.pushReps),
      levelUp: PUSH_RANK[after.pushVariant] > PUSH_RANK[before.pushVariant],
    },
  ]
  if (before.pullVariant && after.pullVariant) out.push({
    key: 'pull',
    before: label('pull', before.pullVariant, before.pullReps),
    after: label('pull', after.pullVariant, after.pullReps),
    trend: cmp(PULL_RANK[before.pullVariant], before.pullReps, PULL_RANK[after.pullVariant], after.pullReps),
    levelUp: PULL_RANK[after.pullVariant] > PULL_RANK[before.pullVariant],
  })
  out.push({
    key: 'squats', before: String(before.squats), after: String(after.squats),
    trend: cmp(0, before.squats, 0, after.squats), levelUp: false,
  })
  if (before.plankSec != null && after.plankSec != null) out.push({
    key: 'plank', before: `${before.plankSec}s`, after: `${after.plankSec}s`,
    trend: cmp(0, before.plankSec, 0, after.plankSec), levelUp: false,
  })
  return out
}
