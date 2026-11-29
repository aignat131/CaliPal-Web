/**
 * Weekly workout plan a coach writes for one member ("Split săptămâna …").
 * Pure logic — shared by UI and tests.
 *
 * Storage: communities/{cid}/memberPlans/{uid}/workoutWeeks/{weekKey}
 *   weekKey = Monday of the week, "yyyy-MM-dd".
 *   Coach (Fondator/Antrenor) writes everything; the member only ticks `doneDays`.
 */
import { DAY_NAMES } from './week'

export interface PlanExercise {
  name: string
  /** Free text as the coach writes it: "4 × 8–10", "5 × 30–45 sec", "10 min". */
  prescription: string
  rest: string
  notes: string
}

export interface PlanDay {
  day: number            // 0 = Monday … 6 = Sunday
  focus: string          // "Push A"
  duration: string       // "2 ore"
  exercises: PlanExercise[]
}

export interface WorkoutWeek {
  weekKey: string
  note: string
  days: PlanDay[]
  doneDays: Record<string, boolean>  // "0".."6" → done
  assignedByName: string
  updatedAtMs: number | null
}

export const LIMITS = { note: 2000, focus: 60, duration: 30, name: 120, prescription: 40, rest: 20, notes: 300, exercises: 30 }

const str = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '')

/** Sanitise days coming from Firestore or from the editor. Sorted, one per weekday, no empty exercises. */
export function normalizeDays(raw: unknown): PlanDay[] {
  if (!Array.isArray(raw)) return []
  const byDay = new Map<number, PlanDay>()
  for (const d of raw) {
    if (!d || typeof d !== 'object') continue
    const x = d as Record<string, unknown>
    const day = x.day
    if (!Number.isInteger(day) || (day as number) < 0 || (day as number) > 6 || byDay.has(day as number)) continue
    const exercises = (Array.isArray(x.exercises) ? x.exercises : [])
      .map(e => {
        const y = (e ?? {}) as Record<string, unknown>
        return {
          name: str(y.name, LIMITS.name),
          prescription: str(y.prescription, LIMITS.prescription),
          rest: str(y.rest, LIMITS.rest),
          notes: str(y.notes, LIMITS.notes),
        }
      })
      .filter(e => e.name)
      .slice(0, LIMITS.exercises)
    byDay.set(day as number, {
      day: day as number,
      focus: str(x.focus, LIMITS.focus),
      duration: str(x.duration, LIMITS.duration),
      exercises,
    })
  }
  return [...byDay.values()].filter(d => d.focus || d.exercises.length).sort((a, b) => a.day - b.day)
}

/** "5 × 30–45 sec" → { sets: "5", reps: "30–45 sec" }; anything else → null. */
export function splitPrescription(p: string): { sets: string; reps: string } | null {
  const m = /^\s*(\d+(?:\s*[–-]\s*\d+)?)\s*[×xX*]\s*(.+?)\s*$/.exec(p)
  return m ? { sets: m[1].replace(/\s+/g, ''), reps: m[2] } : null
}

/** Warm-up / stretching / mobility rows get a softer look. */
export function isWarmupOrCooldown(name: string): boolean {
  return /^(încălzire|incalzire|stretching|mobilitate|warm[- ]?up|cool[- ]?down)/i.test(name.trim())
}

const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
const DAY_FOLDED = DAY_NAMES.map(fold) // luni, marti, miercuri, joi, vineri, sambata, duminica
const DAY_EN = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday']

/**
 * "Luni 30.11, 2 ore" → { day: 0, duration: "2 ore", focus: "" }
 * "Luni 30.11, 17:00 · Pull" → { day: 0, duration: "17:00", focus: "Pull" }
 */
export function parseDayLabel(label: string): { day: number; duration: string; focus: string } | null {
  const f = fold(label.trim())
  // The day name must be followed by a date, a comma or nothing — "Joi upper, vineri…" is a sentence.
  const fits = (n: string) => f.startsWith(n) && /^(\s*$|\s*,|\s+\d)/.test(f.slice(n.length))
  let day = DAY_FOLDED.findIndex(fits)
  if (day < 0) day = DAY_EN.findIndex(n => fits(n) || fits(n.slice(0, 3)))
  if (day < 0) return null
  const comma = label.indexOf(',')
  const rest = comma >= 0 ? label.slice(comma + 1).trim() : ''
  const [duration = '', ...focus] = rest.split(/\s*[·|]\s*/)
  return { day, duration: duration.slice(0, LIMITS.duration), focus: focus.join(' · ').slice(0, LIMITS.focus) }
}

