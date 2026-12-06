'use client'

import { useState } from 'react'
import Link from 'next/link'
import { ChevronDown, ChevronRight, Play, RotateCcw, Sparkles, TrendingDown, TrendingUp, Minus, Settings2, Trophy } from 'lucide-react'
import { useLanguage } from '@/lib/context/LanguageContext'
import { ALL_PROGRAMS, GOAL_PROGRAM_IDS, getProgramById, type ProgramDay, type ProgramWeek, type TrainingProgram } from '@/lib/data/training-programs'
import { diffAssessments, type PlanLevel, type SurveyAnswers } from '@/lib/programs/generate'
import type { ProgramAssessment, ProgramEnrollment } from '@/types'
import type { LoadTrainingPayload } from '../../_helpers'
import { Card, PrimaryButton, SecondaryButton, SectionLabel } from './ui'

const LEVEL_EMOJI: Record<PlanLevel, string> = { beginner: '🌱', intermediate: '🔵', advanced: '🟣' }

/** Program shape both built-in and Firestore programs share */
export type AnyProgram = Pick<TrainingProgram, 'id' | 'name' | 'description' | 'level' | 'durationWeeks' | 'focusEmoji' | 'focusLabel'> & { weeks: ProgramWeek[] }

export function trainingDays(p: { weeks: ProgramWeek[] }) {
  return p.weeks.reduce((s, w) => s + w.days.filter(d => !d.restDay).length, 0)
}

/** What the tracker needs to start one program day (with the user's exercise swaps) */
export function dayPayload(
  program: { weeks: ProgramWeek[] },
  week: number,
  day: number,
  ref?: { programId: string; programSource: 'hardcoded' | 'firestore'; swaps?: Record<string, string> },
): LoadTrainingPayload | null {
  const d = program.weeks.find(w => w.weekNumber === week)?.days[day - 1]
  if (!d) return null
  return {
    name: d.dayLabel,
    exercises: d.exercises.map((e, i) => ({
      name: ref?.swaps?.[`w${week}_d${day}_e${i}`] ?? e.name,
      sets: e.sets, repsPerSet: e.repsPerSet, metric: e.metric,
    })),
    ...(ref && { programId: ref.programId, programSource: ref.programSource, week, day }),
  }
}

function fmtExercise(e: ProgramDay['exercises'][number]) {
  return `${e.name} ${e.sets}×${e.repsPerSet}${e.metric === 'seconds' ? 's' : ''}`
}

// ── Invitation ───────────────────────────────────────────────────────────────

export function InviteCard({ onYes, onSkip }: { onYes: () => void; onSkip: () => void }) {
  const { t } = useLanguage()
  return (
    <Card accent className="flex flex-col gap-3 animate-fade-in-up">
      <div className="w-12 h-12 rounded-2xl flex items-center justify-center" style={{ backgroundColor: 'rgba(var(--accent-rgb), 0.15)' }}>
        <Sparkles size={24} className="text-brand-green" />
      </div>
      <div>
        <p className="font-black text-white text-lg leading-tight">{t('plan.invite_title')}</p>
        <p className="text-sm text-white/55 mt-1.5 leading-relaxed">{t('plan.invite_sub')}</p>
        <p className="text-[11px] text-white/35 mt-2">{t('plan.invite_time')}</p>
      </div>
      <PrimaryButton onClick={onYes}>{t('plan.invite_yes')}</PrimaryButton>
      <button onClick={onSkip} className="w-full py-2.5 text-sm font-semibold text-white/45 active:opacity-70">
        {t('plan.invite_skip')}
      </button>
    </Card>
  )
}

export function BuildCta({ onClick }: { onClick: () => void }) {
  const { t } = useLanguage()
  return (
    <button
      onClick={onClick}
      className="w-full rounded-2xl p-4 flex items-center gap-3 text-left active:scale-[0.98] transition-transform"
      style={{ backgroundColor: 'var(--app-surface)', border: '1px solid rgba(var(--accent-rgb), 0.25)' }}
    >
      <div className="w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0" style={{ backgroundColor: 'rgba(var(--accent-rgb), 0.12)' }}>
        <Sparkles size={20} className="text-brand-green" />
      </div>
      <div className="flex-1 min-w-0">
        <p className="font-black text-white text-sm">{t('plan.build_cta')}</p>
        <p className="text-[11px] text-white/40 mt-0.5">{t('plan.build_cta_sub')}</p>
      </div>
      <ChevronRight size={18} className="text-white/30" />
    </button>
  )
}

