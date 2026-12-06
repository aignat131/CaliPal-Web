'use client'

import { useEffect, useMemo, useState } from 'react'
import type { User } from 'firebase/auth'
import { useLanguage } from '@/lib/context/LanguageContext'
import { useProgramEnrollment } from '@/lib/hooks/useProgramEnrollment'
import { getProgramById } from '@/lib/data/training-programs'
import { buildProgram, recommendProgramIds, type PlanPrefs, type SurveyAnswers } from '@/lib/programs/generate'
import { EMPTY_DRAFT, prefillDraft, type DraftKey, type PrefillSource, type SurveyDraft } from '@/lib/programs/prefill'
import { nextProgramDay } from '@/lib/programs/progress'
import { isNewUser, shouldShowInvite, useProgramInvite } from '@/lib/programs/invite'
import {
  clearGuestSurvey, dismissInvite, fetchFirestoreProgram, getSurveyPRs, guestInviteSkippedAt, isPersonalProgram,
  lastAssessment, loadGuestSurvey, personalProgramId, saveAnswersAsPRs, saveAssessment, saveGuestSurvey, savePrefs,
  skipGuestInvite, startPersonalProgram, type GuestSurvey,
} from '@/lib/programs/api'
import type { UserDoc } from '@/types'
import type { LoadTrainingPayload } from '../../_helpers'
import { Survey, type SurveyMode, type SurveyResult } from './Survey'
import {
  ActiveProgramCard, BuildCta, CompareView, InviteCard, ProgramLibrary, ProgressCard, ResultsView, dayPayload,
  type AnyProgram,
} from './views'

const RETEST_DAYS = 28
const DAY_MS = 86_400_000

type Overlay =
  | { kind: 'survey'; mode: SurveyMode; draft: SurveyDraft; sources: Partial<Record<DraftKey, PrefillSource>> }
  | { kind: 'compare'; before: SurveyAnswers; after: SurveyAnswers }
  /** Show the results right after the survey, even if another program is running */
  | { kind: 'results' }
  | null

