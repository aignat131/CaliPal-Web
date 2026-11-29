'use client'

import { useState } from 'react'
import { deleteDoc, doc, serverTimestamp, setDoc } from 'firebase/firestore'
import { db } from '@/lib/firebase/firestore'
import { useToast } from '@/lib/context/ToastContext'
import { weekDays, weekRangeLabel } from '@/lib/schedule/week'
import { importSplit, LIMITS, normalizeDays, type PlanDay, type PlanExercise, type WorkoutWeek } from '@/lib/schedule/workoutPlan'
import { areaCls, fieldCls } from './Section'
import { ArrowDown, ArrowUp, ClipboardPaste, Copy, Plus, Trash2, X } from 'lucide-react'

const emptyExercise = (): PlanExercise => ({ name: '', prescription: '', rest: '', notes: '' })
const cls = fieldCls.replace('h-10', 'h-9')

/** Coach editor for one week of a member's plan. Paste from Excel, copy last week, or edit by hand. */
export function WorkoutPlanEditor({ communityId, uid, weekKey, initial, previous, coachUid, coachName, onDone }: {
  communityId: string
  uid: string
  weekKey: string
  initial: WorkoutWeek | null
  previous: WorkoutWeek | null
  coachUid: string
  coachName: string
  onDone: () => void
}) {
  const { showToast } = useToast()
  const [note, setNote] = useState(initial?.note ?? '')
  const [days, setDays] = useState<PlanDay[]>(initial?.days ?? [])
  const [paste, setPaste] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const labels = weekDays(weekKey)
  const ref = doc(db, 'communities', communityId, 'memberPlans', uid, 'workoutWeeks', weekKey)

  const update = (d: number, fn: (p: PlanDay) => PlanDay) => setDays(prev => prev.map(p => (p.day === d ? fn(p) : p)))
  const toggleDay = (d: number) => setDays(prev => prev.some(p => p.day === d)
    ? prev.filter(p => p.day !== d)
    : [...prev, { day: d, focus: '', duration: '', exercises: [emptyExercise()] }].sort((a, b) => a.day - b.day))

  function runImport() {
    const r = importSplit(paste ?? '')
    if (!r.ok) { showToast(r.error, 'error'); return }
    setDays(r.days)
    if (r.note && !note.trim()) setNote(r.note)
    setPaste(null)
    showToast(`Am importat ${r.days.length} zile.`, 'success')
  }

  async function save() {
    const clean = normalizeDays(days)
    setSaving(true)
    try {
      await setDoc(ref, {
        note: note.trim().slice(0, LIMITS.note),
        days: clean,
        doneDays: initial?.doneDays ?? {},
        assignedBy: coachUid,
        assignedByName: coachName,
        updatedAt: serverTimestamp(),
      })
      onDone()
    } catch {
      showToast('Nu am putut salva planul.', 'error')
    } finally {
      setSaving(false)
    }
  }

  async function remove() {
    if (!confirm(`Ștergi planul pentru ${weekRangeLabel(weekKey)}?`)) return
    try { await deleteDoc(ref); onDone() } catch { showToast('Nu am putut șterge.', 'error') }
  }

  return (
    <div className="rounded-2xl p-4 flex flex-col gap-3" style={{ backgroundColor: 'var(--app-surface)' }}>
      <div className="flex items-center gap-2">
        <p className="text-sm font-black text-white flex-1">Plan {weekRangeLabel(weekKey)}</p>
        <button onClick={onDone} aria-label="Închide" className="w-8 h-8 rounded-lg flex items-center justify-center text-white/50 hover:bg-white/8"><X size={15} /></button>
      </div>

      <div className="flex gap-2">
        <button onClick={() => setPaste(paste === null ? '' : null)}
          className="flex-1 h-9 rounded-xl border border-white/15 text-xs font-bold text-white/70 flex items-center justify-center gap-1.5">
          <ClipboardPaste size={13} /> Lipește din Excel
        </button>
        {previous && previous.days.length > 0 && (
          <button onClick={() => { setDays(previous.days.map(d => ({ ...d, exercises: d.exercises.map(e => ({ ...e })) }))); if (!note.trim()) setNote(previous.note) }}
            className="flex-1 h-9 rounded-xl border border-white/15 text-xs font-bold text-white/70 flex items-center justify-center gap-1.5">
            <Copy size={13} /> Copiază {weekRangeLabel(previous.weekKey)}
          </button>
        )}
      </div>

      {paste !== null && (
        <div className="flex flex-col gap-2 rounded-xl p-3 bg-white/4 border border-white/8">
          <p className="text-[11px] text-white/50 leading-snug">
            Selectează în Excel rândurile cu coloanele <b>Zi · Focus · Exercițiu · Seturi × rep · Pauză · Note</b>, copiază (Ctrl+C) și lipește aici. Înlocuiește zilele de mai jos.
          </p>
          <textarea value={paste} onChange={e => setPaste(e.target.value)} rows={5} className={`${areaCls} font-mono text-[11px]`}
            placeholder={'Luni 30.11, 2 ore\tPush A\tHandstand la perete\t5 × 30 sec\t90 s\t…'} />
          <button onClick={runImport} disabled={!paste.trim()}
            className="h-9 rounded-xl bg-brand-green text-black text-xs font-black disabled:opacity-40">Importă</button>
        </div>
      )}

      <textarea value={note} onChange={e => setNote(e.target.value)} maxLength={LIMITS.note} rows={2}
        placeholder="Notă pentru săptămână (ex: antrenamente acasă, ~100 tracțiuni la pull)" className={areaCls} />

      {/* Which days */}
      <div className="grid grid-cols-7 gap-1">
        {labels.map(l => {
          const on = days.some(p => p.day === l.index)
          return (
            <button key={l.index} onClick={() => toggleDay(l.index)} aria-pressed={on}
              className={`rounded-lg py-1.5 text-[11px] font-bold ${on ? 'bg-brand-green text-black' : 'bg-white/6 text-white/45'}`}>
              {l.short}
            </button>
          )
        })}
      </div>

      {days.length === 0 && <p className="text-xs text-white/40 text-center py-2">Alege zilele de antrenament sau lipește planul din Excel.</p>}

      {days.map(p => (
        <div key={p.day} className="rounded-xl p-3 bg-white/4 border border-white/8 flex flex-col gap-2">
          <p className="text-xs font-black text-white">{labels[p.day].name} {labels[p.day].dayMonth}</p>
          <div className="grid grid-cols-[1fr_96px] gap-2">
            <input value={p.focus} onChange={e => update(p.day, x => ({ ...x, focus: e.target.value }))} maxLength={LIMITS.focus} placeholder="Focus (ex: Push A)" className={cls} />
            <input value={p.duration} onChange={e => update(p.day, x => ({ ...x, duration: e.target.value }))} maxLength={LIMITS.duration} placeholder="Durată" className={cls} />
          </div>
          {p.exercises.map((e, i) => {
            const setEx = (patch: Partial<PlanExercise>) =>
              update(p.day, x => ({ ...x, exercises: x.exercises.map((y, j) => (j === i ? { ...y, ...patch } : y)) }))
            const move = (dir: -1 | 1) => update(p.day, x => {
              const ex = [...x.exercises]
              const j = i + dir
              if (j < 0 || j >= ex.length) return x;
              [ex[i], ex[j]] = [ex[j], ex[i]]
              return { ...x, exercises: ex }
            })
            return (
              <div key={i} className="flex flex-col gap-1.5 pt-2 border-t border-white/6">
                <div className="flex gap-1.5">
                  <input value={e.name} onChange={ev => setEx({ name: ev.target.value })} maxLength={LIMITS.name} placeholder={`Exercițiu ${i + 1}`} className={`${cls} flex-1`} />
                  <button onClick={() => move(-1)} disabled={i === 0} aria-label="Mută sus" className="w-8 h-9 rounded-lg text-white/40 flex items-center justify-center disabled:opacity-20"><ArrowUp size={13} /></button>
                  <button onClick={() => move(1)} disabled={i === p.exercises.length - 1} aria-label="Mută jos" className="w-8 h-9 rounded-lg text-white/40 flex items-center justify-center disabled:opacity-20"><ArrowDown size={13} /></button>
                  <button onClick={() => update(p.day, x => ({ ...x, exercises: x.exercises.filter((_, j) => j !== i) }))} aria-label="Șterge exercițiul"
                    className="w-8 h-9 rounded-lg text-red-400/60 flex items-center justify-center"><Trash2 size={13} /></button>
                </div>
                <div className="grid grid-cols-[1fr_80px] gap-1.5">
                  <input value={e.prescription} onChange={ev => setEx({ prescription: ev.target.value })} maxLength={LIMITS.prescription} placeholder="Seturi × rep (ex: 4 × 8–10)" className={cls} />
                  <input value={e.rest} onChange={ev => setEx({ rest: ev.target.value })} maxLength={LIMITS.rest} placeholder="Pauză" className={cls} />
                </div>
                <input value={e.notes} onChange={ev => setEx({ notes: ev.target.value })} maxLength={LIMITS.notes} placeholder="Note (opțional)" className={cls} />
              </div>
            )
          })}
          <button onClick={() => update(p.day, x => ({ ...x, exercises: [...x.exercises, emptyExercise()] }))}
            disabled={p.exercises.length >= LIMITS.exercises}
            className="self-start text-xs font-bold text-brand-green flex items-center gap-1 disabled:opacity-40"><Plus size={12} /> Exercițiu</button>
        </div>
      ))}

      <p className="text-[11px] text-white/35 text-center">
        Salvarea nu trimite notificare. Când ești gata, apasă „Anunță membrul” sub plan.
      </p>
      <div className="flex gap-2">
        {initial && (
          <button onClick={() => void remove()} aria-label="Șterge planul" className="w-10 h-10 rounded-xl border border-red-400/30 text-red-400/70 flex items-center justify-center"><Trash2 size={14} /></button>
        )}
        <button onClick={onDone} className="flex-1 h-10 rounded-xl border border-white/15 text-sm text-white/60">Anulează</button>
        <button onClick={() => void save()} disabled={saving}
          className="flex-1 h-10 rounded-xl bg-brand-green text-black text-sm font-black disabled:opacity-40">{saving ? '…' : 'Salvează'}</button>
      </div>
    </div>
  )
}
