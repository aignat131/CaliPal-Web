'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Crown, Medal, Award, Flame, Plus, Trophy, ExternalLink, Share2, TrendingUp, Star, ChevronRight } from 'lucide-react'
import { useAuth } from '@/lib/hooks/useAuth'
import { useLanguage } from '@/lib/context/LanguageContext'
import { useToast } from '@/lib/context/ToastContext'
import { UserAvatar } from '@/components/ui/UserAvatar'
import {
  MAX_FAVORITES, type PRCategory, type PRRecord, exerciseName, formatScore,
  orderWithFavorites, toggleFavorite, type PRExercise,
} from '@/lib/records/exercises'
import { usePRCatalog } from '@/lib/records/catalog'
import {
  getFavoriteExercises, getLeaderboard, getMyPRs, getMyRank, getRecentPRs, saveFavoriteExercises, toggleFire,
} from '@/lib/records/api'
import { ExerciseIcon } from '@/components/records/ExerciseIcon'
import { AddPRSheet, CAT_COLOR } from './_components/AddPRSheet'

type View = 'mine' | 'ranks' | 'recent'
const VIEW_KEY = 'calipal_prs_view'
const RANK_EX_KEY = 'calipal_prs_rank_ex'
const WOMEN_KEY = 'calipal_prs_women'
const AUTH_REDIRECT_KEY = 'calipal_auth_redirect'
const NO_FAVS: string[] = []
const NO_RECORDS = new Map<string, PRRecord>()