export function ProgramTab({
  user, profile, profileLoaded, onStartDay,
}: {
  user: User | null
  profile: UserDoc | null
  profileLoaded: boolean
  onStartDay: (payload: LoadTrainingPayload) => void
}) {
  const { t, lang } = useLanguage()
  const { enrollments, activeEnrollment, loading: enrollLoading } = useProgramEnrollment()

  const [guest, setGuest] = useState<GuestSurvey | null>(null)
  const [guestSkippedAt, setGuestSkippedAt] = useState<number | null>(null)
  const invite = useProgramInvite()
  const [overlay, setOverlay] = useState<Overlay>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [activeProgram, setActiveProgram] = useState<AnyProgram | null>(null)
  // Optimistic: hide the invitation as soon as it's skipped
  const [skippedNow, setSkippedNow] = useState(false)

  useEffect(() => {
    setGuest(loadGuestSurvey())
    setGuestSkippedAt(guestInviteSkippedAt())
  }, [user])

  // Load the running program's days (built-in, or Firestore incl. the personal one)
  const activeId = activeEnrollment?.programId
  useEffect(() => {
    if (!activeId) { setActiveProgram(null); return }
    const builtIn = getProgramById(activeId)
    if (builtIn) { setActiveProgram(builtIn); return }
    let cancelled = false
    fetchFirestoreProgram(activeId)
      .then(p => { if (!cancelled) setActiveProgram(p as AnyProgram | null) })
      .catch(() => { if (!cancelled) setActiveProgram(null) })
    return () => { cancelled = true }
  }, [activeId, activeEnrollment?.enrolledAt])

  const plan = profile?.programPlan
  const last = lastAssessment(plan)
  // Logged in: their saved answers; else answers a guest left in this browser
  const answers: SurveyAnswers | null = last?.answers ?? guest?.answers ?? null
  const prefs: PlanPrefs | null = plan?.prefs ?? guest?.prefs ?? null

  const preview = useMemo(
    () => (answers && prefs ? buildProgram(answers, prefs, { lang, weeks: user ? 4 : 1 }) : null),
    [answers, prefs, lang, user],
  )
  const recommendedIds = useMemo(() => (answers && prefs ? recommendProgramIds(answers, prefs) : []), [answers, prefs])

  const personalDone = !!user && enrollments.some(e => e.programId === personalProgramId(user.uid) && e.status === 'completed')

  // ── Survey ────────────────────────────────────────────────────────────────

  async function openSurvey(mode: SurveyMode) {
    setError(null)
    if (mode === 'prefs') {
      setOverlay({ kind: 'survey', mode, draft: EMPTY_DRAFT, sources: {} })
      return
    }
    // Retest: start from the last test; first time: PRs and profile first
    const prs = user && mode === 'full' ? await getSurveyPRs(user.uid) : {}
    const { draft, sources } = prefillDraft(prs, answers, profile?.basicStrength)
    setOverlay({ kind: 'survey', mode, draft, sources })
  }

  async function handleSurveyDone(r: SurveyResult) {
    if (!overlay || overlay.kind !== 'survey') return
    const mode = overlay.mode
    setError(null)

    // Guests (or a new account still holding a guest's answers): keep it in this browser
    if (!user || (!plan && !r.answers)) {
      const a = r.answers ?? answers
      const pr = r.prefs ?? prefs
      if (!a || !pr) { setOverlay(null); return }
      const g: GuestSurvey = { answers: a, prefs: pr, at: Date.now() }
      saveGuestSurvey(g)
      setGuest(g)
      setOverlay(user ? { kind: 'results' } : null)
      return
    }

    setBusy(true)
    try {
      if (mode === 'prefs' && plan && r.prefs) {
        await savePrefs(user.uid, plan, r.prefs)
        setOverlay({ kind: 'results' })
      } else if (r.answers) {
        const before = answers
        await saveAssessment(user.uid, profile, r.answers, r.prefs ?? undefined)
        if (r.savePRs) saveAnswersAsPRs(user, r.answers)
        clearGuestSurvey()
        setGuest(null)
        setOverlay(mode === 'retest' && before ? { kind: 'compare', before, after: r.answers } : { kind: 'results' })
      }
    } catch (e) {
      console.error(e)
      setError(t('plan.error'))
    } finally {
      setBusy(false)
    }
  }

  // ── Starting ──────────────────────────────────────────────────────────────

  async function startProgram() {
    if (!user || !answers || !prefs) return
    const other = activeEnrollment && activeEnrollment.programId !== personalProgramId(user.uid) ? activeEnrollment : null
    if (other && !confirm(t('plan.replace_confirm', { name: other.programName }))) return
    setBusy(true)
    setError(null)
    try {
      // A guest who just signed up: their answers aren't saved on the profile yet
      if (!last) await saveAssessment(user.uid, profile, answers, prefs)
      await startPersonalProgram(user.uid, answers, prefs, lang, activeEnrollment?.programId)
      clearGuestSurvey()
      setGuest(null)
      setOverlay(null)
    } catch (e) {
      console.error(e)
      setError(t('plan.error'))
    } finally {
      setBusy(false)
    }
  }

  async function rebuildAfterRetest() {
    if (!user || !overlay || overlay.kind !== 'compare' || !prefs) return
    setBusy(true)
    setError(null)
    try {
      await startPersonalProgram(user.uid, overlay.after, prefs, lang, activeEnrollment?.programId)
      setOverlay(null)
    } catch (e) {
      console.error(e)
      setError(t('plan.error'))
    } finally {
      setBusy(false)
    }
  }

  function skipInvite() {
    setSkippedNow(true)
    if (user) dismissInvite(user.uid).catch(() => {})
    else { skipGuestInvite(); setGuestSkippedAt(Date.now()) }
  }

  // The big invitation: new users right away, everyone else once an admin sent it (Admin → Programe)
  const skippedAt = user ? (profile?.programInviteDismissedAt ?? null) : guestSkippedAt
  // Guests are new visitors; accounts count as new for their first days
  const isNew = !user || isNewUser(profile?.createdAt?.toMillis?.() ?? null)
  const showInvite = !skippedNow && shouldShowInvite(invite.sentAt, skippedAt, isNew)

  // ── Render ────────────────────────────────────────────────────────────────

  if (user && (!profileLoaded || enrollLoading)) {
    return (
      <div className="flex flex-col gap-3">
        <div className="h-40 rounded-2xl animate-pulse" style={{ backgroundColor: 'var(--app-surface)' }} />
        <div className="h-24 rounded-2xl animate-pulse" style={{ backgroundColor: 'var(--app-surface)' }} />
      </div>
    )
  }

  if (overlay?.kind === 'survey') {
    return (
      <Survey
        mode={overlay.mode}
        initialDraft={overlay.draft}
        sources={overlay.sources}
        initialPrefs={prefs}
        canSavePRs={!!user}
        busy={busy}
        error={error}
        onCancel={() => { setOverlay(null); setError(null) }}
        onDone={handleSurveyDone}
      />
    )
  }

  if (overlay?.kind === 'compare') {
    return (
      <CompareView
        before={overlay.before}
        after={overlay.after}
        busy={busy}
        error={error}
        onRebuild={rebuildAfterRetest}
        onKeep={() => setOverlay(null)}
      />
    )
  }

  const showResults = preview && (overlay?.kind === 'results' || !activeEnrollment)

  if (showResults) {
    return (
      <div className="flex flex-col gap-3">
        <ResultsView
          program={preview}
          isGuest={!user}
          busy={busy}
          error={error}
          recommendedIds={recommendedIds}
          completedBanner={personalDone && !activeEnrollment && overlay?.kind !== 'results'}
          onStart={startProgram}
          onStartGuestDay={day => { const p = dayPayload(preview, 1, day); if (p) onStartDay(p) }}
          onRedo={() => openSurvey('full')}
          onChangePrefs={() => openSurvey('prefs')}
          onRetest={() => openSurvey('retest')}
        />
        {overlay?.kind === 'results' && activeEnrollment && (
          <button onClick={() => setOverlay(null)} className="text-sm font-semibold text-white/45 py-2">{t('plan.back')}</button>
        )}
        <ProgramLibrary recommendedIds={recommendedIds} />
      </div>
    )
  }

  if (activeEnrollment) {
    const next = activeProgram ? nextProgramDay(activeProgram.weeks, activeEnrollment.dayProgress) : null
    const lastAt = last?.at ?? 0
    const daysSince = Math.floor((Date.now() - lastAt) / DAY_MS)
    const personal = isPersonalProgram(activeEnrollment.programId)
    return (
      <div className="flex flex-col gap-3 animate-fade-in-up">
        <ActiveProgramCard
          enrollment={activeEnrollment}
          program={activeProgram}
          next={next}
          onStartNext={() => {
            if (!activeProgram || !next) return
            const p = dayPayload(activeProgram, next.week, next.day, {
              programId: activeEnrollment.programId,
              programSource: activeEnrollment.programSource,
              swaps: activeEnrollment.exerciseSwaps,
            })
            if (p) onStartDay(p)
          }}
        />
        {plan && plan.assessments.length > 0 ? (
          <ProgressCard
            assessments={plan.assessments}
            retestDue={daysSince >= RETEST_DAYS}
            daysToRetest={Math.max(1, RETEST_DAYS - daysSince)}
            onRetest={() => openSurvey('retest')}
          />
        ) : showInvite ? (
          <InviteCard onYes={() => openSurvey('full')} onSkip={skipInvite} />
        ) : (
          <BuildCta onClick={() => openSurvey('full')} />
        )}
        {plan && !personal && <BuildCta onClick={() => setOverlay({ kind: 'results' })} />}
        {plan && personal && (
          <button onClick={() => openSurvey('prefs')} className="text-sm font-semibold text-white/45 py-2">{t('plan.change_plan')}</button>
        )}
        <ProgramLibrary recommendedIds={recommendedIds} />
      </div>
    )
  }

  // Nothing answered yet: the invitation once it's sent, otherwise a smaller button
  return (
    <div className="flex flex-col gap-3">
      {showInvite
        ? <InviteCard onYes={() => openSurvey('full')} onSkip={skipInvite} />
        : <BuildCta onClick={() => openSurvey('full')} />}
      <ProgramLibrary />
    </div>
  )
}