// ── Level + program preview ─────────────────────────────────────────────────

export function LevelCard({ level }: { level: PlanLevel }) {
  const { t } = useLanguage()
  return (
    <Card className="flex items-center gap-3">
      <span className="text-3xl">{LEVEL_EMOJI[level]}</span>
      <div>
        <p className="text-[11px] font-bold text-white/40 uppercase tracking-widest">{t('plan.your_level')}</p>
        <p className="font-black text-white text-lg leading-tight">{t(`plan.level_${level}`)}</p>
        <p className="text-xs text-white/50 mt-1 leading-snug">{t(`plan.level_${level}_sub`)}</p>
      </div>
    </Card>
  )
}

/** Week 1 days, each expandable, with an optional Start per day */
export function WeekPreview({ week, onStartDay }: { week: ProgramWeek; onStartDay?: (day: number) => void }) {
  const { t } = useLanguage()
  const [open, setOpen] = useState<number | null>(0)
  return (
    <div className="flex flex-col gap-2">
      {week.days.map((d, i) => (
        <div key={i} className="rounded-xl overflow-hidden" style={{ backgroundColor: 'rgba(255,255,255,0.04)' }}>
          <button onClick={() => setOpen(open === i ? null : i)} className="w-full px-3.5 py-3 flex items-center gap-2 text-left">
            <span className="flex-1 text-sm font-bold text-white truncate">{d.dayLabel}</span>
            <span className="text-[11px] text-white/35">{d.exercises.length}</span>
            <ChevronDown size={15} className={`text-white/35 transition-transform ${open === i ? 'rotate-180' : ''}`} />
          </button>
          {open === i && (
            <div className="px-3.5 pb-3 flex flex-col gap-1.5">
              {d.exercises.map((e, j) => (
                <div key={j}>
                  <p className="text-xs text-white/75">{fmtExercise(e)}</p>
                  {e.notes && <p className="text-[10px] text-white/35 leading-snug">{e.notes}</p>}
                </div>
              ))}
              {onStartDay && (
                <button
                  onClick={() => onStartDay(i + 1)}
                  className="mt-2 h-10 rounded-xl text-xs font-black text-black flex items-center justify-center gap-1.5 active:scale-[0.97] transition-transform"
                  style={{ backgroundColor: 'var(--accent)' }}
                >
                  <Play size={13} className="fill-black" /> {t('plan.start_day')}
                </button>
              )}
            </div>
          )}
        </div>
      ))}
    </div>
  )
}

// ── Results (after the survey, before starting) ─────────────────────────────

