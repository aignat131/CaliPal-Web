'use client'

import { useEffect, useMemo, useState } from 'react'
import { collection, doc, onSnapshot, updateDoc, type Timestamp } from 'firebase/firestore'
import { db } from '@/lib/firebase/firestore'
import { useToast } from '@/lib/context/ToastContext'
import { addWeeks, currentWeekStart, todayKey, weekDays, weekRangeLabel } from '@/lib/schedule/week'
import {
  initialDay, initialWeek, isWarmupOrCooldown, normalizeDays, splitPrescription, type PlanDay, type WorkoutWeek,
} from '@/lib/schedule/workoutPlan'
import { WorkoutPlanEditor } from './WorkoutPlanEditor'
import { callApi, apiErrorMessage } from '@/lib/schedule/client'
import { CalendarDays, Check, ChevronLeft, ChevronRight, Clock, Dumbbell, Pencil, Plus, Timer, BellRing } from 'lucide-react'

function toWeek(id: string, x: Record<string, unknown>): WorkoutWeek {
  return {
    weekKey: id,
    note: typeof x.note === 'string' ? x.note : '',
    days: normalizeDays(x.days),
    doneDays: (x.doneDays as Record<string, boolean>) ?? {},
    assignedByName: (x.assignedByName as string) ?? '',
    updatedAtMs: (x.updatedAt as Timestamp | undefined)?.toMillis?.() ?? null,
  }
}

/**
 * The member's weekly workout plan from the coach: week switcher, day strip
 * and the selected day's exercises (sets × reps, rest, notes).
 */
