'use client'

import { useEffect, useRef, useState } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import type { User } from 'firebase/auth'
import { Minus, Plus, Trophy, X } from 'lucide-react'
import { useLanguage } from '@/lib/context/LanguageContext'
import { useFocusTrap } from '@/lib/hooks/useFocusTrap'
import { usePRCatalog } from '@/lib/records/catalog'
import { getMyPRs, getMyRank, savePR } from '@/lib/records/api'
import { formatScore, parseScore, type PRExercise } from '@/lib/records/exercises'
import { onboardingDoneKey, locationAlreadyGranted } from '@/components/onboarding/CommunityOnboarding'
import { ExerciseIcon } from './ExerciseIcon'

/** The basic exercises everyone can do, in display order */
const BASIC = ['push-ups', 'squats', 'pull-ups', 'l-sit']
// Pages where a popup would get in the way (mid-workout, chatting, admin)
const SKIP_PATHS = ['/workout', '/battle', '/event', '/admin', '/chat']
const doneKey = (uid: string) => `calipal_basic_prs_${uid}`

type Row = { exercise: PRExercise; current: number | null }
type Result = { exercise: PRExercise; score: number; improved: boolean; rank: number | null } | { exercise: PRExercise; error: true }

/**
 * Shown once to every signed-in user who is missing a PR on one of the basic
 * exercises: one block to fill in push-ups, squats, pull-ups and L-sit, then
 * their place in each ranking. Never on the same visit as the community
 * onboarding, so the two popups don't stack.
 */