export function ResultsView({
  program, isGuest, busy, error, recommendedIds, completedBanner,
  onStart, onStartGuestDay, onRedo, onChangePrefs, onRetest,
}: {
  program: TrainingProgram
  isGuest: boolean
  busy: boolean
  error: string | null
  recommendedIds: string[]
  completedBanner: boolean
  onStart: () => void
  onStartGuestDay: (day: number) => void
  onRedo: () => void
  onChangePrefs: () => void
  onRetest: () => void
}) {
  const { t } = useLanguage()
  const days = trainingDays(program)
  return (
    <div className="flex flex-col gap-3 animate-fade-in-up">
      {completedBanner && (
        <Card accent className="flex flex-col gap-3">
          <div className="flex items-center gap-3">
            <Trophy size={22} className="text-amber-400 flex-shrink-0" />
            <p className="text-sm font-bold text-white leading-snug">{t('plan.all_done')}</p>
          </div>
          <PrimaryButton onClick={onRetest}>{t('plan.retest')}</PrimaryButton>
        </Card>
      )}

      <LevelCard level={program.level} />

      <Card accent>
        <p className="text-[11px] font-bold text-white/40 uppercase tracking-widest">{isGuest ? t('plan.guest_week') : t('plan.your_program')}</p>
        <div className="flex items-center gap-3 mt-2">
          <span className="text-3xl">{program.focusEmoji}</span>
          <div className="min-w-0">
            <p className="font-black text-white">{program.focusLabel}</p>
            {!isGuest && <p className="text-xs text-white/45">{t('plan.weeks_days', { w: program.weeks.length, d: days })}</p>}
          </div>
        </div>
        <p className="text-xs text-white/50 mt-3 leading-relaxed">{program.description}</p>
        <div className="mt-4">
          <SectionLabel>{t('plan.preview_week')}</SectionLabel>
          <WeekPreview week={program.weeks[0]} onStartDay={isGuest ? onStartGuestDay : undefined} />
        </div>
        {!isGuest && (
          <div className="mt-4">
            {error && <p className="text-xs text-red-400 text-center mb-2">{error}</p>}
            <PrimaryButton onClick={onStart} disabled={busy}>
              <Play size={16} className="fill-black" /> {busy ? '…' : t('plan.start_program')}
            </PrimaryButton>
          </div>
        )}
      </Card>

      {isGuest && (
        <Card className="flex flex-col gap-3" accent>
          <p className="font-black text-white text-base">{t('plan.guest_title')}</p>
          <p className="text-sm text-white/55 leading-relaxed">{t('plan.guest_sub')}</p>
          <Link href="/register" className="w-full h-12 rounded-2xl font-black text-sm text-black flex items-center justify-center" style={{ backgroundColor: 'var(--accent)' }}>
            {t('plan.guest_register')}
          </Link>
          <Link href="/login" className="w-full h-11 rounded-2xl font-bold text-sm text-white flex items-center justify-center" style={{ backgroundColor: 'rgba(255,255,255,0.06)' }}>
            {t('plan.guest_login')}
          </Link>
        </Card>
      )}

      {recommendedIds.length > 0 && (
        <>
          <SectionLabel>{t('plan.recommended')}</SectionLabel>
          {recommendedIds.map(id => {
            const p = getProgramById(id)
            return p ? <ProgramRow key={id} program={p} highlight /> : null
          })}
        </>
      )}

      <div className="grid grid-cols-2 gap-2">
        <SecondaryButton onClick={onRedo}><RotateCcw size={14} /> {t('plan.redo_survey')}</SecondaryButton>
        <SecondaryButton onClick={onChangePrefs}><Settings2 size={14} /> {t('plan.change_plan')}</SecondaryButton>
      </div>
    </div>
  )
}

// ── Dashboard (a program is running) ────────────────────────────────────────

export function ActiveProgramCard({
  enrollment, program, next, onStartNext,
}: {
  enrollment: ProgramEnrollment
  program: AnyProgram | null
  next: { week: number; day: number } | null
  onStartNext: () => void
}) {
  const { t } = useLanguage()
  const pct = enrollment.totalDays ? Math.round((enrollment.completedDays / enrollment.totalDays) * 100) : 0
  const nextDay = next && program ? program.weeks.find(w => w.weekNumber === next.week)?.days[next.day - 1] : null
  return (
    <Card accent>
      <p className="text-[11px] font-bold text-white/40 uppercase tracking-widest">{t('plan.active')}</p>
      <div className="flex items-center gap-3 mt-2">
        <span className="text-3xl">{program?.focusEmoji ?? '📋'}</span>
        <div className="flex-1 min-w-0">
          <p className="font-black text-white truncate">{program?.name ?? enrollment.programName}</p>
          <p className="text-xs text-white/45">
            {next ? t('plan.week_of', { w: next.week, n: enrollment.totalWeeks }) : ''}
            {next ? ' · ' : ''}{t('plan.days_done', { d: enrollment.completedDays, n: enrollment.totalDays })}
          </p>
        </div>
        <span className="text-lg font-black text-brand-green">{pct}%</span>
      </div>
      <div className="h-2 rounded-full bg-white/8 overflow-hidden mt-3">
        <div className="h-full rounded-full transition-all duration-500" style={{ width: `${pct}%`, backgroundColor: 'var(--accent)' }} />
      </div>

      {nextDay && (
        <div className="mt-4 rounded-xl p-3" style={{ backgroundColor: 'rgba(255,255,255,0.04)' }}>
          <p className="text-[10px] font-bold text-white/40 uppercase tracking-widest">{t('plan.next_up')}</p>
          <p className="text-sm font-bold text-white mt-1">{nextDay.dayLabel}</p>
          <p className="text-[11px] text-white/45 mt-1 leading-snug">{nextDay.exercises.map(fmtExercise).join(' · ')}</p>
        </div>
      )}

      <div className="mt-4 flex flex-col gap-2">
        {nextDay && (
          <PrimaryButton onClick={onStartNext}>
            <Play size={16} className="fill-black" /> {t('plan.start_today')}
          </PrimaryButton>
        )}
        <Link
          href={`/training/programs/${enrollment.programId}`}
          className="w-full h-11 rounded-2xl font-bold text-sm text-white/70 flex items-center justify-center gap-1"
          style={{ backgroundColor: 'rgba(255,255,255,0.05)' }}
        >
          {t('plan.view_program')} <ChevronRight size={15} />
        </Link>
      </div>
    </Card>
  )
}

