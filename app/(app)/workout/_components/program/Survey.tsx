'use client'

import { useState } from 'react'
import { ArrowLeft, X } from 'lucide-react'
import { useT } from '@/lib/context/LanguageContext'
import type { Focus, GoalStyle, PlanPrefs, SurveyAnswers, TimePlan } from '@/lib/programs/generate'
import { draftToAnswers, resolvePull, resolvePush, type DraftKey, type PrefillSource, type SurveyDraft } from '@/lib/programs/prefill'
import { Chip, ChoiceCard, NumField, PrimaryButton, Toggle } from './ui'

type Step = 'push' | 'legs' | 'pull' | 'core' | 'time' | 'goal'

/** full = first survey · retest = only the numbers · prefs = only time & goal */
export type SurveyMode = 'full' | 'retest' | 'prefs'

const STEPS: Record<SurveyMode, Step[]> = {
  full: ['push', 'legs', 'pull', 'core', 'time', 'goal'],
  retest: ['push', 'legs', 'pull', 'core'],
  prefs: ['time', 'goal'],
}

const FOCUS: Focus[] = ['first-push-up', 'first-pull-up', 'muscle-up', 'core', 'strength']
const DEFAULT_PREFS: PlanPrefs = { time: { kind: 'sessions', days: 3, minutes: 45 }, style: 'progress', focus: [] }

export interface SurveyResult {
  answers: SurveyAnswers | null
  prefs: PlanPrefs | null
  savePRs: boolean
}