export default function RecordsPage() {
  const { user, loading: authLoading } = useAuth()
  const { t } = useLanguage()
  const [view, setView] = useState<View>('mine')
  const [mine, setMine] = useState<PRRecord[]>([])
  const [mineLoading, setMineLoading] = useState(true)
  const [sheet, setSheet] = useState<{ exerciseId?: string } | null>(null)
  const [refreshKey, setRefreshKey] = useState(0)
  const { showToast } = useToast()
  const catalog = usePRCatalog()
  // Pinned exercises — shown first in the exercise chips and the Add PR picker
  const [favorites, setFavorites] = useState<string[]>([])
  const [favoritesLoaded, setFavoritesLoaded] = useState(false)
  const favoritesRef = useRef<string[]>([])
  const favSaving = useRef(Promise.resolve())

  useEffect(() => {
    if (!user) return
    let cancelled = false
    getFavoriteExercises(user.uid)
      .then(f => { if (!cancelled) { favoritesRef.current = f; setFavorites(f) } })
      .catch(() => { /* no favourites shown */ })
      .finally(() => { if (!cancelled) setFavoritesLoaded(true) })
    return () => { cancelled = true }
  }, [user])

  const onToggleFavorite = useCallback((exerciseId: string) => {
    if (!user) return
    const prev = favoritesRef.current
    // Drop favourites the admin removed, so they don't count towards the cap
    const next = toggleFavorite(prev.filter(id => catalog.list.some(e => e.id === id)), exerciseId)
    if (!next) {
      showToast(t('prs.fav_limit', { n: MAX_FAVORITES }), 'error')
      return
    }
    favoritesRef.current = next
    setFavorites(next)
    // Saves run one after another so quick taps land in order
    favSaving.current = favSaving.current
      .then(() => saveFavoriteExercises(user.uid, next))
      .catch(() => {
        favoritesRef.current = prev
        setFavorites(prev)
        showToast(t('prs.fav_error'), 'error')
      })
  }, [user, showToast, t, catalog.list])

  const visibleFavorites = useMemo(
    () => favorites.filter(id => catalog.list.some(e => e.id === id)), [favorites, catalog.list])

  useEffect(() => {
    try {
      const v = localStorage.getItem(VIEW_KEY)
      if (v === 'mine' || v === 'ranks' || v === 'recent') setView(v)
    } catch { /* */ }
  }, [])
  function changeView(v: View) {
    setView(v)
    try { localStorage.setItem(VIEW_KEY, v) } catch { /* */ }
  }

  useEffect(() => {
    if (!user) return
    let cancelled = false
    setMineLoading(true)
    getMyPRs(user.uid)
      .then(r => { if (!cancelled) setMine(r) })
      .catch(() => { /* empty list + retry on next save */ })
      .finally(() => { if (!cancelled) setMineLoading(false) })
    return () => { cancelled = true }
  }, [user, refreshKey])

  const mineMap = useMemo(() => new Map(mine.map(r => [r.exerciseId, r])), [mine])
  const onSaved = useCallback(() => setRefreshKey(k => k + 1), [])
  // PRs saved from the basic-exercises popup (it can open over this page)
  useEffect(() => {
    window.addEventListener('calipal:prs-saved', onSaved)
    return () => window.removeEventListener('calipal:prs-saved', onSaved)
  }, [onSaved])

  if (authLoading) return null

  if (!user) return <GuestRecords />

  return (
    <div className="max-w-lg mx-auto px-4 pt-8 pb-8">
      <div className="flex items-center justify-between mb-4">
        <h1 className="text-2xl font-black text-white">{t('prs.title')}</h1>
      </div>

      {/* Add PR — the main action */}
      <button
        onClick={() => setSheet({})}
        className="w-full h-14 rounded-2xl flex items-center justify-center gap-2 font-black text-base text-black mb-4 active:scale-[0.98] transition-transform"
        style={{ backgroundColor: 'var(--accent)' }}
      >
        <Plus size={20} strokeWidth={3} /> {t('prs.add')}
      </button>

      {/* Views */}
      <div className="flex p-1 rounded-2xl mb-4" style={{ backgroundColor: 'var(--app-surface)' }}>
        {(['mine', 'ranks', 'recent'] as View[]).map(v => (
          <button key={v} onClick={() => changeView(v)}
            className={`flex-1 h-9 rounded-xl text-xs font-bold transition-colors ${view === v ? 'bg-white/10 text-white' : 'text-white/45'}`}>
            {t(`prs.tab_${v}`)}
          </button>
        ))}
      </div>

      {view === 'mine' && (
        <MineView records={mine} loading={mineLoading} favorites={visibleFavorites}
          onEdit={id => setSheet({ exerciseId: id })} onAdd={() => setSheet({})} />
      )}
      {view === 'ranks' && (
        <RanksView uid={user.uid} mineMap={mineMap} refreshKey={refreshKey} onAdd={id => setSheet({ exerciseId: id })}
          favorites={visibleFavorites} favoritesLoaded={favoritesLoaded} onToggleFavorite={onToggleFavorite} />
      )}
      {view === 'recent' && <RecentView uid={user.uid} refreshKey={refreshKey} />}

      {sheet && (
        <AddPRSheet
          user={user}
          mine={mineMap}
          initialExerciseId={sheet.exerciseId ?? visibleFavorites[0]}
          favorites={visibleFavorites}
          onClose={() => setSheet(null)}
          onSaved={onSaved}
        />
      )}
    </div>
  )
}

// ── Visitors: rankings first, sign in / sign up at the bottom ────────────────

type GuestView = 'top' | 'ranks' | 'recent'

function GuestRecords() {
  const { t } = useLanguage()
  const router = useRouter()
  const [view, setView] = useState<GuestView>('top')
  const goSignUp = useCallback(() => router.push('/register'), [router])
  const noop = useCallback(() => {}, [])

  function openRanking(exerciseId: string) {
    try { localStorage.setItem(RANK_EX_KEY, exerciseId) } catch { /* */ }
    setView('ranks')
    window.scrollTo(0, 0)
  }

  return (
    <div className="max-w-lg mx-auto px-4 pt-8 pb-40 md:pb-32">
      <div className="flex items-center gap-3 mb-1">
        <Trophy size={24} className="text-brand-green flex-shrink-0" />
        <h1 className="text-2xl font-black text-white">{t('prs.guest_title')}</h1>
      </div>
      <p className="text-sm text-white/50 mb-5 leading-relaxed">{t('prs.guest_sub')}</p>

      <div className="flex p-1 rounded-2xl mb-4" style={{ backgroundColor: 'var(--app-surface)' }}>
        {(['top', 'ranks', 'recent'] as GuestView[]).map(v => (
          <button key={v} onClick={() => setView(v)}
            className={`flex-1 h-9 rounded-xl text-xs font-bold transition-colors ${view === v ? 'bg-white/10 text-white' : 'text-white/45'}`}>
            {t(`prs.tab_${v}`)}
          </button>
        ))}
      </div>

      {view === 'top' && <TopView onOpen={openRanking} />}
      {view === 'ranks' && (
        <RanksView uid={null} mineMap={NO_RECORDS} refreshKey={0} onAdd={goSignUp}
          favorites={NO_FAVS} favoritesLoaded onToggleFavorite={noop} />
      )}
      {view === 'recent' && <RecentView uid={null} refreshKey={0} />}

      <GuestAuthBar />
    </div>
  )
}

