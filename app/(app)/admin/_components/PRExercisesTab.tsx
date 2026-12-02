'use client'

import { useEffect, useState } from 'react'
import { ArrowDown, ArrowUp, Check, Pencil, Plus, RotateCcw, Trash2, X } from 'lucide-react'
import { useAuth } from '@/lib/hooks/useAuth'
import { useToast } from '@/lib/context/ToastContext'
import { savePRCatalog, usePRCatalog } from '@/lib/records/catalog'
import { CATALOG_LIMITS, makeExerciseId, type PRCategory, type PRExercise } from '@/lib/records/exercises'
import { CAT_COLOR } from '@/app/(app)/records/_components/AddPRSheet'

const CAT_LABEL: Record<PRCategory, string> = {
  reps: 'Repetări',
  static: 'Static (secunde)',
  weighted: 'Cu greutate (kg)',
}

/**
 * Admin → PR: the exercises of the PRs tab. Add, remove (records are kept and
 * can be restored), rename and reorder. Order here = order in the app.
 */
export function PRExercisesTab() {
  const { user } = useAuth()
  const { showToast } = useToast()
  const catalog = usePRCatalog()
  const [draft, setDraft] = useState<PRExercise[]>(catalog.all)
  const [dirty, setDirty] = useState(false)
  const [saving, setSaving] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [form, setForm] = useState({ RO: '', EN: '', category: 'reps' as PRCategory })

  // Follow the stored list while nothing is being edited here
  useEffect(() => { if (!dirty) setDraft(catalog.all) }, [catalog.all, dirty])

  const visible = draft.filter(e => !e.hidden)
  const removed = draft.filter(e => e.hidden)

  function change(next: PRExercise[]) {
    setDraft(next)
    setDirty(true)
  }

  function move(id: string, dir: -1 | 1) {
    // Move among the visible ones; removed ones keep their place at the end
    const ids = visible.map(e => e.id)
    const i = ids.indexOf(id)
    const j = i + dir
    if (i < 0 || j < 0 || j >= ids.length) return
    ;[ids[i], ids[j]] = [ids[j], ids[i]]
    const byId = new Map(draft.map(e => [e.id, e]))
    change([...ids.map(x => byId.get(x)!), ...removed])
  }

  function setHidden(id: string, hidden: boolean) {
    const e = draft.find(x => x.id === id)
    if (!e) return
    if (hidden && visible.length <= 1) { showToast('Trebuie să rămână cel puțin un exercițiu.', 'error'); return }
    const rest = draft.filter(x => x.id !== id)
    const updated = hidden ? { ...e, hidden: true } : { id: e.id, name: e.name, category: e.category }
    // Removed → first in "Șterse"; restored → end of the visible list
    change([...rest.filter(x => !x.hidden), updated, ...rest.filter(x => x.hidden)])
  }

  function rename(id: string, name: { RO: string; EN: string }) {
    change(draft.map(e => (e.id === id ? { ...e, name } : e)))
    setEditingId(null)
  }

  function add() {
    const RO = form.RO.trim()
    const EN = form.EN.trim()
    if (!RO && !EN) { showToast('Scrie numele exercițiului.', 'error'); return }
    if (visible.length >= CATALOG_LIMITS.exercises || draft.length >= CATALOG_LIMITS.exercises) {
      showToast(`Maxim ${CATALOG_LIMITS.exercises} exerciții.`, 'error'); return
    }
    const sameName = draft.find(e => [e.name.RO, e.name.EN].some(n => n.toLowerCase() === (EN || RO).toLowerCase()))
    if (sameName) {
      showToast(sameName.hidden ? 'Există deja în „Șterse” — restaurează-l de acolo.' : 'Exercițiul există deja.', 'error')
      return
    }
    const id = makeExerciseId(EN || RO, draft.map(e => e.id))
    const entry: PRExercise = { id, name: { RO: RO || EN, EN: EN || RO }, category: form.category }
    change([...visible, entry, ...removed])
    setForm({ RO: '', EN: '', category: form.category })
  }

  async function save() {
    if (!user) return
    setSaving(true)
    try {
      await savePRCatalog(draft, user.uid)
      setDirty(false)
      showToast('Lista de exerciții PR a fost salvată.', 'success')
    } catch {
      showToast('Nu am putut salva (doar superadmin).', 'error')
    } finally {
      setSaving(false)
    }
  }

  function discard() {
    setDraft(catalog.all)
    setDirty(false)
    setEditingId(null)
  }

  return (
    <div className="flex flex-col gap-4 pb-20">
      <div>
        <p className="text-sm font-black text-white">Exerciții pentru recorduri (PR)</p>
        <p className="text-xs text-white/45 mt-0.5 leading-relaxed">
          Ordinea de aici e ordinea din tabul PR. Un exercițiu șters dispare din aplicație, dar recordurile
          oamenilor rămân și revin dacă îl restaurezi. Tipul nu se poate schimba după ce l-ai adăugat.
        </p>
        {!catalog.custom && (
          <p className="text-[11px] text-yellow-400/80 mt-2">Se folosește lista implicită. Prima salvare o mută în baza de date.</p>
        )}
      </div>

      {/* Add */}
      <div className="rounded-2xl p-3 flex flex-col gap-2" style={{ backgroundColor: 'var(--app-surface)' }}>
        <p className="text-[10px] font-bold text-white/40 tracking-widest">ADAUGĂ EXERCIȚIU</p>
        <div className="grid grid-cols-2 gap-2">
          <input value={form.RO} onChange={e => setForm(f => ({ ...f, RO: e.target.value }))} placeholder="Nume (RO)"
            maxLength={CATALOG_LIMITS.name} className={inputClass} />
          <input value={form.EN} onChange={e => setForm(f => ({ ...f, EN: e.target.value }))} placeholder="Name (EN)"
            maxLength={CATALOG_LIMITS.name} className={inputClass}
            onKeyDown={e => e.key === 'Enter' && add()} />
        </div>
        <div className="flex gap-2">
          <select value={form.category} onChange={e => setForm(f => ({ ...f, category: e.target.value as PRCategory }))}
            className={`${inputClass} flex-1`} aria-label="Tip">
            {(Object.keys(CAT_LABEL) as PRCategory[]).map(c => <option key={c} value={c}>{CAT_LABEL[c]}</option>)}
          </select>
          <button onClick={add} className="h-10 px-4 rounded-xl bg-brand-green text-black text-xs font-black flex items-center gap-1">
            <Plus size={14} /> Adaugă
          </button>
        </div>
      </div>

      {/* List */}
      <div className="flex flex-col gap-1.5">
        <p className="text-[10px] font-bold text-white/40 tracking-widest px-1">{visible.length} EXERCIȚII</p>
        {visible.map((e, i) => editingId === e.id ? (
          <RenameRow key={e.id} exercise={e} onSave={name => rename(e.id, name)} onCancel={() => setEditingId(null)} />
        ) : (
          <div key={e.id} className="rounded-xl px-2.5 py-2 flex items-center gap-2" style={{ backgroundColor: 'var(--app-surface)' }}>
            <div className="flex flex-col">
              <button onClick={() => move(e.id, -1)} disabled={i === 0} aria-label={`Mută ${e.name.RO} mai sus`}
                className="w-7 h-5 flex items-center justify-center text-white/50 disabled:opacity-20 hover:text-white"><ArrowUp size={13} /></button>
              <button onClick={() => move(e.id, 1)} disabled={i === visible.length - 1} aria-label={`Mută ${e.name.RO} mai jos`}
                className="w-7 h-5 flex items-center justify-center text-white/50 disabled:opacity-20 hover:text-white"><ArrowDown size={13} /></button>
            </div>
            <span className="text-[10px] font-bold text-white/30 w-5 text-right">{i + 1}</span>
            <span className="w-2 h-2 rounded-full flex-shrink-0" style={{ backgroundColor: CAT_COLOR[e.category] }} />
            <div className="flex-1 min-w-0">
              <p className="text-sm font-bold text-white truncate">{e.name.RO}</p>
              <p className="text-[11px] text-white/40 truncate">{e.name.EN} · {CAT_LABEL[e.category]}</p>
            </div>
            <button onClick={() => setEditingId(e.id)} aria-label={`Redenumește ${e.name.RO}`}
              className="w-8 h-8 rounded-lg flex items-center justify-center text-white/40 hover:text-white hover:bg-white/5"><Pencil size={13} /></button>
            <button onClick={() => setHidden(e.id, true)} aria-label={`Șterge ${e.name.RO}`}
              className="w-8 h-8 rounded-lg flex items-center justify-center text-red-400/70 hover:text-red-400 hover:bg-red-500/10"><Trash2 size={13} /></button>
          </div>
        ))}
      </div>

      {removed.length > 0 && (
        <div className="flex flex-col gap-1.5">
          <p className="text-[10px] font-bold text-white/40 tracking-widest px-1">ȘTERSE ({removed.length})</p>
          {removed.map(e => (
            <div key={e.id} className="rounded-xl px-3 py-2 flex items-center gap-2 bg-white/[0.02] border border-white/5">
              <span className="w-2 h-2 rounded-full flex-shrink-0 opacity-40" style={{ backgroundColor: CAT_COLOR[e.category] }} />
              <p className="flex-1 min-w-0 text-sm text-white/40 truncate line-through">{e.name.RO}</p>
              <button onClick={() => setHidden(e.id, false)}
                className="h-8 px-3 rounded-lg text-xs font-bold text-brand-green flex items-center gap-1 hover:bg-brand-green/10">
                <RotateCcw size={12} /> Restaurează
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Save bar */}
      {dirty && (
        <div className="fixed left-0 right-0 z-40 px-4" style={{ bottom: 'calc(72px + env(safe-area-inset-bottom))' }}>
          <div className="max-w-lg mx-auto rounded-2xl p-2 flex gap-2 shadow-2xl border border-white/10" style={{ backgroundColor: 'var(--app-bg)' }}>
            <button onClick={discard} disabled={saving} className="flex-1 h-11 rounded-xl border border-white/15 text-sm font-bold text-white/60">
              Renunță
            </button>
            <button onClick={() => void save()} disabled={saving}
              className="flex-[2] h-11 rounded-xl bg-brand-green text-black text-sm font-black flex items-center justify-center gap-1.5 disabled:opacity-60">
              <Check size={15} /> {saving ? 'Se salvează…' : 'Salvează modificările'}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

const inputClass = 'h-10 rounded-xl px-3 text-sm text-white placeholder:text-white/30 outline-none bg-white/5 border border-white/10 focus:border-brand-green/50'

function RenameRow({ exercise, onSave, onCancel }: {
  exercise: PRExercise
  onSave: (name: { RO: string; EN: string }) => void
  onCancel: () => void
}) {
  const [RO, setRO] = useState(exercise.name.RO)
  const [EN, setEN] = useState(exercise.name.EN)
  const ok = RO.trim() || EN.trim()
  const submit = () => { if (ok) onSave({ RO: RO.trim() || EN.trim(), EN: EN.trim() || RO.trim() }) }
  return (
    <div className="rounded-xl p-2.5 flex flex-col gap-2 border border-brand-green/30" style={{ backgroundColor: 'var(--app-surface)' }}>
      <div className="grid grid-cols-2 gap-2">
        <input value={RO} onChange={e => setRO(e.target.value)} maxLength={CATALOG_LIMITS.name} className={inputClass} aria-label="Nume (RO)" autoFocus />
        <input value={EN} onChange={e => setEN(e.target.value)} maxLength={CATALOG_LIMITS.name} className={inputClass} aria-label="Name (EN)"
          onKeyDown={e => { if (e.key === 'Enter') submit(); if (e.key === 'Escape') onCancel() }} />
      </div>
      <div className="flex gap-2 justify-end">
        <button onClick={onCancel} className="h-8 px-3 rounded-lg text-xs font-bold text-white/50 flex items-center gap-1"><X size={12} /> Anulează</button>
        <button onClick={submit} disabled={!ok} className="h-8 px-3 rounded-lg bg-brand-green text-black text-xs font-black flex items-center gap-1 disabled:opacity-40">
          <Check size={12} /> Gata
        </button>
      </div>
    </div>
  )
}