export function WorkoutPlanSection({ communityId, uid, isOwner, canAssign, coachUid, coachName }: {
  communityId: string
  uid: string
  isOwner: boolean
  canAssign: boolean
  coachUid: string
  coachName: string
}) {
  const { showToast } = useToast()
  const [weeks, setWeeks] = useState<Map<string, WorkoutWeek> | null>(null)
  const [weekKey, setWeekKey] = useState<string | null>(null)
  const [day, setDay] = useState<number | null>(null)
  const [editing, setEditing] = useState(false)
  const [notifying, setNotifying] = useState(false)
  const [notified, setNotified] = useState<Set<string>>(new Set())
  const thisWeek = currentWeekStart()

  useEffect(() => onSnapshot(collection(db, 'communities', communityId, 'memberPlans', uid, 'workoutWeeks'), snap => {
    setWeeks(new Map(snap.docs.map(d => [d.id, toWeek(d.id, d.data())])))
  }, () => setWeeks(new Map())), [communityId, uid])

  // Pick the first week once data arrives
  useEffect(() => {
    if (weeks && weekKey === null) setWeekKey(initialWeek([...weeks.keys()], thisWeek))
  }, [weeks, weekKey, thisWeek])

  const week = weekKey ? weeks?.get(weekKey) ?? null : null
  const days = useMemo(() => (weekKey ? weekDays(weekKey) : []), [weekKey])
  const todayIndex = days.findIndex(d => d.dateKey === todayKey())
  const todayIdx = todayIndex >= 0 ? todayIndex : null

  // Pick the day when the week changes
  useEffect(() => {
    if (weekKey) setDay(initialDay(week?.days ?? [], todayIdx))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [weekKey, week === null])

  const plannedKeys = weeks ? [...weeks.keys()].sort() : []
  const selected: PlanDay | undefined = week?.days.find(d => d.day === day)
  const doneCount = week ? week.days.filter(d => week.doneDays[String(d.day)]).length : 0

  async function toggleDone(d: number) {
    if (!week || !weekKey) return
    const next = !week.doneDays[String(d)]
    setWeeks(prev => {
      if (!prev) return prev
      const m = new Map(prev)
      m.set(weekKey, { ...week, doneDays: { ...week.doneDays, [String(d)]: next } })
      return m
    })
    try {
      await updateDoc(doc(db, 'communities', communityId, 'memberPlans', uid, 'workoutWeeks', weekKey), { [`doneDays.${d}`]: next })
    } catch {
      showToast('Nu am putut salva.', 'error')
    }
  }

  async function notifyMember() {
    if (!weekKey) return
    setNotifying(true)
    const res = await callApi(`/api/community/${communityId}/members/${uid}/workout-plan`, { weekKey })
    setNotifying(false)
    if (res.ok) {
      setNotified(prev => new Set(prev).add(weekKey))
      showToast('Membrul a fost anunțat.', 'success')
    } else {
      showToast(res.reason === 'cooldown' ? 'L-ai anunțat deja acum câteva minute.' : apiErrorMessage(res.reason), 'error')
    }
  }

  const header = (
    <div className="flex items-center gap-2 px-1">
      <p className="text-[10px] font-bold text-white/35 tracking-widest flex items-center gap-1.5 flex-1">
        <CalendarDays size={11} />PLAN DE ANTRENAMENT
      </p>
      {canAssign && !editing && weekKey && (
        <button onClick={() => setEditing(true)} className="text-xs font-bold text-brand-green flex items-center gap-1">
          {week ? <><Pencil size={12} /> Editează</> : <><Plus size={12} /> Creează</>}
        </button>
      )}
    </div>
  )

  if (weeks === null || weekKey === null) {
    return <section className="flex flex-col gap-2">{header}<div className="h-48 rounded-2xl animate-pulse" style={{ backgroundColor: 'var(--app-surface)' }} /></section>
  }

  if (editing) {
    return (
      <section className="flex flex-col gap-2">
        {header}
        <WorkoutPlanEditor communityId={communityId} uid={uid} weekKey={weekKey} initial={week}
          previous={weeks.get(addWeeks(weekKey, -1)) ?? (plannedKeys.filter(k => k < weekKey).map(k => weeks.get(k)!).pop() ?? null)}
          coachUid={coachUid} coachName={coachName} onDone={() => setEditing(false)} />
      </section>
    )
  }

  const weekBadge = weekKey === thisWeek ? 'Săptămâna asta'
    : weekKey === addWeeks(thisWeek, 1) ? 'Săptămâna viitoare'
      : weekKey === addWeeks(thisWeek, -1) ? 'Săptămâna trecută' : null

  return (
    <section className="flex flex-col gap-2">
      {header}
      <div className="rounded-2xl overflow-hidden" style={{ backgroundColor: 'var(--app-surface)' }}>
        {/* Week switcher */}
        <div className="flex items-center gap-2 px-3 pt-3">
          <button onClick={() => setWeekKey(addWeeks(weekKey, -1))} aria-label="Săptămâna anterioară"
            className="w-9 h-9 rounded-full bg-white/6 flex items-center justify-center text-white/60 hover:bg-white/10">
            <ChevronLeft size={16} />
          </button>
          <div className="flex-1 text-center">
            <p className="text-sm font-black text-white">{weekRangeLabel(weekKey)}</p>
            <p className="text-[11px] text-white/40">
              {weekBadge ?? ' '}
              {week && week.days.length > 0 && ` · ${doneCount}/${week.days.length} făcute`}
            </p>
          </div>
          <button onClick={() => setWeekKey(addWeeks(weekKey, 1))} aria-label="Săptămâna următoare"
            className="w-9 h-9 rounded-full bg-white/6 flex items-center justify-center text-white/60 hover:bg-white/10">
            <ChevronRight size={16} />
          </button>
        </div>

        {!week || week.days.length === 0 ? (
          <div className="px-4 py-8 text-center">
            <Dumbbell size={26} className="text-white/15 mx-auto mb-2" />
            <p className="text-sm text-white/50">
              {canAssign ? 'Niciun plan pentru săptămâna asta.' : 'Antrenorul nu ți-a pus încă un plan pentru săptămâna asta.'}
            </p>
            {plannedKeys.length > 0 && (
              <button onClick={() => setWeekKey(initialWeek(plannedKeys, thisWeek))} className="mt-3 text-xs font-bold text-brand-green">
                Mergi la cel mai apropiat plan
              </button>
            )}
          </div>
        ) : (
          <>
            {week.note && (
              <p className="mx-3 mt-3 text-[12px] leading-relaxed text-white/60 whitespace-pre-line rounded-xl px-3 py-2 bg-white/4 border border-white/6">
                {week.note}
              </p>
            )}

            {/* Day strip */}
            <div className="grid grid-cols-7 gap-1 px-3 pt-3">
              {days.map(d => {
                const plan = week.days.find(p => p.day === d.index)
                const isSel = d.index === day
                const isDone = !!week.doneDays[String(d.index)]
                return (
                  <button key={d.index} onClick={() => setDay(d.index)} aria-pressed={isSel}
                    aria-label={`${d.name} ${d.dayMonth}${plan ? `, ${plan.focus || 'antrenament'}` : ', odihnă'}`}
                    className={`relative flex flex-col items-center gap-0.5 rounded-xl py-2 transition-colors ${
                      isSel ? 'bg-brand-green text-black' : plan ? 'bg-white/7 text-white hover:bg-white/10' : 'text-white/30 hover:bg-white/5'}`}>
                    <span className={`text-[10px] font-bold ${isSel ? 'text-black/70' : ''}`}>{d.short}</span>
                    <span className="text-[13px] font-black leading-none">{d.dayMonth.slice(0, 2)}</span>
                    <span className={`mt-0.5 w-1.5 h-1.5 rounded-full ${
                      !plan ? 'bg-transparent' : isDone ? (isSel ? 'bg-black' : 'bg-brand-green') : isSel ? 'bg-black/40' : 'bg-white/35'}`} />
                    {d.index === todayIdx && !isSel && <span className="absolute top-1 right-1 w-1 h-1 rounded-full bg-brand-green" />}
                  </button>
                )
              })}
            </div>

            {/* Selected day */}
            <div className="p-3">
              {!selected ? (
                <div className="rounded-xl py-8 text-center bg-white/3">
                  <p className="text-sm font-bold text-white/60">Zi de odihnă</p>
                  <p className="text-[12px] text-white/35 mt-0.5">Recuperarea face parte din antrenament.</p>
                </div>
              ) : (
                <DayCard plan={selected} dayLabel={`${days[selected.day].name} ${days[selected.day].dayMonth}`}
                  done={!!week.doneDays[String(selected.day)]} canTick={isOwner} onToggle={() => void toggleDone(selected.day)} />
              )}
              {week.assignedByName && (
                <p className="text-[11px] text-white/30 mt-3 text-center">Plan de la {week.assignedByName}</p>
              )}
              {canAssign && !isOwner && (
                <button onClick={() => void notifyMember()} disabled={notifying || notified.has(weekKey)}
                  className="mt-3 w-full h-10 rounded-xl border border-brand-green/40 text-brand-green text-xs font-black flex items-center justify-center gap-1.5 disabled:opacity-50">
                  {notified.has(weekKey)
                    ? <><Check size={14} /> Anunțat</>
                    : <><BellRing size={14} /> {notifying ? 'Se trimite…' : 'Anunță membrul că planul e gata'}</>}
                </button>
              )}
            </div>
          </>
        )}
      </div>
    </section>
  )
}

function DayCard({ plan, dayLabel, done, canTick, onToggle }: {
  plan: PlanDay
  dayLabel: string
  done: boolean
  canTick: boolean
  onToggle: () => void
}) {
  let n = 0
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-start gap-2">
        <div className="flex-1 min-w-0">
          <p className="text-[11px] text-white/40">{dayLabel}</p>
          <p className="text-lg font-black text-white leading-tight">{plan.focus || 'Antrenament'}</p>
        </div>
        {plan.duration && (
          <span className="shrink-0 mt-1 text-[11px] font-bold px-2.5 py-1 rounded-full bg-white/7 text-white/70 flex items-center gap-1">
            <Clock size={11} />{plan.duration}
          </span>
        )}
      </div>

      <ol className="flex flex-col gap-1.5">
        {plan.exercises.map((e, i) => {
          const soft = isWarmupOrCooldown(e.name)
          const split = splitPrescription(e.prescription)
          if (!soft) n++
          return (
            <li key={i} className={`rounded-xl px-3 py-2.5 flex items-start gap-3 ${soft ? 'bg-white/3' : 'bg-white/6'}`}>
              <span className={`shrink-0 w-6 h-6 rounded-full text-[11px] font-black flex items-center justify-center mt-0.5 ${
                soft ? 'bg-white/6 text-white/35' : 'bg-brand-green/15 text-brand-green'}`}>
                {soft ? '·' : n}
              </span>
              <div className="flex-1 min-w-0">
                <p className={`text-sm font-bold leading-snug ${soft ? 'text-white/55' : 'text-white'}`}>{e.name}</p>
                {e.rest && (
                  <p className="text-[11px] text-white/40 flex items-center gap-1 mt-0.5"><Timer size={11} />Pauză {e.rest}</p>
                )}
                {e.notes && <p className="text-[12px] text-white/45 mt-1 italic leading-snug">{e.notes}</p>}
              </div>
              {e.prescription && (
                split ? (
                  <div className="shrink-0 text-right">
                    <p className="text-base font-black text-white leading-none">{split.sets}<span className="text-white/40 text-sm"> ×</span></p>
                    <p className="text-[12px] font-bold text-brand-green mt-0.5 max-w-[96px] leading-tight">{split.reps}</p>
                  </div>
                ) : (
                  <span className="shrink-0 text-[12px] font-bold text-white/55 mt-0.5">{e.prescription}</span>
                )
              )}
            </li>
          )
        })}
      </ol>

      {canTick && (
        <button onClick={onToggle}
          className={`h-11 rounded-xl text-sm font-black flex items-center justify-center gap-1.5 transition-colors ${
            done ? 'bg-brand-green/15 text-brand-green border border-brand-green/40' : 'bg-brand-green text-black'}`}>
          <Check size={15} />{done ? 'Făcut — apasă ca să anulezi' : 'Am făcut antrenamentul'}
        </button>
      )}
      {!canTick && done && (
        <p className="text-[12px] font-bold text-brand-green flex items-center gap-1 justify-center"><Check size={13} />Făcut</p>
      )}
    </div>
  )
}