/** Sticky sign up / sign in buttons, above the mobile tab bar */
function GuestAuthBar() {
  const { t } = useLanguage()
  return (
    <div
      className="fixed left-0 right-0 z-40 px-4 pt-6 pb-3 md:bottom-0 md:ml-16 lg:ml-48 bottom-[calc(56px+env(safe-area-inset-bottom))]"
      style={{ background: 'linear-gradient(to top, var(--app-bg) 65%, transparent)' }}
    >
      <div className="max-w-lg mx-auto">
        <p className="text-[11px] font-semibold text-white/50 text-center mb-2">{t('prs.guest_cta')}</p>
        <div className="flex gap-2">
          <Link href="/register"
            className="flex-1 h-12 rounded-2xl flex items-center justify-center font-black text-sm text-black active:scale-[0.98] transition-transform"
            style={{ backgroundColor: 'var(--accent)' }}>
            {t('prs.signup')}
          </Link>
          <Link href="/login"
            onClick={() => { try { sessionStorage.setItem(AUTH_REDIRECT_KEY, '/records') } catch { /* */ } }}
            className="flex-1 h-12 rounded-2xl flex items-center justify-center font-bold text-sm text-white active:scale-[0.98] transition-transform"
            style={{ backgroundColor: 'var(--app-surface)', border: '1px solid rgba(255,255,255,0.12)' }}>
            {t('prs.login')}
          </Link>
        </div>
      </div>
    </div>
  )
}

// ── Top: several rankings at once (top 3 of every exercise) ──────────────────

function TopView({ onOpen }: { onOpen: (exerciseId: string) => void }) {
  const { t } = useLanguage()
  const catalog = usePRCatalog()
  const [boards, setBoards] = useState<{ exercise: PRExercise; rows: PRRecord[] }[] | null>(null)
  const [failed, setFailed] = useState(false)
  const [retry, setRetry] = useState(0)

  useEffect(() => {
    let cancelled = false
    setBoards(null)
    setFailed(false)
    Promise.allSettled(catalog.list.map(e => getLeaderboard(e.id, false, 3)))
      .then(results => {
        if (cancelled) return
        if (results.length > 0 && results.every(r => r.status === 'rejected')) { setFailed(true); return }
        setBoards(catalog.list
          .map((exercise, i) => {
            const r = results[i]
            return { exercise, rows: r.status === 'fulfilled' ? r.value : [] }
          })
          .filter(b => b.rows.length > 0))
      })
    return () => { cancelled = true }
  }, [catalog.list, retry])

  if (failed) {
    return (
      <Empty icon={<Trophy size={22} className="text-white/25" />} title={t('prs.load_error')}>
        <button onClick={() => setRetry(r => r + 1)} className="mt-4 h-9 px-4 rounded-full bg-white/8 text-white/70 text-xs font-bold">{t('prs.retry')}</button>
      </Empty>
    )
  }
  if (!boards) return <Spinner />
  if (boards.length === 0) return <Empty icon={<Crown size={22} className="text-white/25" />} title={t('prs.empty_top')} />

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
      {boards.map(b => <TopCard key={b.exercise.id} exercise={b.exercise} rows={b.rows} onOpen={() => onOpen(b.exercise.id)} />)}
    </div>
  )
}