function useVariantLabel() {
  const { t } = useLanguage()
  return (key: 'push' | 'pull', variant: string, value: number) =>
    variant === 'hang' ? `${value}s ${t('plan.v_hang')}` : `${value} ${t(`plan.v_${variant}`)}`
}

const TrendIcon = ({ trend }: { trend: -1 | 0 | 1 }) =>
  trend > 0 ? <TrendingUp size={15} className="text-brand-green" />
    : trend < 0 ? <TrendingDown size={15} className="text-red-400" />
      : <Minus size={15} className="text-white/30" />

/** Starting point vs latest test, with the retest button */
export function ProgressCard({
  assessments, retestDue, daysToRetest, onRetest,
}: {
  assessments: ProgramAssessment[]
  retestDue: boolean
  daysToRetest: number
  onRetest: () => void
}) {
  const { t, lang } = useLanguage()
  const label = useVariantLabel()
  if (assessments.length === 0) return null
  const first = assessments[0]
  const last = assessments[assessments.length - 1]
  const hasHistory = assessments.length > 1
  const rows = diffAssessments(first.answers, last.answers, label)
  const date = new Date(first.at).toLocaleDateString(lang === 'RO' ? 'ro-RO' : 'en-GB', { day: 'numeric', month: 'short' })

  return (
    <Card>
      <div className="flex items-baseline justify-between mb-3">
        <p className="font-black text-white text-sm">{hasHistory ? t('plan.progress') : t('plan.start_point')}</p>
        {hasHistory && <p className="text-[11px] text-white/35">{t('plan.since', { date })}</p>}
      </div>
      <div className="flex flex-col gap-2">
        {rows.map(r => (
          <div key={r.key} className="flex items-center gap-2">
            <span className="text-xs text-white/50 w-24 flex-shrink-0">{t(`plan.metric_${r.key}`)}</span>
            {hasHistory ? (
              <>
                <span className="text-xs text-white/35 truncate">{r.before}</span>
                <ChevronRight size={12} className="text-white/20 flex-shrink-0" />
                <span className="text-xs font-bold text-white truncate flex-1">{r.after}</span>
                {r.levelUp && <span className="text-[10px] font-black text-amber-400 flex-shrink-0">{t('plan.level_up')}</span>}
                <TrendIcon trend={r.trend} />
              </>
            ) : (
              <span className="text-xs font-bold text-white">{r.after}</span>
            )}
          </div>
        ))}
      </div>
      <p className={`text-[11px] mt-4 mb-2 ${retestDue ? 'text-brand-green font-bold' : 'text-white/35'}`}>
        {retestDue ? t('plan.retest_due') : t('plan.retest_in', { n: daysToRetest })}
      </p>
      {retestDue
        ? <PrimaryButton onClick={onRetest}><RotateCcw size={15} /> {t('plan.retest')}</PrimaryButton>
        : <SecondaryButton onClick={onRetest}><RotateCcw size={14} /> {t('plan.retest')}</SecondaryButton>}
    </Card>
  )
}

// ── After a retest ───────────────────────────────────────────────────────────