export function Survey({
  mode, initialDraft, sources, initialPrefs, canSavePRs, busy, error, onCancel, onDone,
}: {
  mode: SurveyMode
  initialDraft: SurveyDraft
  sources: Partial<Record<DraftKey, PrefillSource>>
  initialPrefs: PlanPrefs | null
  canSavePRs: boolean
  busy: boolean
  error: string | null
  onCancel: () => void
  onDone: (r: SurveyResult) => void
}) {
  const t = useT()
  const steps = STEPS[mode]
  const [i, setI] = useState(0)
  const [draft, setDraft] = useState<SurveyDraft>(initialDraft)
  const [prefs, setPrefs] = useState<PlanPrefs>(initialPrefs ?? DEFAULT_PREFS)
  const [savePRs, setSavePRs] = useState(false)
  // Prefill tags disappear once the user edits that box
  const [touched, setTouched] = useState<Set<DraftKey>>(new Set())

  const step = steps[i]
  const isLast = i === steps.length - 1
  const hasPrefill = Object.keys(sources).length > 0

  const set = (k: DraftKey) => (v: string) => {
    setDraft(d => ({ ...d, [k]: v }))
    setTouched(s => new Set(s).add(k))
  }
  const tag = (k: DraftKey) => {
    const s = touched.has(k) ? undefined : sources[k]
    return s === 'pr' ? t('plan.from_pr') : s === 'last' ? t('plan.from_last') : s === 'profile' ? t('plan.from_profile') : undefined
  }

  const canNext = (() => {
    switch (step) {
      case 'push': return !('missing' in resolvePush(draft))
      case 'legs': return draft.squats !== ''
      case 'pull': return !('missing' in resolvePull(draft))
      default: return true
    }
  })()

  function next() {
    if (!canNext || busy) return
    if (!isLast) { setI(i + 1); return }
    onDone({
      answers: mode === 'prefs' ? null : draftToAnswers(draft),
      // A goal only shapes "real progress" plans
      prefs: mode === 'retest' ? null : prefs.style === 'simple' ? { ...prefs, focus: [] } : prefs,
      savePRs: canSavePRs && savePRs,
    })
  }

  const setTime = (time: TimePlan) => setPrefs(p => ({ ...p, time }))
  const setStyle = (style: GoalStyle) => setPrefs(p => ({ ...p, style }))
  const toggleFocus = (f: Focus) => setPrefs(p => ({ ...p, focus: p.focus.includes(f) ? p.focus.filter(x => x !== f) : [...p.focus, f] }))

  const doneLabel = mode === 'retest' ? t('plan.see_results') : t('plan.build')

  return (
    <div className="flex flex-col gap-3 pb-4">
      {/* Header: back / progress / close */}
      <div className="flex items-center gap-3">
        <button
          onClick={() => (i === 0 ? onCancel() : setI(i - 1))}
          aria-label={t('plan.back')}
          className="w-9 h-9 rounded-full flex items-center justify-center flex-shrink-0"
          style={{ backgroundColor: 'var(--app-surface)' }}
        >
          <ArrowLeft size={17} className="text-white/70" />
        </button>
        <div className="flex-1">
          <p className="text-[11px] font-bold text-white/40 mb-1">
            {mode === 'retest' ? `${t('plan.retest_title')} · ` : ''}{t('plan.step', { n: i + 1, total: steps.length })}
          </p>
          <div className="h-1.5 rounded-full bg-white/8 overflow-hidden">
            <div className="h-full rounded-full transition-all duration-300" style={{ width: `${((i + 1) / steps.length) * 100}%`, backgroundColor: 'var(--accent)' }} />
          </div>
        </div>
        <button
          onClick={onCancel}
          aria-label={t('plan.close')}
          className="w-9 h-9 rounded-full flex items-center justify-center flex-shrink-0"
          style={{ backgroundColor: 'var(--app-surface)' }}
        >
          <X size={16} className="text-white/60" />
        </button>
      </div>

      {i === 0 && hasPrefill && mode !== 'prefs' && (
        <p className="text-xs text-white/45 px-1">{t('plan.prefill_hint')}</p>
      )}

      {/* ── Push ── */}
      {step === 'push' && (
        <>
          <p className="text-xs text-white/40 px-1">{t('plan.one_set')}</p>
          <NumField label={t('plan.q_push')} value={draft.pushRegular} onChange={set('pushRegular')} unit={t('plan.reps')} tag={tag('pushRegular')} />
          {draft.pushRegular === '0' && (
            <NumField label={t('plan.q_push_knee')} value={draft.pushKnee} onChange={set('pushKnee')} unit={t('plan.reps')} tag={tag('pushKnee')} />
          )}
          {draft.pushRegular === '0' && draft.pushKnee === '0' && (
            <NumField label={t('plan.q_push_incline')} value={draft.pushIncline} onChange={set('pushIncline')} unit={t('plan.reps')} tag={tag('pushIncline')} />
          )}
        </>
      )}

      {/* ── Legs ── */}
      {step === 'legs' && (
        <>
          <p className="text-xs text-white/40 px-1">{t('plan.one_set')}</p>
          <NumField label={t('plan.q_squats')} value={draft.squats} onChange={set('squats')} unit={t('plan.reps')} tag={tag('squats')} step={5} />
        </>
      )}

      {/* ── Pull ── */}
      {step === 'pull' && (
        <>
          <Toggle
            checked={!draft.hasBar}
            onChange={v => setDraft(d => ({ ...d, hasBar: !v }))}
            title={t('plan.no_bar')}
            sub={t('plan.no_bar_sub')}
          />
          {draft.hasBar && (
            <>
              <NumField label={t('plan.q_pull')} value={draft.pullRegular} onChange={set('pullRegular')} unit={t('plan.reps')} tag={tag('pullRegular')} />
              {draft.pullRegular === '0' && (
                <NumField label={t('plan.q_pull_aus')} value={draft.pullAustralian} onChange={set('pullAustralian')} unit={t('plan.reps')} tag={tag('pullAustralian')} />
              )}
              {draft.pullRegular === '0' && draft.pullAustralian === '0' && (
                <NumField label={t('plan.q_pull_hang')} value={draft.pullHang} onChange={set('pullHang')} unit={t('plan.sec')} tag={tag('pullHang')} step={5} />
              )}
            </>
          )}
        </>
      )}

      {/* ── Core (optional) ── */}
      {step === 'core' && (
        <>
          <p className="text-xs text-white/40 px-1">{t('plan.optional')}</p>
          <NumField label={t('plan.q_plank')} value={draft.plank} onChange={set('plank')} unit={t('plan.sec')} tag={tag('plank')} step={5} max={3600} />
          {canSavePRs && (
            <Toggle checked={savePRs} onChange={setSavePRs} title={t('plan.save_prs')} sub={t('plan.save_prs_sub')} />
          )}
        </>
      )}

      {/* ── Time ── */}
      {step === 'time' && (
        <>
          <p className="font-black text-white text-lg px-1">{t('plan.q_time')}</p>
          <ChoiceCard
            selected={prefs.time.kind === 'daily'}
            onClick={() => prefs.time.kind !== 'daily' && setTime({ kind: 'daily', minutes: 10 })}
            icon="⏱️"
            title={t('plan.time_daily')}
            sub={t('plan.time_daily_ex')}
          />
          <ChoiceCard
            selected={prefs.time.kind === 'sessions'}
            onClick={() => prefs.time.kind !== 'sessions' && setTime({ kind: 'sessions', days: 3, minutes: 45 })}
            icon="🏋️"
            title={t('plan.time_sessions')}
            sub={t('plan.time_sessions_ex')}
          />
          <div className="rounded-2xl p-4 flex flex-col gap-3" style={{ backgroundColor: 'var(--app-surface)' }}>
            {prefs.time.kind === 'daily' ? (
              <>
                <p className="text-xs font-bold text-white/50">{t('plan.minutes_day')}</p>
                <div className="flex gap-2 flex-wrap">
                  {([10, 15, 20] as const).map(m => (
                    <Chip key={m} selected={prefs.time.minutes === m} onClick={() => setTime({ kind: 'daily', minutes: m })}>{m} {t('plan.min')}</Chip>
                  ))}
                </div>
              </>
            ) : (
              <>
                <p className="text-xs font-bold text-white/50">{t('plan.days_week')}</p>
                <div className="flex gap-2 flex-wrap">
                  {([2, 3, 4, 5] as const).map(d => (
                    <Chip key={d} selected={prefs.time.kind === 'sessions' && prefs.time.days === d}
                      onClick={() => prefs.time.kind === 'sessions' && setTime({ ...prefs.time, days: d })}>
                      {t('plan.days_n', { n: d })}
                    </Chip>
                  ))}
                </div>
                <p className="text-xs font-bold text-white/50 mt-1">{t('plan.session_len')}</p>
                <div className="flex gap-2 flex-wrap">
                  {([30, 45, 60, 90] as const).map(m => (
                    <Chip key={m} selected={prefs.time.minutes === m}
                      onClick={() => prefs.time.kind === 'sessions' && setTime({ ...prefs.time, minutes: m })}>
                      {m === 90 ? '1h30' : `${m} ${t('plan.min')}`}
                    </Chip>
                  ))}
                </div>
              </>
            )}
          </div>
        </>
      )}

      {/* ── Goal ── */}
      {step === 'goal' && (
        <>
          <p className="font-black text-white text-lg px-1">{t('plan.q_goal')}</p>
          <ChoiceCard selected={prefs.style === 'simple'} onClick={() => setStyle('simple')} icon="🔥" title={t('plan.goal_simple')} sub={t('plan.goal_simple_sub')} />
          <ChoiceCard selected={prefs.style === 'progress'} onClick={() => setStyle('progress')} icon="🎯" title={t('plan.goal_progress')} sub={t('plan.goal_progress_sub')} />
          {prefs.style === 'progress' && (
            <div className="rounded-2xl p-4" style={{ backgroundColor: 'var(--app-surface)' }}>
              <p className="text-xs font-bold text-white/50 mb-3">{t('plan.focus_title')}</p>
              <div className="flex gap-2 flex-wrap">
                {FOCUS.map(f => (
                  <Chip key={f} selected={prefs.focus.includes(f)} onClick={() => toggleFocus(f)}>{t(`plan.focus_${f}`)}</Chip>
                ))}
              </div>
            </div>
          )}
        </>
      )}

      {error && <p className="text-xs text-red-400 text-center">{error}</p>}

      <PrimaryButton onClick={next} disabled={!canNext || busy} className="mt-2">
        {busy ? '…' : isLast ? doneLabel : t('plan.next')}
      </PrimaryButton>
    </div>
  )
}