function TopCard({ exercise, rows, onOpen }: { exercise: PRExercise; rows: PRRecord[]; onOpen: () => void }) {
  const { t, lang } = useLanguage()
  const color = CAT_COLOR[exercise.category]
  return (
    <button onClick={onOpen} className="rounded-2xl p-3.5 text-left active:scale-[0.99] transition-transform"
      style={{ backgroundColor: 'var(--app-surface)', border: `1px solid ${color}33` }}>
      <div className="flex items-center gap-2.5 mb-2.5">
        <ExerciseIcon exerciseId={exercise.id} category={exercise.category} size={28} style={{ color }} />
        <p className="flex-1 min-w-0 text-sm font-black text-white truncate">{exercise.name[lang]}</p>
        <span className="text-[10px] font-bold text-white/35 flex items-center gap-0.5 flex-shrink-0">
          {t('prs.see_all')} <ChevronRight size={12} />
        </span>
      </div>
      <div className="flex flex-col gap-1.5">
        {rows.map((r, i) => {
          const podium = PODIUM[i]
          return (
            <div key={r.id} className="flex items-center gap-2.5">
              <podium.Icon size={14} className="flex-shrink-0" style={{ color: podium.color }} />
              <UserAvatar src={r.photoUrl} name={r.displayName} size={22} />
              <span className="flex-1 min-w-0 text-xs font-semibold text-white/80 truncate">{r.displayName}</span>
              <span className="text-xs font-black whitespace-nowrap" style={{ color: i === 0 ? color : 'rgba(255,255,255,0.7)' }}>
                {formatScore(r.category, r.score, lang)}
              </span>
            </div>
          )
        })}
      </div>
    </button>
  )
}

// ── Mine ──────────────────────────────────────────────────────────────────────

function MineView({ records: allRecords, loading, favorites, onEdit, onAdd }: {
  records: PRRecord[]; loading: boolean; favorites: string[]; onEdit: (exerciseId: string) => void; onAdd: () => void
}) {
  const { t, lang } = useLanguage()
  const catalog = usePRCatalog()
  if (loading) return <Spinner />
  // Exercises an admin removed are not shown (the records are kept)
  const records = allRecords.filter(r => catalog.list.some(e => e.id === r.exerciseId))
  if (records.length === 0) {
    return (
      <Empty icon={<Flame size={22} className="text-white/25" />} title={t('prs.empty_mine')} sub={t('prs.empty_mine_sub')}>
        <button onClick={onAdd} className="mt-4 h-10 px-5 rounded-full bg-brand-green/15 text-brand-green text-sm font-bold">{t('prs.add')}</button>
      </Empty>
    )
  }
  // Favourites first, then the exercise list order
  const order = new Map(orderWithFavorites(favorites, catalog.list).map((e, i) => [e.id, i]))
  const favSet = new Set(favorites)
  const sorted = [...records].sort((a, b) => (order.get(a.exerciseId) ?? 999) - (order.get(b.exerciseId) ?? 999))
  return (
    <div className="grid grid-cols-2 gap-3">
      {sorted.map(r => {
        const color = CAT_COLOR[r.category]
        const prev = r.history?.length ? r.history[r.history.length - 1].score : null
        return (
          <button key={r.id} onClick={() => onEdit(r.exerciseId)}
            className="relative rounded-2xl p-3.5 text-left active:scale-[0.98] transition-transform"
            style={{ backgroundColor: 'var(--app-surface)', border: `1px solid ${color}33` }}>
            <ExerciseIcon exerciseId={r.exerciseId} category={r.category} size={40} className="absolute top-2.5 right-2.5 opacity-80" style={{ color }} />
            <p className="text-[10px] font-bold uppercase tracking-wider text-white/45 truncate flex items-center gap-1 pr-10">
              {favSet.has(r.exerciseId) && <Star size={10} className="flex-shrink-0 text-yellow-400 fill-current" aria-label={t('prs.favorite')} />}
              <span className="truncate">{exerciseName(r.exerciseId, lang, catalog.byId)}</span>
            </p>
            <p className="text-2xl font-black mt-1" style={{ color }}>{formatScore(r.category, r.score, lang)}</p>
            <div className="flex items-center gap-1.5 mt-1.5 text-[10px] text-white/35">
              {prev !== null && <><TrendingUp size={11} className="text-brand-green" /><span>{t('prs.from', { score: formatScore(r.category, prev, lang) })}</span><span>·</span></>}
              <span>{timeAgo(r.updatedAt?.toMillis(), t)}</span>
              {(r.reactedBy?.length ?? 0) > 0 && <span className="ml-auto flex items-center gap-0.5 text-orange-400"><Flame size={11} />{r.reactedBy.length}</span>}
            </div>
          </button>
        )
      })}
    </div>
  )
}