export function BasicPRsPopup({ user, enabled }: { user: User | null; enabled: boolean }) {
  const { t, lang } = useLanguage()
  const router = useRouter()
  const pathname = usePathname()
  const catalog = usePRCatalog()
  const [rows, setRows] = useState<Row[] | null>(null)
  const [values, setValues] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)
  const [results, setResults] = useState<Result[] | null>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const checkedRef = useRef<string | null>(null)
  // Read before the community onboarding marks itself done on this visit.
  // Without location the onboarding stays dormant, so it can't clash with this popup.
  const onboardingSeenAtLoad = useRef<boolean | null>(null)
  const [onboardingClear, setOnboardingClear] = useState(false)
  const open = rows !== null
  useFocusTrap(panelRef, open)

  const skipHere = SKIP_PATHS.some(p => pathname === p || pathname.startsWith(p + '/'))

  useEffect(() => {
    if (!user) return
    if (onboardingSeenAtLoad.current === null) {
      try { onboardingSeenAtLoad.current = !!localStorage.getItem(onboardingDoneKey(user.uid)) } catch { onboardingSeenAtLoad.current = false }
    }
    if (onboardingSeenAtLoad.current) { setOnboardingClear(true); return }
    let cancelled = false
    locationAlreadyGranted().then(granted => { if (!cancelled && !granted) setOnboardingClear(true) })
    return () => { cancelled = true }
  }, [user])

  useEffect(() => {
    if (!user || !enabled || skipHere || checkedRef.current === user.uid) return
    if (!onboardingClear) return // community onboarding may show this visit
    try { if (localStorage.getItem(doneKey(user.uid))) return } catch { return }
    let cancelled = false
    const timer = setTimeout(async () => {
      checkedRef.current = user.uid
      try {
        const mine = new Map((await getMyPRs(user.uid)).map(r => [r.exerciseId, r.score]))
        if (cancelled) { checkedRef.current = null; return }
        const list: Row[] = BASIC
          .map(id => catalog.byId.get(id))
          .filter((ex): ex is PRExercise => !!ex && !ex.hidden)
          .map(ex => ({ exercise: ex, current: mine.get(ex.id) ?? null }))
        if (list.length === 0 || list.every(r => r.current !== null)) {
          try { localStorage.setItem(doneKey(user.uid), '1') } catch { /* */ }
          return
        }
        setRows(list)
      } catch { checkedRef.current = null /* offline — try again next visit */ }
    }, 2000)
    return () => { cancelled = true; clearTimeout(timer) }
  }, [user, enabled, skipHere, catalog, onboardingClear])

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !busy) close() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  function close() {
    if (user) try { localStorage.setItem(doneKey(user.uid), '1') } catch { /* */ }
    setRows(null)
  }

  /** A typed value: the number, 'bad' if invalid / not above the current PR, null if empty */
  function check(row: Row): number | 'bad' | null {
    const raw = (values[row.exercise.id] ?? '').trim()
    if (!raw) return null
    const n = parseScore(row.exercise.category, raw)
    if (n === null || (row.current !== null && n <= row.current)) return 'bad'
    return n
  }

  function step(row: Row, delta: number) {
    const raw = values[row.exercise.id] ?? ''
    const base = raw ? Number(raw) || 0 : (row.current ?? 0)
    const next = Math.max(0, base + delta)
    setValues(v => ({ ...v, [row.exercise.id]: next ? String(next) : '' }))
  }

  async function save() {
    if (!user || !rows || busy) return
    const todo = rows.flatMap(r => { const n = check(r); return typeof n === 'number' ? [{ r, n }] : [] })
    if (todo.length === 0) return
    setBusy(true)
    const out: Result[] = []
    for (const { r, n } of todo) {
      try {
        const res = await savePR(user, r.exercise, n, null)
        if (!res.ok) { out.push({ exercise: r.exercise, error: true }); continue }
        const rank = await getMyRank(r.exercise.id, n, false).catch(() => null)
        out.push({ exercise: r.exercise, score: n, improved: res.improvedFrom !== null, rank })
      } catch {
        out.push({ exercise: r.exercise, error: true })
      }
    }
    try { localStorage.setItem(doneKey(user.uid), '1') } catch { /* */ }
    navigator.vibrate?.(30)
    window.dispatchEvent(new Event('calipal:prs-saved'))
    setResults(out)
    setBusy(false)
  }

  if (!open || !user) return null

  const ready = rows.filter(r => typeof check(r) === 'number').length

  return (
    <div className="fixed inset-0 z-[550] flex items-end sm:items-center justify-center bg-black/60" onClick={() => !busy && close()}>
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label={t('prs.basic_title')}
        className="w-full max-w-sm rounded-t-3xl sm:rounded-3xl p-5 max-h-[92dvh] overflow-y-auto"
        style={{ backgroundColor: 'var(--app-surface)', paddingBottom: 'calc(1.5rem + env(safe-area-inset-bottom))' }}
        onClick={e => e.stopPropagation()}
      >
        <div className="flex justify-end">
          <button onClick={close} disabled={busy} aria-label={t('prs.basic_later')} className="w-7 h-7 rounded-full bg-white/8 flex items-center justify-center">
            <X size={13} className="text-white/50" />
          </button>
        </div>

        {results === null ? (
          <>
            <div className="flex items-center gap-3 mb-1.5">
              <div className="w-11 h-11 rounded-2xl bg-brand-green/15 flex items-center justify-center flex-shrink-0">
                <Trophy size={22} className="text-brand-green" />
              </div>
              <h2 className="text-lg font-black text-white leading-tight">{t('prs.basic_title')}</h2>
            </div>
            <p className="text-sm text-white/50 mb-4 leading-relaxed">{t('prs.basic_sub')}</p>

            <div className="rounded-2xl border border-white/10 bg-white/[0.03] divide-y divide-white/8 mb-4">
              {rows.map(row => {
                const id = row.exercise.id
                const state = check(row)
                const unit = row.exercise.category === 'static' ? t('prs.basic_unit_sec') : t('prs.basic_unit_reps')
                return (
                  <div key={id} className="flex items-center gap-3 px-3.5 py-3">
                    <ExerciseIcon exerciseId={id} category={row.exercise.category} size={40} className="text-white" />
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-bold text-white truncate">{row.exercise.name[lang]}</p>
                      {state === 'bad' && row.current !== null ? (
                        <p className="text-[11px] text-amber-300/90">{t('prs.basic_above', { score: formatScore(row.exercise.category, row.current, lang) })}</p>
                      ) : state === 'bad' ? (
                        <p className="text-[11px] text-amber-300/90">{t('prs.err_score')}</p>
                      ) : row.current !== null ? (
                        <p className="text-[11px] text-white/40">{t('prs.basic_current', { score: formatScore(row.exercise.category, row.current, lang) })}</p>
                      ) : null}
                    </div>
                    <div className="flex flex-col items-center flex-shrink-0">
                      <div className="flex items-center rounded-xl border border-white/10 bg-white/5 overflow-hidden">
                        <button type="button" onClick={() => step(row, -1)} aria-label="−" className="w-8 h-10 flex items-center justify-center text-white/50 active:bg-white/10">
                          <Minus size={14} />
                        </button>
                        <input
                          type="number"
                          inputMode="numeric"
                          min={0}
                          step={1}
                          value={values[id] ?? ''}
                          onChange={e => setValues(v => ({ ...v, [id]: e.target.value }))}
                          placeholder={row.current !== null ? String(row.current) : '0'}
                          aria-label={`${row.exercise.name[lang]} (${unit})`}
                          className="w-12 h-10 bg-transparent text-center text-lg font-black text-white placeholder-white/20 outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                        />
                        <button type="button" onClick={() => step(row, 1)} aria-label="+" className="w-8 h-10 flex items-center justify-center text-white/50 active:bg-white/10">
                          <Plus size={14} />
                        </button>
                      </div>
                      <span className="text-[10px] text-white/35 mt-0.5">{unit}</span>
                    </div>
                  </div>
                )
              })}
            </div>

            <button
              onClick={save}
              disabled={busy || ready === 0}
              className="w-full rounded-2xl bg-brand-green text-black font-black text-base disabled:opacity-40 flex items-center justify-center"
              style={{ height: 52 }}
            >
              {busy
                ? <span className="w-5 h-5 border-2 border-black border-t-transparent rounded-full animate-spin" />
                : ready > 0 ? t('prs.basic_save_n', { n: ready }) : t('prs.basic_save')}
            </button>
            <button onClick={close} disabled={busy} className="w-full h-11 mt-1 text-sm font-semibold text-white/45">
              {t('prs.basic_later')}
            </button>
          </>
        ) : (
          <>
            <h2 className="text-lg font-black text-white mb-4">✅ {t('prs.basic_done')}</h2>
            <div className="rounded-2xl border border-white/10 bg-white/[0.03] divide-y divide-white/8 mb-4">
              {results.map(r => (
                <div key={r.exercise.id} className="flex items-center gap-2 px-3.5 py-3 text-sm">
                  <span className="font-bold text-white flex-1 min-w-0 truncate">{r.exercise.name[lang]}</span>
                  {'error' in r ? (
                    <span className="text-xs text-red-400">{t('prs.basic_failed')}</span>
                  ) : (
                    <>
                      <span className="font-black text-white">{formatScore(r.exercise.category, r.score, lang)}</span>
                      {r.rank !== null && <span className="text-xs font-bold text-brand-green">· #{r.rank}</span>}
                      {r.improved && <span className="text-[10px] font-bold text-amber-300 bg-amber-400/10 rounded-full px-2 py-0.5">{t('prs.basic_new')}</span>}
                    </>
                  )}
                </div>
              ))}
            </div>
            <button
              onClick={() => { setRows(null); router.push('/records') }}
              className="w-full rounded-2xl bg-brand-green text-black font-black text-base flex items-center justify-center"
              style={{ height: 52 }}
            >
              {t('prs.basic_see_ranks')}
            </button>
            <button onClick={() => setRows(null)} className="w-full h-11 mt-1 text-sm font-semibold text-white/45">
              {t('prs.basic_close')}
            </button>
          </>
        )}
      </div>
    </div>
  )
}
