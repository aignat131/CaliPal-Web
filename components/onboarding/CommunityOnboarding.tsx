'use client'

import { useEffect, useRef, useState } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import Image from 'next/image'
import type { User } from 'firebase/auth'
import {
  collection, doc, getDoc, getDocs, limit, orderBy, query, serverTimestamp, Timestamp, updateDoc,
} from 'firebase/firestore'
import { MapPin, Users, X } from 'lucide-react'
import { db } from '@/lib/firebase/firestore'
import { useT } from '@/lib/context/LanguageContext'
import { useToast } from '@/lib/context/ToastContext'
import { useFocusTrap } from '@/lib/hooks/useFocusTrap'
import { joinCommunityAsMember, distanceKm } from '@/lib/community/join'
import type { CommunityDoc } from '@/types'

/** Communities further than this aren't "in your town" */
const NEARBY_KM = 30
/** If they still haven't joined a community this long after onboarding, email them */
const NUDGE_DELAY_MS = 3 * 60 * 60 * 1000
const NEW_ACCOUNT_MS = 7 * 24 * 60 * 60 * 1000
// Pages where a popup would get in the way (already looking for a community / mid-workout)
const SKIP_PATHS = ['/community', '/workout', '/battle', '/event', '/admin']

type Step = 'ask' | 'finding' | 'suggest' | 'none' | 'denied'
type Suggestion = CommunityDoc & { km: number }

const doneKey = (uid: string) => `calipal_comm_onboarding_${uid}`
export const onboardingDoneKey = doneKey

/**
 * Shown once to a signed-in user who isn't in any community yet:
 *   1. explain why we want their location (finding a community in their town),
 *   2. suggest the most populated community nearby ("know them? join here?").
 * It also schedules a one-off reminder email (sent by the `sendCommunityNudges`
 * Cloud Function) in case they still haven't joined a few hours later.
 */
