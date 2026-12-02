'use client'

import { useEffect, useState } from 'react'
import { Check, Pencil, Plus, Trash2, X } from 'lucide-react'
import { useAuth } from '@/lib/hooks/useAuth'
import { useToast } from '@/lib/context/ToastContext'
import { saveQuotes, useQuotes } from '@/lib/quotes/store'
import { dayNumber, QUOTE_LIMITS, type Quote } from '@/lib/quotes/quotes'

/**
 * Admin → Citate: the "quote of the day" list. One quote per day, in this
 * order, starting over at the end. Changing the list can change today's quote.
 */
export function QuotesTab() {
  const { user } = useAuth()
  const { showToast } = useToast()
  const stored = useQuotes()
  const [draft, setDraft] = useState<Quote[]>(stored.list)
  const [dirty, setDirty] = useState(false)
  const [saving, setSaving] = useState(false)
  const [editing, setEditing] = useState<number | null>(null)
  const [form, setForm] = useState<Quote>({ RO: '', EN: '' })

  // Follow the stored list while nothing is being edited here
  useEffect(() => { if (!dirty) setDraft(stored.list) }, [stored.list, dirty])

  const todayIndex = draft.length ? dayNumber() % draft.length : -1

  function change(next: Quote[]) {
    setDraft(next)
    setDirty(true)
  }

  function add() {
    const RO = form.RO.trim()
    const EN = form.EN.trim()
    if (!RO && !EN) { showToast('Scrie citatul.', 'error'); return }
    if (draft.length >= QUOTE_LIMITS.quotes) { showToast(`Maxim ${QUOTE_LIMITS.quotes} citate.`, 'error'); return }
    if (draft.some(x => x.RO.toLowerCase() === (RO || EN).toLowerCase())) { showToast('Citatul există deja.', 'error'); return }
    change([...draft, { RO: RO || EN, EN: EN || RO }])
    setForm({ RO: '', EN: '' })
  }

  function remove(i: number) {
    if (draft.length <= 1) { showToast('Trebuie să rămână cel puțin un citat.', 'error'); return }
    change(draft.filter((_, j) => j !== i))
  }

  function update(i: number, value: Quote) {
    change(draft.map((x, j) => (j === i ? value : x)))
    setEditing(null)
  }

  async function save() {
    if (!user) return
    setSaving(true)
    try {
      await saveQuotes(draft, user.uid)
      setDirty(false)
      showToast('Citatele au fost salvate.', 'success')
    } catch {
      showToast('Nu am putut salva (doar superadmin).', 'error')
    } finally {
      setSaving(false)
    }
  }

  function discard() {
    setDraft(stored.list)
    setDirty(false)
    setEditing(null)
  }

  return (
    <div className="flex flex-col gap-4 pb-20">
      <div>
        <p className="text-sm font-black text-white">Citatul zilei</p>
        <p className="text-xs text-white/45 mt-0.5 leading-relaxed">
          Toată lumea vede același citat în aceeași zi, pe Acasă. Citatele vin pe rând, în ordinea de aici,
          și o iau de la capăt la final. Dacă adaugi sau ștergi, se poate schimba și citatul de azi.
        </p>
        {!stored.custom && (
          <p className="text-[11px] text-yellow-400/80 mt-2">Se folosește lista implicită. Prima salvare o mută în baza de date.</p>
        )}
      </div>

      {/* Add */}
      <div className="rounded-2xl p-3 flex flex-col gap-2" style={{ backgroundColor: 'var(--app-surface)' }}>
        <p className="text-[10px] font-bold text-white/40 tracking-widest">ADAUGĂ CITAT</p>
        <textarea value={form.RO} onChange={e => setForm(f => ({ ...f, RO: e.target.value }))} placeholder="Citat (RO)"
          maxLength={QUOTE_LIMITS.text} rows={2} className={textareaClass} />
        <textarea value={form.EN} onChange={e => setForm(f => ({ ...f, EN: e.target.value }))} placeholder="Quote (EN)"
          maxLength={QUOTE_LIMITS.text} rows={2} className={textareaClass} />
        <button onClick={add} className="self-end h-10 px-4 rounded-xl bg-brand-green text-black text-xs font-black flex items-center gap-1">
          <Plus size={14} /> Adaugă
        </button>
      </div>

      {/* List */}
      <div className="flex flex-col gap-1.5">
        <p className="text-[10px] font-bold text-white/40 tracking-widest px-1">{draft.length} CITATE</p>
        {draft.map((x, i) => editing === i ? (
          <EditRow key={i} quote={x} onSave={v => update(i, v)} onCancel={() => setEditing(null)} />
        ) : (
          <div key={i} className={`rounded-xl px-2.5 py-2 flex items-start gap-2 ${i === todayIndex ? 'border border-brand-green/40' : ''}`}
            style={{ backgroundColor: 'var(--app-surface)' }}>
            <span className="text-[10px] font-bold text-white/30 w-6 text-right pt-0.5">{i + 1}</span>
            <div className="flex-1 min-w-0">
              {i === todayIndex && <p className="text-[9px] font-black text-brand-green tracking-widest mb-0.5">AZI</p>}
              <p className="text-sm text-white leading-snug">{x.RO}</p>
              <p className="text-[11px] text-white/40 leading-snug mt-0.5">{x.EN}</p>
            </div>
            <button onClick={() => setEditing(i)} aria-label={`Editează citatul ${i + 1}`}
              className="w-8 h-8 rounded-lg flex items-center justify-center text-white/40 hover:text-white hover:bg-white/5"><Pencil size={13} /></button>
            <button onClick={() => remove(i)} aria-label={`Șterge citatul ${i + 1}`}
              className="w-8 h-8 rounded-lg flex items-center justify-center text-red-400/70 hover:text-red-400 hover:bg-red-500/10"><Trash2 size={13} /></button>
          </div>
        ))}
      </div>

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

const textareaClass = 'rounded-xl px-3 py-2 text-sm text-white placeholder:text-white/30 outline-none bg-white/5 border border-white/10 focus:border-brand-green/50 resize-none'

function EditRow({ quote, onSave, onCancel }: {
  quote: Quote
  onSave: (value: Quote) => void
  onCancel: () => void
}) {
  const [RO, setRO] = useState(quote.RO)
  const [EN, setEN] = useState(quote.EN)
  const ok = RO.trim() || EN.trim()
  const submit = () => { if (ok) onSave({ RO: RO.trim() || EN.trim(), EN: EN.trim() || RO.trim() }) }
  return (
    <div className="rounded-xl p-2.5 flex flex-col gap-2 border border-brand-green/30" style={{ backgroundColor: 'var(--app-surface)' }}>
      <textarea value={RO} onChange={e => setRO(e.target.value)} maxLength={QUOTE_LIMITS.text} rows={2}
        className={textareaClass} aria-label="Citat (RO)" autoFocus />
      <textarea value={EN} onChange={e => setEN(e.target.value)} maxLength={QUOTE_LIMITS.text} rows={2}
        className={textareaClass} aria-label="Quote (EN)" onKeyDown={e => { if (e.key === 'Escape') onCancel() }} />
      <div className="flex gap-2 justify-end">
        <button onClick={onCancel} className="h-8 px-3 rounded-lg text-xs font-bold text-white/50 flex items-center gap-1"><X size={12} /> Anulează</button>
        <button onClick={submit} disabled={!ok} className="h-8 px-3 rounded-lg bg-brand-green text-black text-xs font-black flex items-center gap-1 disabled:opacity-40">
          <Check size={12} /> Gata
        </button>
      </div>
    </div>
  )
}
