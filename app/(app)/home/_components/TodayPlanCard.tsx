'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { doc, onSnapshot, updateDoc } from 'firebase/firestore'
import { Check, ChevronRight, ClipboardList, Clock } from 'lucide-react'
import { db } from '@/lib/firebase/firestore'
import { useToast } from '@/lib/context/ToastContext'
import { currentWeekStart, todayKey, weekDays } from '@/lib/schedule/week'
import { isWarmupOrCooldown, normalizeDays, splitPrescription, type PlanDay } from '@/lib/schedule/workoutPlan'
import type { CommunityDoc } from '@/types'

const PREVIEW = 5

interface TodayPlan {
  communityId: string
  communityName: string
  weekKey: string
  plan: PlanDay
  done: boolean
  coachName: string
}

/**
 * "Antrenamentul de azi" — today's day from the weekly plan the coach wrote
 * for this user, in every community they're in. Nothing shows when no coach
 * has planned today.
 */
export function TodayPlanCards({ uid, communities }: { uid: string; communities: CommunityDoc[] }) {
  const [plans, setPlans] = useState<Record<string, TodayPlan | null>>({})
  const weekKey = currentWeekStart()
  const today = todayKey()
  const dayIndex = weekDays(weekKey).findIndex(d => d.dateKey === today)
  const ids = communities.map(c => c.id).join(',')

  useEffect(() => {
    if (dayIndex < 0) return
    const unsubs = communities.map(c => onSnapshot(
      doc(db, 'communities', c.id, 'memberPlans', uid, 'workoutWeeks', weekKey),
      snap => {
        const x = snap.data()
        const plan = x ? normalizeDays(x.days).find(d => d.day === dayIndex) : undefined
        setPlans(prev => ({
          ...prev,
          [c.id]: plan ? {
            communityId: c.id,
            communityName: c.name,
            weekKey,
            plan,
            done: !!(x?.doneDays as Record<string, boolean> | undefined)?.[String(dayIndex)],
            coachName: (x?.assignedByName as string) ?? '',
          } : null,
        }))
      },
      // Not a member any more / no access — just don't show it
      () => setPlans(prev => ({ ...prev, [c.id]: null })),
    ))
    return () => unsubs.forEach(u => u())
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ids, uid, weekKey, dayIndex])

  const list = communities.map(c => plans[c.id]).filter((p): p is TodayPlan => !!p)
  if (!list.length) return null
  return <>{list.map(p => <TodayPlanCard key={p.communityId} uid={uid} p={p} showCommunity={communities.length > 1} />)}</>
}

function TodayPlanCard({ uid, p, showCommunity }: { uid: string; p: TodayPlan; showCommunity: boolean }) {
  const { showToast } = useToast()
  const [saving, setSaving] = useState(false)
  const [expanded, setExpanded] = useState(false)
  const href = `/community/${p.communityId}/member/${uid}`
  const exercises = expanded ? p.plan.exercises : p.plan.exercises.slice(0, PREVIEW)
  const hidden = p.plan.exercises.length - exercises.length

  async function toggleDone() {
    setSaving(true)
    try {
      await updateDoc(doc(db, 'communities', p.communityId, 'memberPlans', uid, 'workoutWeeks', p.weekKey),
        { [`doneDays.${p.plan.day}`]: !p.done })
    } catch {
      showToast('Nu am putut salva.', 'error')
    } finally {
      setSaving(false)
    }
  }

  return (
    <section className="app-card mb-5" aria-label="Antrenamentul de azi">
      <div className="flex items-start gap-3 mb-3">
        <div className="w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0" style={{ backgroundColor: 'rgba(var(--accent-rgb), 0.12)' }}>
          <ClipboardList size={18} className="text-brand-green" />
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-[10px] font-bold text-brand-green tracking-widest">
            ANTRENAMENTUL DE AZI{showCommunity ? ` · ${p.communityName.toUpperCase()}` : ''}
          </p>
          <p className="text-[17px] font-black text-white leading-tight truncate">{p.plan.focus || 'Antrenament'}</p>
          {p.coachName && <p className="text-[11px] text-white/35 truncate">de la {p.coachName}</p>}
        </div>
        {p.plan.duration && (
          <span className="shrink-0 text-[11px] font-bold px-2.5 py-1 rounded-full bg-white/7 text-white/70 flex items-center gap-1">
            <Clock size={11} />{p.plan.duration}
          </span>
        )}
      </div>

      {exercises.length > 0 && (
        <ul className="flex flex-col mb-3">
          {exercises.map((e, i) => {
            const soft = isWarmupOrCooldown(e.name)
            const split = splitPrescription(e.prescription)
            return (
              <li key={i} className="flex items-baseline gap-3 py-1.5 border-b border-white/5 last:border-b-0">
                <span className={`flex-1 min-w-0 text-sm truncate ${soft ? 'text-white/45' : 'text-white/85 font-semibold'}`}>{e.name}</span>
                {e.prescription && (
                  <span className="shrink-0 text-xs font-bold text-white/60">
                    {split ? <>{split.sets} × <span className="text-brand-green">{split.reps}</span></> : e.prescription}
                  </span>
                )}
              </li>
            )
          })}
          {hidden > 0 && (
            <li>
              <button onClick={() => setExpanded(true)} className="pt-2 text-xs font-bold text-white/40 hover:text-white/60">
                + încă {hidden} {hidden === 1 ? 'exercițiu' : 'exerciții'}
              </button>
            </li>
          )}
        </ul>
      )}

      <div className="flex gap-2">
        <button onClick={() => void toggleDone()} disabled={saving} aria-pressed={p.done}
          className={`flex-1 h-10 rounded-xl text-xs font-black flex items-center justify-center gap-1.5 transition-colors disabled:opacity-60 ${
            p.done ? 'bg-brand-green/15 text-brand-green border border-brand-green/40' : 'bg-brand-green text-black'}`}>
          <Check size={14} />{p.done ? 'Făcut' : 'Am făcut antrenamentul'}
        </button>
        <Link href={href} className="h-10 px-3.5 rounded-xl bg-white/7 text-white/70 text-xs font-bold flex items-center gap-1 hover:bg-white/10">
          Planul <ChevronRight size={14} />
        </Link>
      </div>
    </section>
  )
}
