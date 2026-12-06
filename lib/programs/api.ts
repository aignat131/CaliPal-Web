// Firestore side of the Program tab: the survey history on the user doc,
// the personal program (a private training_programs doc) and its enrollment.

import type { User } from 'firebase/auth'
import { doc, getDoc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore'
import { db } from '@/lib/firebase/firestore'
import { getMyPRs, savePR } from '@/lib/records/api'
import { PR_EXERCISE_BY_ID } from '@/lib/records/exercises'
import type { ProgramAssessment, ProgramEnrollment, ProgramPlan, UserDoc } from '@/types'
import { buildProgram, computeLevel, type Lang, type PlanPrefs, type SurveyAnswers } from './generate'
import { daysPerWeek } from './progress'
import type { PRScores } from './prefill'

/** One personal program per user, overwritten when rebuilt */
export const personalProgramId = (uid: string) => `personal-${uid}`
export const isPersonalProgram = (id: string) => id.startsWith('personal-')

const MAX_ASSESSMENTS = 24

// ── Guests: answers wait in localStorage until they make an account ─────────

const GUEST_KEY = 'calipal_program_survey'
const GUEST_SKIP_KEY = 'calipal_program_invite_skipped'

export interface GuestSurvey { answers: SurveyAnswers; prefs: PlanPrefs; at: number }

export function loadGuestSurvey(): GuestSurvey | null {
  try {
    const raw = localStorage.getItem(GUEST_KEY)
    return raw ? JSON.parse(raw) as GuestSurvey : null
  } catch { return null }
}
export function saveGuestSurvey(s: GuestSurvey) {
  try { localStorage.setItem(GUEST_KEY, JSON.stringify(s)) } catch { /* quota */ }
}
export function clearGuestSurvey() {
  try { localStorage.removeItem(GUEST_KEY) } catch { /* */ }
}
/** When this browser's guest skipped the invitation (ms), or null */
export function guestInviteSkippedAt(): number | null {
  try {
    const n = Number(localStorage.getItem(GUEST_SKIP_KEY))
    return Number.isFinite(n) && n > 0 ? n : null
  } catch { return null }
}
export const skipGuestInvite = () => { try { localStorage.setItem(GUEST_SKIP_KEY, String(Date.now())) } catch { /* */ } }

// ── Reading ──────────────────────────────────────────────────────────────────

const PR_IDS = ['push-ups', 'squats', 'pull-ups', 'dead-hang', 'plank'] as const

export async function getSurveyPRs(uid: string): Promise<PRScores> {
  const out: PRScores = {}
  try {
    for (const r of await getMyPRs(uid)) {
      if ((PR_IDS as readonly string[]).includes(r.exerciseId)) out[r.exerciseId as keyof PRScores] = r.score
    }
  } catch { /* offline: no prefill */ }
  return out
}

export const lastAssessment = (plan: ProgramPlan | undefined): ProgramAssessment | null =>
  plan?.assessments?.length ? plan.assessments[plan.assessments.length - 1] : null

// ── Writing ──────────────────────────────────────────────────────────────────

/** Fields of the basic-strength profile the survey also answers (dot paths: keeps `cardio`) */
function basicStrengthUpdate(a: SurveyAnswers): Record<string, unknown> {
  return {
    'basicStrength.level': computeLevel(a),
    'basicStrength.pushups': { type: a.pushVariant === 'incline' ? 'none' : a.pushVariant, count: a.pushVariant === 'incline' ? 0 : a.pushReps },
    'basicStrength.pullups': a.pullVariant === null || a.pullVariant === 'hang'
      ? { type: 'none', count: 0 }
      : { type: a.pullVariant, count: a.pullReps },
    'basicStrength.squats': { count: a.squats },
  }
}

/** Save the survey answers (and schedule) without touching the program */
export async function saveAssessment(uid: string, profile: UserDoc | null, answers: SurveyAnswers, prefs?: PlanPrefs): Promise<ProgramPlan> {
  const prev = profile?.programPlan
  const entry: ProgramAssessment = { answers, level: computeLevel(answers), at: Date.now() }
  const plan: ProgramPlan = {
    prefs: prefs ?? prev?.prefs ?? { time: { kind: 'sessions', days: 3, minutes: 45 }, style: 'progress', focus: [] },
    assessments: [...(prev?.assessments ?? []), entry].slice(-MAX_ASSESSMENTS),
  }
  // basicStrength may not exist yet: dot paths need the parent map, so set it whole then
  const bs = profile?.basicStrength
    ? basicStrengthUpdate(answers)
    : { basicStrength: Object.fromEntries(Object.entries(basicStrengthUpdate(answers)).map(([k, v]) => [k.replace('basicStrength.', ''), v])) }
  await updateDoc(doc(db, 'users', uid), { programPlan: plan, ...bs })
  return plan
}

/** Only the schedule / goal changed */
export async function savePrefs(uid: string, plan: ProgramPlan, prefs: PlanPrefs) {
  await updateDoc(doc(db, 'users', uid), { programPlan: { ...plan, prefs } })
}

/** Optional: also record the numbers as PRs (only better scores are kept by savePR) */
export async function saveAnswersAsPRs(user: User, a: SurveyAnswers): Promise<void> {
  const writes: [string, number][] = []
  if (a.pushVariant === 'regular' && a.pushReps > 0) writes.push(['push-ups', a.pushReps])
  if (a.squats > 0) writes.push(['squats', a.squats])
  if (a.pullVariant === 'regular' && a.pullReps > 0) writes.push(['pull-ups', a.pullReps])
  if (a.pullVariant === 'hang' && a.pullReps > 0) writes.push(['dead-hang', a.pullReps])
  if (a.plankSec) writes.push(['plank', a.plankSec])
  await Promise.all(writes.map(([id, score]) => {
    const ex = PR_EXERCISE_BY_ID.get(id)
    return ex ? savePR(user, ex, score, null).catch(() => null) : null
  }))
}

/**
 * Build the personal program from the answers, save it as the user's private
 * program and enroll in it (replacing any other active program).
 */
export async function startPersonalProgram(
  uid: string,
  answers: SurveyAnswers,
  prefs: PlanPrefs,
  lang: Lang,
  activeProgramId: string | undefined,
): Promise<string> {
  const id = personalProgramId(uid)
  const program = buildProgram(answers, prefs, { lang, id })
  const { id: _omit, ...data } = program
  void _omit
  await setDoc(doc(db, 'training_programs', id), {
    ...data,
    published: false,
    order: 0,
    personal: true,
    creatorUid: uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  })

  if (activeProgramId && activeProgramId !== id) {
    await updateDoc(doc(db, 'users', uid, 'program_enrollments', activeProgramId), { status: 'abandoned' }).catch(() => {})
  }

  const totalDays = program.weeks.reduce((s, w) => s + w.days.filter(d => !d.restDay).length, 0)
  const enrollment: Omit<ProgramEnrollment, 'programId'> = {
    programSource: 'firestore',
    programName: program.name,
    status: 'active',
    enrolledAt: serverTimestamp() as ProgramEnrollment['enrolledAt'],
    completedAt: null,
    currentWeek: 1,
    currentDay: 1,
    totalWeeks: program.weeks.length,
    totalDays,
    completedDays: 0,
    dayProgress: {},
    exerciseSwaps: {},
    daysPerWeek: daysPerWeek(program.weeks),
  }
  await setDoc(doc(db, 'users', uid, 'program_enrollments', id), enrollment)
  await updateDoc(doc(db, 'users', uid), { activeProgramId: id })
  return id
}

export async function dismissInvite(uid: string) {
  await updateDoc(doc(db, 'users', uid), { programInviteDismissedAt: Date.now() })
}

/** Load any program by id: built-in first, then Firestore */
export async function fetchFirestoreProgram(id: string) {
  const snap = await getDoc(doc(db, 'training_programs', id))
  return snap.exists() ? { id: snap.id, ...snap.data() } : null
}
