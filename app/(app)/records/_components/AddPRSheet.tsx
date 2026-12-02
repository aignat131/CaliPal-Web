'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import type { User } from 'firebase/auth'
import { Search, X, Trash2, Star } from 'lucide-react'
import { useLanguage } from '@/lib/context/LanguageContext'
import { useToast } from '@/lib/context/ToastContext'
import { useFocusTrap } from '@/lib/hooks/useFocusTrap'
import {
  type PRCategory, type PRRecord,
  cleanVideoUrl, formatScore, parseScore, orderWithFavorites,
} from '@/lib/records/exercises'
import { savePR, deletePR } from '@/lib/records/api'
import { usePRCatalog } from '@/lib/records/catalog'
import { ExerciseIcon } from '@/components/records/ExerciseIcon'

export const CAT_COLOR: Record<PRCategory, string> = {
  reps: '#1ED75F',
  static: '#22D3EE',
  weighted: '#F59E0B',
}

export function AddPRSheet({
  user, mine, initialExerciseId, favorites = [], onClose, onSaved,
}: {
  user: User
  /** The user's current PRs, keyed by exerciseId */
  mine: Map<string, PRRecord>
  initialExerciseId?: string
  /** Pinned exercises, listed first */
  favorites?: string[]
  onClose: () => void
  onSaved: () => void
}) {
  const { t, lang } = useLanguage()
  const { showToast } = useToast()
  const panelRef = useRef<HTMLDivElement>(null)
  useFocusTrap(panelRef, true)

  const catalog = usePRCatalog()
  const [exerciseId, setExerciseId] = useState(() =>
    (initialExerciseId && catalog.byId.get(initialExerciseId) && !catalog.byId.get(initialExerciseId)!.hidden)
      ? initialExerciseId : catalog.list[0].id)
  const [search, setSearch] = useState('')
  const [score, setScore] = useState('')
  const [video, setVideo] = useState('')
  const [error, setError] = useState('')
  const [notBetter, setNotBetter] = useState<number | null>(null)
  const [busy, setBusy] = useState(false)
  const busyRef = useRef(false)

  // The admin may remove the selected exercise while the sheet is open
  const exercise = catalog.byId.get(exerciseId) ?? catalog.list[0]
  const current = mine.get(exerciseId)

  // Switching exercise: prefill the proof link of an existing PR, clear the rest
  useEffect(() => {
    setScore('')
    setVideo(current?.videoUrl ?? '')
    setError('')
    setNotBetter(null)
  }, [exerciseId]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    const list = orderWithFavorites(favorites, catalog.list)
    if (!q) return list
    return list.filter(e => e.name.RO.toLowerCase().includes(q) || e.name.EN.toLowerCase().includes(q))
  }, [search, favorites, catalog.list])

  async function submit(correction = false) {
    if (busyRef.current) return
    setError('')
    const value = parseScore(exercise.category, score)
    if (value === null) { setError(t('prs.err_score')); return }
    const url = cleanVideoUrl(video)
    if (url === 'invalid') { setError(t('prs.err_video')); return }
    busyRef.current = true
    setBusy(true)
    try {
      const res = await savePR(user, exercise, value, url, correction)
      if (!res.ok) { setNotBetter(res.current); return }
      const to = formatScore(exercise.category, value, lang)
      showToast(res.improvedFrom !== null
        ? t('prs.improved', { from: formatScore(exercise.category, res.improvedFrom, lang), to })
        : t('prs.saved'))
      navigator.vibrate?.(30)
      onSaved()
      onClose()
    } catch {
      setError(t('prs.err_save'))
    } finally {
      busyRef.current = false
      setBusy(false)
    }
  }

  async function remove() {
    if (!current || busyRef.current) return
    if (!window.confirm(t('prs.delete_confirm'))) return
    busyRef.current = true
    setBusy(true)
    try {
      await deletePR(user.uid, exercise.id)
      showToast(t('prs.deleted'))
      onSaved()
      onClose()
    } catch {
      setError(t('prs.err_save'))
    } finally {
      busyRef.current = false
      setBusy(false)
    }
  }

  const scoreLabel = exercise.category === 'reps' ? t('prs.score_reps')
    : exercise.category === 'static' ? t('prs.score_static') : t('prs.score_weighted')
  const color = CAT_COLOR[exercise.category]

  return (
    <div className="fixed inset-0 z-[600] bg-black/70 flex items-end justify-center" onClick={onClose}>
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label={t('prs.new_title')}
        onClick={e => e.stopPropagation()}
        className="w-full max-w-lg rounded-t-3xl px-5 pt-3 max-h-[90dvh] overflow-y-auto"
        style={{ backgroundColor: 'var(--app-surface)', paddingBottom: 'calc(1.5rem + env(safe-area-inset-bottom))' }}
      >
        <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-white/20" />
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-black text-white">{t('prs.new_title')}</h2>
          <button onClick={onClose} aria-label="Close" className="w-8 h-8 rounded-full bg-white/8 flex items-center justify-center">
            <X size={15} className="text-white/60" />
          </button>
        </div>

        {/* Exercise picker */}
        <p className="text-[10px] font-bold tracking-widest text-white/40 mb-1.5">{t('prs.exercise')}</p>
        <div className="relative mb-2">
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-white/30 pointer-events-none" />
          <input
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder={t('prs.search')}
            className="w-full h-10 rounded-xl pl-9 pr-3 text-sm text-white placeholder-white/30 outline-none bg-white/5 border border-white/8 focus:border-brand-green/50"
          />
        </div>
        <div className="max-h-40 overflow-y-auto rounded-xl border border-white/8 bg-white/[0.02] mb-4">
          {filtered.map(e => {
            const active = e.id === exerciseId
            const has = mine.get(e.id)
            return (
              <button
                key={e.id}
                onClick={() => { setExerciseId(e.id); setSearch('') }}
                className={`w-full flex items-center justify-between px-3.5 py-2.5 text-sm text-left transition-colors ${active ? 'bg-brand-green/10 text-white' : 'text-white/70'}`}
              >
                <span className="flex items-center gap-2 min-w-0">
                  {favorites.includes(e.id)
                    ? <Star size={11} className="flex-shrink-0 text-yellow-400 fill-current" />
                    : <ExerciseIcon exerciseId={e.id} category={e.category} size={22} style={{ color: CAT_COLOR[e.category] }} />}
                  <span className="truncate">{e.name[lang]}</span>
                </span>
                {has && <span className="text-[11px] font-bold text-white/40 flex-shrink-0">{formatScore(e.category, has.score, lang)}</span>}
              </button>
            )
          })}
        </div>

        {/* Selected exercise */}
        <div className="flex items-center gap-2 rounded-xl px-3.5 py-2.5 mb-4" style={{ border: `1px solid ${color}40`, backgroundColor: `${color}0D` }}>
          <ExerciseIcon exerciseId={exercise.id} category={exercise.category} size={30} style={{ color }} />
          <span className="text-sm font-bold text-white">{exercise.name[lang]}</span>
          <span className="ml-auto text-[10px] font-bold uppercase" style={{ color }}>{t(`prs.cat_${exercise.category}`)}</span>
        </div>
        {current && (
          <p className="text-xs text-white/50 -mt-2 mb-4 px-1">
            {t('prs.current', { score: formatScore(exercise.category, current.score, lang) })}
          </p>
        )}

        {/* Score */}
        <label className="block mb-4">
          <span className="block text-[10px] font-bold tracking-widest text-white/40 mb-1.5">{scoreLabel}</span>
          <input
            type="number"
            inputMode={exercise.category === 'weighted' ? 'decimal' : 'numeric'}
            min={0}
            step={exercise.category === 'weighted' ? 0.5 : 1}
            value={score}
            onChange={e => { setScore(e.target.value); setNotBetter(null) }}
            placeholder={exercise.category === 'reps' ? '12' : exercise.category === 'static' ? '30' : '20'}
            className="w-full h-14 rounded-xl px-4 text-2xl font-black text-white placeholder-white/20 outline-none bg-white/5 border border-white/8 focus:border-brand-green/50"
          />
        </label>

        {/* Proof */}
        <label className="block mb-4">
          <span className="block text-[10px] font-bold tracking-widest text-white/40 mb-1.5">{t('prs.video')}</span>
          <input
            type="url"
            inputMode="url"
            value={video}
            onChange={e => setVideo(e.target.value)}
            placeholder="https://youtube.com/…"
            className="w-full h-11 rounded-xl px-4 text-sm text-white placeholder-white/25 outline-none bg-white/5 border border-white/8 focus:border-brand-green/50"
          />
        </label>

        {error && <p className="mb-3 rounded-lg bg-red-500/10 px-3 py-2 text-xs text-red-400">{error}</p>}

        {notBetter !== null ? (
          <div className="mb-3 rounded-xl bg-amber-500/10 border border-amber-500/25 p-3">
            <p className="text-xs text-amber-200/90 mb-2.5">
              {t('prs.not_better', { score: formatScore(exercise.category, notBetter, lang) })}
            </p>
            <button onClick={() => submit(true)} disabled={busy}
              className="w-full h-10 rounded-xl bg-amber-500 text-black text-sm font-black disabled:opacity-50">
              {t('prs.correct')}
            </button>
          </div>
        ) : (
          <button onClick={() => submit()} disabled={busy || !score}
            className="w-full h-13 rounded-2xl bg-brand-green text-black font-black text-base disabled:opacity-50 flex items-center justify-center"
            style={{ height: 52 }}>
            {busy ? <span className="w-5 h-5 border-2 border-black border-t-transparent rounded-full animate-spin" /> : t('prs.save')}
          </button>
        )}

        {current && (
          <button onClick={remove} disabled={busy}
            className="mt-3 w-full h-10 flex items-center justify-center gap-1.5 text-xs font-semibold text-red-400/80 disabled:opacity-50">
            <Trash2 size={13} /> {t('prs.delete')}
          </button>
        )}
      </div>
    </div>
  )
}