export function CompareView({
  before, after, busy, error, onRebuild, onKeep,
}: {
  before: SurveyAnswers
  after: SurveyAnswers
  busy: boolean
  error: string | null
  onRebuild: () => void
  onKeep: () => void
}) {
  const { t } = useLanguage()
  const label = useVariantLabel()
  const rows = diffAssessments(before, after, label)
  const improved = rows.some(r => r.trend > 0)
  return (
    <div className="flex flex-col gap-3 animate-fade-in-up">
      <Card accent>
        <p className="font-black text-white text-lg">{improved ? `${t('plan.compare_title')} 🎉` : t('plan.progress')}</p>
        {!improved && <p className="text-xs text-white/50 mt-1">{t('plan.compare_same')}</p>}
        <div className="flex flex-col gap-3 mt-4">
          {rows.map(r => (
            <div key={r.key} className="flex items-center gap-2">
              <span className="text-sm text-white/55 w-24 flex-shrink-0">{t(`plan.metric_${r.key}`)}</span>
              <span className="text-sm text-white/35 truncate">{r.before}</span>
              <ChevronRight size={13} className="text-white/20 flex-shrink-0" />
              <span className="text-sm font-black text-white truncate flex-1">{r.after}</span>
              {r.levelUp && <span className="text-[10px] font-black text-amber-400">{t('plan.level_up')}</span>}
              <TrendIcon trend={r.trend} />
            </div>
          ))}
        </div>
      </Card>
      {error && <p className="text-xs text-red-400 text-center">{error}</p>}
      <PrimaryButton onClick={onRebuild} disabled={busy}>{busy ? '…' : t('plan.rebuild_new')}</PrimaryButton>
      <p className="text-[11px] text-white/35 text-center -mt-1">{t('plan.rebuild_new_sub')}</p>
      <SecondaryButton onClick={onKeep}>{t('plan.keep_current')}</SecondaryButton>
    </div>
  )
}

// ── Library ─────────────────────────────────────────────────────────────────

function ProgramRow({ program, highlight }: { program: TrainingProgram; highlight?: boolean }) {
  const { t } = useLanguage()
  return (
    <Link
      href={`/training/programs/${program.id}`}
      className="w-full rounded-2xl p-3.5 flex items-center gap-3 active:scale-[0.98] transition-transform"
      style={{ backgroundColor: 'var(--app-surface)', border: highlight ? '1px solid rgba(var(--accent-rgb), 0.3)' : '1px solid transparent' }}
    >
      <span className="text-2xl w-9 text-center flex-shrink-0">{program.focusEmoji}</span>
      <div className="flex-1 min-w-0">
        <p className="font-bold text-white text-sm truncate">{program.name}</p>
        <p className="text-[11px] text-white/40 mt-0.5 truncate">
          {program.focusLabel} · {t('plan.weeks_days', { w: program.durationWeeks, d: trainingDays(program) })}
        </p>
      </div>
      <ChevronRight size={16} className="text-white/25 flex-shrink-0" />
    </Link>
  )
}

export function ProgramLibrary({ recommendedIds = [] }: { recommendedIds?: string[] }) {
  const { t } = useLanguage()
  const goals = GOAL_PROGRAM_IDS.map(getProgramById).filter((p): p is TrainingProgram => !!p)
  const byLevel = (['beginner', 'intermediate', 'advanced'] as const).map(level => ({
    level,
    programs: ALL_PROGRAMS.filter(p => p.level === level && !GOAL_PROGRAM_IDS.includes(p.id)),
  })).filter(g => g.programs.length > 0)

  return (
    <div className="flex flex-col gap-2 mt-2">
      <p className="font-black text-white text-base mt-2">{t('plan.library')}</p>
      {byLevel.map(g => (
        <div key={g.level} className="flex flex-col gap-2">
          <SectionLabel>{LEVEL_EMOJI[g.level]} {t(`plan.level_${g.level}`)}</SectionLabel>
          {g.programs.map(p => <ProgramRow key={p.id} program={p} highlight={recommendedIds.includes(p.id)} />)}
        </div>
      ))}
      <SectionLabel>🎯 {t('plan.lib_goals')}</SectionLabel>
      {goals.map(p => <ProgramRow key={p.id} program={p} highlight={recommendedIds.includes(p.id)} />)}
      <Link href="/training/programs" className="text-center text-sm font-bold text-brand-green py-3">
        {t('plan.lib_all')} →
      </Link>
    </div>
  )
}