/** Split clipboard text from Excel/Sheets (TSV, quoted cells may contain newlines/tabs). */
export function parseTsv(text: string): string[][] {
  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let i = 0
  let atCellStart = true
  while (i < text.length) {
    const c = text[i]
    if (atCellStart && c === '"') {
      // quoted cell
      i++
      while (i < text.length) {
        if (text[i] === '"') {
          if (text[i + 1] === '"') { cell += '"'; i += 2; continue }
          i++
          break
        }
        cell += text[i++]
      }
      atCellStart = false
      continue
    }
    if (c === '\t') { row.push(cell); cell = ''; atCellStart = true; i++; continue }
    if (c === '\r' || c === '\n') {
      row.push(cell); rows.push(row); row = []; cell = ''; atCellStart = true
      i += c === '\r' && text[i + 1] === '\n' ? 2 : 1
      continue
    }
    cell += c
    atCellStart = false
    i++
  }
  if (cell || row.length) { row.push(cell); rows.push(row) }
  return rows
}

export type ImportResult =
  | { ok: true; days: PlanDay[]; note: string }
  | { ok: false; error: string }

/**
 * Import a split pasted from the spreadsheet. Expected columns:
 *   Zi | Focus | Exercițiu | Seturi × rep/sec | Pauză | Note
 * A row with "Zi" filled starts a new day; following rows with an empty "Zi"
 * belong to it. Header rows and a leading free-text note line are tolerated.
 */
export function importSplit(text: string): ImportResult {
  const rows = parseTsv(text).map(r => r.map(c => c.trim()))
  const days: PlanDay[] = []
  const noteLines: string[] = []
  let current: PlanDay | null = null
  for (const r of rows) {
    if (r.every(c => !c)) continue
    const [zi = '', focus = '', name = '', prescription = '', rest = '', notes = ''] = r
    if (fold(zi) === 'zi' && fold(name).startsWith('exercit')) continue // header
    if (zi) {
      const parsed = parseDayLabel(zi)
      if (!parsed) {
        // Free text before the first day (e.g. the split description) → note
        if (!current && /^split/i.test(zi)) continue
        if (!current && r.filter(Boolean).length === 1) { noteLines.push(zi); continue }
        return { ok: false, error: `Nu recunosc ziua „${zi.slice(0, 40)}”. Prima coloană trebuie să fie ziua (ex: Luni, 2 ore).` }
      }
      current = days.find(d => d.day === parsed.day) ?? null
      if (!current) {
        current = { day: parsed.day, focus: '', duration: parsed.duration, exercises: [] }
        days.push(current)
      }
      const fullFocus = [parsed.focus, focus].filter(Boolean).join(' · ')
      if (fullFocus) current.focus = fullFocus.slice(0, LIMITS.focus)
    } else if (!current) {
      continue
    }
    if (name) current.exercises.push({ name, prescription, rest, notes })
  }
  // A day marked only "Pauză" with no exercises is a rest day → leave it out.
  const normalized = normalizeDays(days.filter(d => d.exercises.length || !/^pauz/.test(fold(d.focus))))
  if (!normalized.length) {
    return { ok: false, error: 'Nu am găsit nicio zi. Copiază din Excel coloanele Zi, Focus, Exercițiu, Seturi, Pauză, Note.' }
  }
  return { ok: true, days: normalized, note: noteLines.join('\n').slice(0, LIMITS.note) }
}

/** Week to open first: the current one if planned, else the next planned, else the latest. */
export function initialWeek(planned: string[], current: string): string {
  if (planned.includes(current)) return current
  const sorted = [...planned].sort()
  return sorted.find(k => k > current) ?? sorted[sorted.length - 1] ?? current
}

/** Day to open first in a week: today if it's a training day, else the next one, else the first. */
export function initialDay(days: PlanDay[], todayIndex: number | null): number {
  if (!days.length) return todayIndex ?? 0
  if (todayIndex === null) return days[0].day
  return (days.find(d => d.day >= todayIndex) ?? days[0]).day
}