export function CommunityOnboarding({ user, enabled }: { user: User | null; enabled: boolean }) {
  const t = useT()
  const { showToast } = useToast()
  const router = useRouter()
  const pathname = usePathname()
  const [open, setOpen] = useState(false)
  const [step, setStep] = useState<Step>('ask')
  const [suggestion, setSuggestion] = useState<Suggestion | null>(null)
  const [joining, setJoining] = useState(false)
  const checkedRef = useRef<string | null>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  useFocusTrap(panelRef, open)

  const skipHere = SKIP_PATHS.some(p => pathname === p || pathname.startsWith(p + '/'))

  // Decide (once per user per page load) whether onboarding applies
  useEffect(() => {
    if (!user || !enabled || skipHere) return
    if (checkedRef.current === user.uid) return
    try { if (localStorage.getItem(doneKey(user.uid))) return } catch { return }
    let cancelled = false
    const timer = setTimeout(async () => {
      checkedRef.current = user.uid
      try {
        const snap = await getDoc(doc(db, 'users', user.uid))
        const data = snap.data()
        if (cancelled) { checkedRef.current = null; return }
        if (!data) return
        const joined: string[] = data.joinedCommunityIds ?? []
        if (joined.length > 0 || data.communityOnboardingAt) {
          try { localStorage.setItem(doneKey(user.uid), '1') } catch { /* */ }
          return
        }
        try { localStorage.setItem(doneKey(user.uid), '1') } catch { /* */ }
        const patch: Record<string, unknown> = { communityOnboardingAt: serverTimestamp() }
        // Reminder email only for genuinely new accounts (older ones just get this popup)
        const createdMs = data.createdAt?.toMillis?.() ?? 0
        if (!data.communityNudgeSentAt && createdMs > Date.now() - NEW_ACCOUNT_MS) {
          patch.communityNudgeAt = Timestamp.fromMillis(Date.now() + NUDGE_DELAY_MS)
        }
        updateDoc(doc(db, 'users', user.uid), patch).catch(() => {})
        setOpen(true)
        // Location already allowed? Skip the explanation and go straight to the search.
        try {
          const perm = await navigator.permissions?.query({ name: 'geolocation' as PermissionName })
          if (perm?.state === 'granted') locate()
        } catch { /* Permissions API missing (older iOS) — keep the explanation step */ }
      } catch { /* offline — try again next visit */ checkedRef.current = null }
    }, 1500)
    return () => { cancelled = true; clearTimeout(timer) }
  }, [user, enabled, skipHere]) // eslint-disable-line react-hooks/exhaustive-deps

  function close() {
    setOpen(false)
  }

  function locate() {
    if (!('geolocation' in navigator)) { setStep('denied'); return }
    setStep('finding')
    navigator.geolocation.getCurrentPosition(
      pos => { findNearest(pos.coords.latitude, pos.coords.longitude) },
      () => setStep('denied'),
      { enableHighAccuracy: false, timeout: 15000, maximumAge: 10 * 60 * 1000 },
    )
  }

  async function findNearest(lat: number, lng: number) {
    try {
      const snap = await getDocs(query(collection(db, 'communities'), orderBy('memberCount', 'desc'), limit(200)))
      const nearby = snap.docs
        .map(d => ({ id: d.id, ...d.data() }) as CommunityDoc)
        .filter(c => typeof c.latitude === 'number' && typeof c.longitude === 'number' && (c.latitude || c.longitude))
        .map(c => ({ ...c, km: distanceKm(lat, lng, c.latitude, c.longitude) }))
        .filter(c => c.km <= NEARBY_KM)
        .sort((a, b) => (b.memberCount ?? 0) - (a.memberCount ?? 0) || a.km - b.km)
      const best = nearby[0] ?? null
      setSuggestion(best)
      setStep(best ? 'suggest' : 'none')
      // The reminder email (if it goes out) suggests this same community
      if (best && user) {
        updateDoc(doc(db, 'users', user.uid), { communityNudgeCommunityId: best.id }).catch(() => {})
      }
    } catch {
      setStep('none')
    }
  }

  async function join() {
    if (!user || !suggestion || joining) return
    setJoining(true)
    try {
      await joinCommunityAsMember(user, suggestion.id)
      showToast(t('community.joined_title', { name: suggestion.name }))
      setOpen(false)
      router.push(`/community/${suggestion.id}`)
    } catch {
      showToast(t('onboard.join_error'), 'error')
    } finally {
      setJoining(false)
    }
  }

  function go(href: string) {
    setOpen(false)
    router.push(href)
  }

  if (!open || !user) return null

  return (
    <div className="fixed inset-0 z-[550] flex items-end sm:items-center justify-center bg-black/60" onClick={close}>
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        className="w-full max-w-sm rounded-t-3xl sm:rounded-3xl p-6 pb-8"
        style={{ backgroundColor: 'var(--app-surface)', paddingBottom: 'calc(2rem + env(safe-area-inset-bottom))' }}
        onClick={e => e.stopPropagation()}
      >
        <div className="flex justify-end mb-1">
          <button onClick={close} aria-label={t('onboard.later')} className="w-7 h-7 rounded-full bg-white/8 flex items-center justify-center">
            <X size={13} className="text-white/50" />
          </button>
        </div>

        {step === 'ask' && (
          <>
            <Header icon={<MapPin size={24} className="text-brand-green" />} title={t('onboard.loc_title')} body={t('onboard.loc_body')} />
            <Actions
              primary={{ label: t('onboard.loc_allow'), onClick: locate }}
              secondary={{ label: t('onboard.later'), onClick: close }}
            />
          </>
        )}

        {step === 'finding' && (
          <div className="flex flex-col items-center gap-4 py-8">
            <div className="w-8 h-8 border-2 border-brand-green border-t-transparent rounded-full animate-spin" />
            <p className="text-sm text-white/60">{t('onboard.finding')}</p>
          </div>
        )}

        {step === 'suggest' && suggestion && (
          <>
            <p className="text-[11px] font-bold tracking-[1.5px] uppercase text-brand-green text-center mb-3">
              {t('onboard.suggest_label')}
            </p>
            <div className="flex items-center gap-3 p-3 rounded-2xl mb-4" style={{ backgroundColor: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)' }}>
              <div className="relative w-14 h-14 rounded-xl overflow-hidden flex-shrink-0 flex items-center justify-center bg-brand-green/15">
                {suggestion.imageUrl
                  ? <Image src={suggestion.imageUrl} alt="" fill sizes="56px" className="object-cover" />
                  : <span className="text-xl font-black text-brand-green">{suggestion.name.charAt(0).toUpperCase()}</span>}
              </div>
              <div className="min-w-0">
                <p className="font-black text-white truncate">{suggestion.name}</p>
                <p className="text-xs text-white/50 flex items-center gap-1 mt-0.5">
                  <Users size={12} /> {suggestion.memberCount ?? 0}
                  <span className="mx-1">·</span>
                  <MapPin size={12} /> {suggestion.city || suggestion.location || `${formatKm(suggestion.km)} km`}
                </p>
              </div>
            </div>
            <p className="text-sm text-white/70 text-center leading-relaxed mb-6">
              {t('onboard.suggest_body', {
                name: suggestion.name,
                count: String(suggestion.memberCount ?? 0),
                km: formatKm(suggestion.km),
              })}
            </p>
            <Actions
              primary={{ label: joining ? '…' : t('onboard.join'), onClick: join, disabled: joining }}
              secondary={{ label: t('onboard.see_others'), onClick: () => go('/community?browse') }}
              tertiary={{ label: t('onboard.later'), onClick: close }}
            />
          </>
        )}

        {step === 'none' && (
          <>
            <Header icon={<Users size={24} className="text-brand-green" />} title={t('onboard.none_title')} body={t('onboard.none_body')} />
            <Actions
              primary={{ label: t('onboard.browse'), onClick: () => go('/community?browse') }}
              secondary={{ label: t('onboard.create'), onClick: () => go('/community/create') }}
              tertiary={{ label: t('onboard.later'), onClick: close }}
            />
          </>
        )}

        {step === 'denied' && (
          <>
            <Header icon={<MapPin size={24} className="text-white/40" />} title={t('onboard.denied_title')} body={t('onboard.denied_body')} />
            <Actions
              primary={{ label: t('onboard.browse'), onClick: () => go('/community?browse') }}
              secondary={{ label: t('onboard.later'), onClick: close }}
            />
          </>
        )}
      </div>
    </div>
  )
}

function formatKm(km: number) {
  return km < 10 ? km.toFixed(1) : String(Math.round(km))
}

function Header({ icon, title, body }: { icon: React.ReactNode; title: string; body: string }) {
  return (
    <div className="flex flex-col items-center text-center gap-3 mb-6">
      <div className="w-14 h-14 rounded-2xl flex items-center justify-center"
        style={{ backgroundColor: 'rgba(var(--accent-rgb), 0.09)', border: '1px solid rgba(var(--accent-rgb), 0.19)' }}>
        {icon}
      </div>
      <div>
        <p className="font-black text-white text-base">{title}</p>
        <p className="text-sm text-white/55 mt-1.5 leading-relaxed">{body}</p>
      </div>
    </div>
  )
}

type Btn = { label: string; onClick: () => void; disabled?: boolean }
function Actions({ primary, secondary, tertiary }: { primary: Btn; secondary: Btn; tertiary?: Btn }) {
  return (
    <div className="flex flex-col gap-2">
      <button onClick={primary.onClick} disabled={primary.disabled}
        className="w-full h-12 rounded-2xl bg-brand-green text-black font-black text-sm disabled:opacity-60">
        {primary.label}
      </button>
      <button onClick={secondary.onClick}
        className="w-full h-11 rounded-2xl border border-white/15 text-white/80 text-sm font-bold">
        {secondary.label}
      </button>
      {tertiary && (
        <button onClick={tertiary.onClick} className="w-full h-10 rounded-2xl text-white/45 text-sm font-semibold">
          {tertiary.label}
        </button>
      )}
    </div>
  )
}
