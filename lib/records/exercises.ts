import type { Timestamp } from 'firebase/firestore'

/** reps = most reps · static = longest hold (seconds) · weighted = most added kg */
export type PRCategory = 'reps' | 'static' | 'weighted'

export interface PRExercise {
  id: string
  name: { RO: string; EN: string }
  category: PRCategory
}

const ex = (id: string, RO: string, EN: string, category: PRCategory): PRExercise =>
  ({ id, name: { RO, EN }, category })

/** Ids are stored in Firestore — never rename one, only add new ones. */
export const PR_EXERCISES: PRExercise[] = [
  // Reps
  ex('pull-ups',         'Tracțiuni',          'Pull-ups',          'reps'),
  ex('chin-ups',         'Chin-ups',           'Chin-ups',          'reps'),
  ex('push-ups',         'Flotări',            'Push-ups',          'reps'),
  ex('dips',             'Dips',               'Dips',              'reps'),
  ex('muscle-ups',       'Muscle-ups',         'Muscle-ups',        'reps'),
  ex('ring-dips',        'Ring dips',          'Ring dips',         'reps'),
  ex('diamond-push-ups', 'Flotări diamant',    'Diamond push-ups',  'reps'),
  ex('hspu',             'Handstand push-ups', 'Handstand push-ups','reps'),
  ex('archer-pull-ups',  'Archer pull-ups',    'Archer pull-ups',   'reps'),
  ex('pistol-squats',    'Pistol squats',      'Pistol squats',     'reps'),
  ex('toes-to-bar',      'Toes to bar',        'Toes to bar',       'reps'),
  ex('squats',           'Genuflexiuni',       'Squats',            'reps'),
  ex('burpees',          'Burpees',            'Burpees',           'reps'),
  // Static holds
  ex('handstand',        'Handstand',          'Handstand',         'static'),
  ex('front-lever',      'Front lever',        'Front lever',       'static'),
  ex('back-lever',       'Back lever',         'Back lever',        'static'),
  ex('planche',          'Planche',            'Planche',           'static'),
  ex('l-sit',            'L-sit',              'L-sit',             'static'),
  ex('human-flag',       'Human flag',         'Human flag',        'static'),
  ex('dead-hang',        'Dead hang',          'Dead hang',         'static'),
  ex('plank',            'Plank',              'Plank',             'static'),
  ex('dragon-flag',      'Dragon flag',        'Dragon flag',       'static'),
  // Weighted (added kg, 1 rep)
  ex('weighted-pull-ups',  'Tracțiuni cu greutate',  'Weighted pull-ups',  'weighted'),
  ex('weighted-dips',      'Dips cu greutate',       'Weighted dips',      'weighted'),
  ex('weighted-chin-ups',  'Chin-ups cu greutate',   'Weighted chin-ups',  'weighted'),
  ex('weighted-muscle-ups','Muscle-up cu greutate',  'Weighted muscle-up', 'weighted'),
  ex('weighted-push-ups',  'Flotări cu greutate',    'Weighted push-ups',  'weighted'),
]

export const PR_EXERCISE_BY_ID = new Map(PR_EXERCISES.map(e => [e.id, e]))

/** Input limits (also enforced by Firestore rules: 0 < score <= 3600) */
export const SCORE_MAX: Record<PRCategory, number> = { reps: 1000, static: 3600, weighted: 300 }

export interface PRRecord {
  id: string
  userId: string
  displayName: string
  photoUrl: string | null
  /** 'F' for women (leaderboard filter), otherwise null */
  gender: 'F' | 'M' | null
  exerciseId: string
  category: PRCategory
  score: number
  videoUrl: string | null
  reactedBy: string[]
  /** Previous bests, oldest first (max 30) */
  history: { score: number; at: number }[]
  createdAt: Timestamp | null
  updatedAt: Timestamp | null
}

export function exerciseName(id: string, lang: 'RO' | 'EN'): string {
  return PR_EXERCISE_BY_ID.get(id)?.name[lang] ?? id
}

/** "25 rep" · "1:30" · "+40 kg" */
export function formatScore(category: PRCategory, score: number, lang: 'RO' | 'EN' = 'RO'): string {
  if (category === 'static') {
    if (score < 60) return `${score}s`
    const m = Math.floor(score / 60)
    const s = score % 60
    return `${m}:${String(s).padStart(2, '0')}`
  }
  if (category === 'weighted') return `+${score} kg`
  return `${score} ${lang === 'EN' ? (score === 1 ? 'rep' : 'reps') : 'rep'}`
}

/** Validates user input; returns the number or null */
export function parseScore(category: PRCategory, raw: string): number | null {
  const n = Number(raw.replace(',', '.'))
  if (!Number.isFinite(n) || n <= 0 || n > SCORE_MAX[category]) return null
  if (category === 'weighted') return Math.round(n * 2) / 2 // 0.5 kg steps
  return Number.isInteger(n) ? n : null
}

/** Only plain https links (YouTube, Instagram, TikTok…) — never javascript:/data: */
export function cleanVideoUrl(raw: string): string | null | 'invalid' {
  const v = raw.trim()
  if (!v) return null
  try {
    const u = new URL(v)
    if (u.protocol !== 'https:' || v.length > 300) return 'invalid'
    return u.toString()
  } catch {
    return 'invalid'
  }
}

/** Higher score first; on a tie, whoever got there first ranks higher */
export function compareRank(a: PRRecord, b: PRRecord): number {
  return b.score - a.score || (a.updatedAt?.toMillis() ?? 0) - (b.updatedAt?.toMillis() ?? 0)
}

export function recordId(uid: string, exerciseId: string): string {
  return `${uid}_${exerciseId}`
}

/** Max favourites a user can pin (stored on users/{uid}.favoritePRExercises). */
export const MAX_FAVORITES = 10

/** Known, unique exercise ids from whatever is stored, capped. */
export function cleanFavorites(raw: unknown): string[] {
  if (!Array.isArray(raw)) return []
  const out: string[] = []
  for (const id of raw) {
    if (typeof id === 'string' && PR_EXERCISE_BY_ID.has(id) && !out.includes(id)) out.push(id)
    if (out.length >= MAX_FAVORITES) break
  }
  return out
}

/** Favourites first (in the order they were picked), then the rest in the usual order. */
export function orderWithFavorites(favorites: string[], list: PRExercise[] = PR_EXERCISES): PRExercise[] {
  const fav = new Set(favorites)
  const byId = new Map(list.map(e => [e.id, e]))
  return [
    ...favorites.map(id => byId.get(id)).filter((e): e is PRExercise => !!e),
    ...list.filter(e => !fav.has(e.id)),
  ]
}

/** Add or remove one favourite; adding past the cap is refused (returns null). */
export function toggleFavorite(favorites: string[], id: string): string[] | null {
  if (favorites.includes(id)) return favorites.filter(x => x !== id)
  if (favorites.length >= MAX_FAVORITES) return null
  return [...favorites, id]
}