// ── Rankings ──────────────────────────────────────────────────────────────────

const PODIUM = [
  { Icon: Crown, color: '#FACC15' },
  { Icon: Medal, color: '#D4D4D8' },
  { Icon: Award, color: '#D97706' },
]

function RanksView({ uid, mineMap, refreshKey, onAdd, favorites, favoritesLoaded, onToggleFavorite }: {
  /** null for visitors (no "you", no favourites) */
  uid: string | null; mineMap: Map<string, PRRecord>; refreshKey: number; onAdd: (exerciseId: string) => void
  favorites: string[]; favoritesLoaded: boolean; onToggleFavorite: (exerciseId: string) => void
}) {
  const { t, lang } = useLanguage()
  const catalog = usePRCatalog()
  const [exerciseId, setExerciseId] = useState(catalog.list[0].id)
  const [womenOnly, setWomenOnly] = useState(false)
  const [rows, setRows] = useState<PRRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [failed, setFailed] = useState(false)
  const [myRank, setMyRank] = useState<number | null>(null)
  const [retry, setRetry] = useState(0)
  const activeChip = useRef<HTMLButtonElement>(null)
  const chipsRef = useRef<HTMLDivElement>(null)
  const hasStoredPick = useRef(false)

  useEffect(() => {
    try {
      const e = localStorage.getItem(RANK_EX_KEY)
      if (e && catalog.list.some(x => x.id === e)) { setExerciseId(e); hasStoredPick.current = true }
      setWomenOnly(localStorage.getItem(WOMEN_KEY) === '1')
    } catch { /* */ }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  // No exercise picked before → open on the first favourite
  const favDefaulted = useRef(false)
  useEffect(() => {
    if (!favoritesLoaded || favDefaulted.current) return
    favDefaulted.current = true
    if (!hasStoredPick.current && favorites.length) setExerciseId(favorites[0])
  }, [favoritesLoaded, favorites])

  // Keep the selected chip in view. Scroll only the chip row (scrollIntoView
  // would also scroll the page).
  useEffect(() => {
    const row = chipsRef.current
    const chip = activeChip.current
    if (!row || !chip) return
    row.scrollTo({ left: chip.offsetLeft - row.clientWidth / 2 + chip.clientWidth / 2, behavior: 'smooth' })
  }, [exerciseId, favorites])

  const chips = useMemo(() => orderWithFavorites(favorites, catalog.list), [favorites, catalog.list])
  // The admin removed the selected exercise (or the stored list just loaded) → first one
  useEffect(() => {
    if (!catalog.list.some(e => e.id === exerciseId)) setExerciseId(chips[0].id)
  }, [catalog.list, chips, exerciseId])
  const favSet = useMemo(() => new Set(favorites), [favorites])
  const isFav = favSet.has(exerciseId)

  const myRecord = mineMap.get(exerciseId)
  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setFailed(false)
    setMyRank(null)
    getLeaderboard(exerciseId, womenOnly)
      .then(async list => {
        if (cancelled) return
        setRows(list)
        // Outside the top 50? Ask the server for your place.
        if (uid && myRecord && !list.some(r => r.userId === uid) && (!womenOnly || myRecord.gender === 'F')) {
          const rank = await getMyRank(exerciseId, myRecord.score, womenOnly).catch(() => null)
          if (!cancelled) setMyRank(rank)
        }
      })
      .catch(() => { if (!cancelled) { setRows([]); setFailed(true) } })
      .finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [exerciseId, womenOnly, uid, myRecord, refreshKey, retry])

  function pick(id: string) {
    setExerciseId(id)
    try { localStorage.setItem(RANK_EX_KEY, id) } catch { /* */ }
  }
  function setWomen(v: boolean) {
    setWomenOnly(v)
    try { localStorage.setItem(WOMEN_KEY, v ? '1' : '0') } catch { /* */ }
  }

  const exercise = catalog.byId.get(exerciseId) ?? catalog.list[0]

  return (
    <div>
      {/* Exercise chips */}
      <div ref={chipsRef} className="relative flex items-center gap-1.5 overflow-x-auto pb-2 -mx-4 px-4 scrollbar-hide">
        {chips.map((e, i) => {
          const active = e.id === exerciseId
          const fav = favSet.has(e.id)
          const lastFav = fav && i === favorites.length - 1 && favorites.length < chips.length
          return (
            <span key={e.id} className="contents">
              <button ref={active ? activeChip : undefined} onClick={() => pick(e.id)} aria-pressed={active}
                className={`flex-shrink-0 h-8 px-3.5 rounded-full text-[11px] font-bold transition-colors flex items-center gap-1 ${active ? 'text-black' : 'text-white/55 bg-white/5'}`}
                style={active ? { backgroundColor: CAT_COLOR[e.category] } : undefined}>
                {fav && <Star size={10} className={`fill-current ${active ? '' : 'text-yellow-400'}`} aria-label={t('prs.favorite')} />}
                {e.name[lang]}
              </button>
              {lastFav && <span aria-hidden className="flex-shrink-0 w-px h-5 bg-white/12 mx-0.5" />}
            </span>
          )
        })}
      </div>

      {/* All / Women · favourite toggle for the selected exercise */}
      <div className="flex items-center gap-1.5 mt-1 mb-3">
        <ExerciseIcon exerciseId={exercise.id} category={exercise.category} size={32} className="mr-1" style={{ color: CAT_COLOR[exercise.category] }} />
        {[false, true].map(w => (
          <button key={String(w)} onClick={() => setWomen(w)}
            className={`h-7 px-3 rounded-full text-[11px] font-bold ${womenOnly === w ? 'bg-white text-black' : 'bg-white/5 text-white/45'}`}>
            {w ? t('prs.women') : t('prs.all')}
          </button>
        ))}
        {uid && <button onClick={() => onToggleFavorite(exerciseId)} aria-pressed={isFav}
          aria-label={isFav ? t('prs.fav_remove') : t('prs.fav_add')} title={isFav ? t('prs.fav_remove') : t('prs.fav_add')}
          className={`ml-auto h-7 px-3 rounded-full text-[11px] font-bold flex items-center gap-1 transition-colors ${
            isFav ? 'bg-yellow-400/15 text-yellow-400' : 'bg-white/5 text-white/45 hover:text-white/70'}`}>
          <Star size={12} className={isFav ? 'fill-current' : ''} />
          {t('prs.favorite')}
        </button>}
      </div>

      {loading ? <Spinner /> : failed ? (
        <Empty icon={<Trophy size={22} className="text-white/25" />} title={t('prs.load_error')}>
          <button onClick={() => setRetry(r => r + 1)} className="mt-4 h-9 px-4 rounded-full bg-white/8 text-white/70 text-xs font-bold">{t('prs.retry')}</button>
        </Empty>
      ) : rows.length === 0 ? (
        <Empty icon={<Crown size={22} className="text-white/25" />} title={t('prs.empty_ranks', { name: exercise.name[lang] })}>
          <button onClick={() => onAdd(exerciseId)} className="mt-4 h-10 px-5 rounded-full bg-brand-green/15 text-brand-green text-sm font-bold">{t('prs.add')}</button>
        </Empty>
      ) : (
        <div className="flex flex-col gap-1.5">
          {rows.map((r, i) => {
            const me = uid !== null && r.userId === uid
            const podium = PODIUM[i]
            return (
              <div key={r.id}
                className="flex items-center gap-3 rounded-2xl px-3 py-2.5"
                style={{
                  backgroundColor: me ? 'rgba(var(--accent-rgb), 0.10)' : i < 3 ? 'var(--app-surface)' : 'rgba(255,255,255,0.02)',
                  border: me ? '1px solid rgba(var(--accent-rgb), 0.35)' : '1px solid transparent',
                }}>
                <div className="w-7 flex justify-center flex-shrink-0">
                  {podium ? <podium.Icon size={18} style={{ color: podium.color }} /> : <span className="text-xs font-bold text-white/35">{i + 1}</span>}
                </div>
                <Link href={me ? '/profile' : `/profile/${r.userId}`} className="flex items-center gap-2.5 flex-1 min-w-0">
                  <UserAvatar src={r.photoUrl} name={r.displayName} size={30} />
                  <span className="text-sm font-semibold text-white/90 truncate">{me ? `${r.displayName} (${t('prs.you')})` : r.displayName}</span>
                </Link>
                {r.videoUrl && (
                  <a href={r.videoUrl} target="_blank" rel="noopener noreferrer nofollow" aria-label={t('prs.proof')}
                    className="p-1 text-white/35"><ExternalLink size={14} /></a>
                )}
                <span className="text-sm font-black whitespace-nowrap" style={{ color: podium?.color ?? 'rgba(255,255,255,0.75)' }}>
                  {formatScore(r.category, r.score, lang)}
                </span>
              </div>
            )
          })}
          {myRank !== null && myRecord && (
            <div className="mt-2 flex items-center justify-between rounded-2xl px-4 py-3"
              style={{ backgroundColor: 'rgba(var(--accent-rgb), 0.10)', border: '1px solid rgba(var(--accent-rgb), 0.35)' }}>
              <span className="text-sm font-bold text-white">{t('prs.your_rank', { rank: myRank })}</span>
              <span className="text-sm font-black text-brand-green">{formatScore(myRecord.category, myRecord.score, lang)}</span>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

// ── Recent (everyone) ─────────────────────────────────────────────────────────

function RecentView({ uid, refreshKey }: { uid: string | null; refreshKey: number }) {
  const { t } = useLanguage()
  const catalog = usePRCatalog()
  const [allRows, setRows] = useState<PRRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [failed, setFailed] = useState(false)
  const [retry, setRetry] = useState(0)
  const rows = allRows.filter(r => catalog.list.some(e => e.id === r.exerciseId))

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setFailed(false)
    getRecentPRs()
      .then(r => { if (!cancelled) setRows(r) })
      .catch(() => { if (!cancelled) setFailed(true) })
      .finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [refreshKey, retry])

  if (loading) return <Spinner />
  if (failed) {
    return (
      <Empty icon={<Flame size={22} className="text-white/25" />} title={t('prs.load_error')}>
        <button onClick={() => setRetry(r => r + 1)} className="mt-4 h-9 px-4 rounded-full bg-white/8 text-white/70 text-xs font-bold">{t('prs.retry')}</button>
      </Empty>
    )
  }
  if (rows.length === 0) return <Empty icon={<Flame size={22} className="text-white/25" />} title={t('prs.empty_recent')} />
  return (
    <div className="flex flex-col gap-3">
      {rows.map(r => <PRFeedCard key={r.id} record={r} uid={uid} />)}
    </div>
  )
}

function PRFeedCard({ record, uid }: { record: PRRecord; uid: string | null }) {
  const { t, lang } = useLanguage()
  const router = useRouter()
  const { showToast } = useToast()
  const [reactedBy, setReactedBy] = useState<string[]>(record.reactedBy ?? [])
  const [busy, setBusy] = useState(false)
  const mine = record.userId === uid
  const fired = uid !== null && reactedBy.includes(uid)
  const color = CAT_COLOR[record.category as PRCategory]
  const prev = record.history?.length ? record.history[record.history.length - 1].score : null
  const catalog = usePRCatalog()
  const name = exerciseName(record.exerciseId, lang, catalog.byId)
  const scoreText = formatScore(record.category, record.score, lang)

  async function fire() {
    if (!uid) { router.push('/register'); return } // visitors: 🔥 needs an account
    if (busy || mine) return
    setBusy(true)
    const next = !fired
    setReactedBy(list => next ? [...list, uid] : list.filter(x => x !== uid))
    try {
      await toggleFire(record, uid, next)
    } catch {
      setReactedBy(list => next ? list.filter(x => x !== uid) : [...list, uid])
    } finally {
      setBusy(false)
    }
  }

  async function share() {
    const text = t('prs.share', { score: scoreText, name })
    try {
      if (navigator.share) await navigator.share({ text, url: `${window.location.origin}/records` })
      else { await navigator.clipboard.writeText(text); showToast('✓') }
    } catch { /* cancelled */ }
  }

  return (
    <div className="rounded-2xl p-4" style={{ backgroundColor: 'var(--app-surface)', border: `1px solid ${color}26` }}>
      <div className="flex items-center gap-2.5 mb-3">
        <Link href={mine ? '/profile' : `/profile/${record.userId}`} className="flex items-center gap-2.5 min-w-0 flex-1">
          <UserAvatar src={record.photoUrl} name={record.displayName} size={32} />
          <div className="min-w-0">
            <p className="text-sm font-semibold text-white/90 truncate">{record.displayName}</p>
            <p className="text-[11px] text-white/35">{timeAgo(record.updatedAt?.toMillis(), t)}</p>
          </div>
        </Link>
        <ExerciseIcon exerciseId={record.exerciseId} category={record.category as PRCategory} size={36} style={{ color }} />
      </div>
      <p className="text-[11px] font-bold uppercase tracking-wider text-white/45">{name}</p>
      <div className="flex items-end gap-2">
        <p className="text-3xl font-black tracking-tight" style={{ color }}>{scoreText}</p>
        {prev !== null && (
          <p className="text-[11px] text-white/40 mb-1.5 flex items-center gap-1">
            <TrendingUp size={11} className="text-brand-green" /> {t('prs.from', { score: formatScore(record.category, prev, lang) })}
          </p>
        )}
      </div>
      <div className="flex items-center gap-1.5 mt-3">
        {record.videoUrl && (
          <a href={record.videoUrl} target="_blank" rel="noopener noreferrer nofollow"
            className="h-7 px-2.5 rounded-full bg-white/5 text-[11px] font-semibold text-white/60 flex items-center gap-1">
            <ExternalLink size={12} /> {t('prs.proof')}
          </a>
        )}
        <div className="ml-auto flex items-center gap-1.5">
          <button onClick={fire} disabled={busy || mine} aria-pressed={fired} aria-label="🔥"
            className={`h-7 px-2.5 rounded-full text-[11px] font-bold flex items-center gap-1 transition-colors ${fired ? 'bg-orange-500/20 text-orange-400' : reactedBy.length > 0 ? 'bg-orange-500/10 text-orange-400' : 'bg-white/5 text-white/40'} ${mine ? 'cursor-default' : ''}`}>
            <Flame size={13} className={fired ? 'fill-current' : ''} />
            {reactedBy.length > 0 && reactedBy.length}
          </button>
          <button onClick={share} aria-label="Share" className="w-7 h-7 rounded-full bg-white/5 text-white/40 flex items-center justify-center">
            <Share2 size={12} />
          </button>
        </div>
      </div>
    </div>
  )
}

// ── Small pieces ──────────────────────────────────────────────────────────────

function Spinner() {
  return (
    <div className="flex justify-center py-12">
      <div className="w-6 h-6 border-2 border-brand-green border-t-transparent rounded-full animate-spin" />
    </div>
  )
}

function Empty({ icon, title, sub, children }: { icon: React.ReactNode; title: string; sub?: string; children?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center text-center py-12">
      <div className="w-14 h-14 rounded-full bg-white/5 flex items-center justify-center mb-3">{icon}</div>
      <p className="text-sm font-bold text-white/60">{title}</p>
      {sub && <p className="text-xs text-white/35 mt-1 max-w-xs">{sub}</p>}
      {children}
    </div>
  )
}

function timeAgo(ms: number | undefined, t: (k: string, v?: Record<string, string | number>) => string): string {
  if (!ms) return ''
  const s = Math.max(0, Math.floor((Date.now() - ms) / 1000))
  if (s < 60) return t('prs.just_now')
  if (s < 3600) return t('prs.min_ago', { n: Math.floor(s / 60) })
  if (s < 86400) return t('prs.h_ago', { n: Math.floor(s / 3600) })
  if (s < 30 * 86400) return t('prs.d_ago', { n: Math.floor(s / 86400) })
  return new Date(ms).toLocaleDateString()
}
