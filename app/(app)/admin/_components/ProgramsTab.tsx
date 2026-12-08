'use client'

import { useState, useEffect } from 'react'
import {
  collection, onSnapshot, updateDoc, deleteDoc,
  doc, query, orderBy, serverTimestamp,
} from 'firebase/firestore'
import { db } from '@/lib/firebase/firestore'
import type { FirestoreTrainingProgram } from '@/types'
import { Plus, Trash2, Pencil, BookOpen, Send, Square } from 'lucide-react'
import ProgramForm from '@/components/training/ProgramForm'
import { useAuth } from '@/lib/hooks/useAuth'
import { setProgramInvite, useProgramInvite, NEW_USER_DAYS } from '@/lib/programs/invite'
import { isPersonalProgram } from '@/lib/programs/api'

const LEVEL_LABELS: Record<string, string> = { beginner: 'Beginner', intermediate: 'Intermediate', advanced: 'Advanced' }

export function ProgramsTab() {
  const [programs, setPrograms] = useState<FirestoreTrainingProgram[]>([])
  const [loading, setLoading] = useState(true)
  const [showForm, setShowForm] = useState(false)
  const [editProgram, setEditProgram] = useState<FirestoreTrainingProgram | null>(null)
  const [deletingId, setDeletingId] = useState<string | null>(null)

  useEffect(() => {
    const unsub = onSnapshot(
      query(collection(db, 'training_programs'), orderBy('order', 'asc')),
      snap => {
        // Users' personalized programs (Workout → Program) are private: not managed here
        setPrograms(snap.docs.filter(d => !isPersonalProgram(d.id)).map(d => ({ id: d.id, ...d.data() }) as FirestoreTrainingProgram))
        setLoading(false)
      },
      () => setLoading(false),
    )
    return unsub
  }, [])

  async function deleteProgram(id: string, name: string) {
    if (!confirm(`Delete program "${name}"?`)) return
    setDeletingId(id)
    try { await deleteDoc(doc(db, 'training_programs', id)) }
    catch { alert('Nu am putut șterge programul.') }
    finally { setDeletingId(null) }
  }

  async function togglePublished(program: FirestoreTrainingProgram) {
    try {
      await updateDoc(doc(db, 'training_programs', program.id), {
        published: !program.published,
        updatedAt: serverTimestamp(),
      })
    } catch { alert('Nu am putut schimba starea programului.') }
  }

  return (
    <div>
      <InviteSwitch />

      <button
        onClick={() => { setEditProgram(null); setShowForm(true) }}
        className="w-full h-11 rounded-xl mb-4 border border-blue-400/40 text-blue-400 text-sm font-bold flex items-center justify-center gap-2"
      >
        <Plus size={15} /> Program nou
      </button>

      {showForm && (
        <ProgramForm
          program={editProgram}
          nextOrder={programs.length}
          onClose={() => { setShowForm(false); setEditProgram(null) }}
          showPublishedToggle
        />
      )}

      {loading && (
        <div className="flex flex-col gap-2">
          {[0, 1, 2].map(i => (
            <div key={i} className="h-16 rounded-2xl animate-pulse" style={{ backgroundColor: 'var(--app-surface)' }} />
          ))}
        </div>
      )}

      {!loading && programs.length === 0 && (
        <div className="text-center py-12">
          <BookOpen size={32} className="text-white/15 mx-auto mb-3" />
          <p className="text-sm text-white/35">Niciun program creat.</p>
        </div>
      )}

      <div className="flex flex-col gap-2">
        {programs.map(p => {
          const weeks = p.weeks ?? []
          const totalDays = weeks.reduce((sum, w) => sum + (w.days ?? []).filter(d => !d.restDay).length, 0)
          const totalExercises = weeks.reduce((sum, w) => sum + (w.days ?? []).reduce((s2, d) => s2 + (d.exercises?.length ?? 0), 0), 0)
          return (
            <div key={p.id} className="rounded-2xl px-4 py-3 flex items-center gap-3" style={{ backgroundColor: 'var(--app-surface)' }}>
              <span className="text-xl flex-shrink-0">{p.focusEmoji}</span>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-bold text-white truncate">{p.name}</p>
                <p className="text-[11px] text-white/40">
                  {weeks.length} wk · {totalDays} days · {totalExercises} ex{LEVEL_LABELS[p.level] ? ` · ${LEVEL_LABELS[p.level]}` : ''}
                </p>
              </div>
              {/* Published badge */}
              <button
                onClick={() => togglePublished(p)}
                className={`text-[10px] font-black px-2 py-0.5 rounded-full flex-shrink-0 transition-colors ${
                  p.published
                    ? 'bg-brand-green/20 text-brand-green border border-brand-green/30'
                    : 'bg-white/10 text-white/40 border border-white/15'
                }`}
              >
                {p.published ? 'LIVE' : 'DRAFT'}
              </button>
              {/* Edit */}
              <button
                onClick={() => { setEditProgram(p); setShowForm(true) }}
                className="w-7 h-7 rounded-full bg-white/8 flex items-center justify-center flex-shrink-0"
              >
                <Pencil size={11} className="text-white/60" />
              </button>
              {/* Delete */}
              <button
                onClick={() => deleteProgram(p.id, p.name)}
                disabled={deletingId === p.id}
                className="w-7 h-7 rounded-full bg-red-500/15 flex items-center justify-center flex-shrink-0 disabled:opacity-40"
              >
                {deletingId === p.id
                  ? <div className="w-3 h-3 border border-red-400/50 border-t-transparent rounded-full animate-spin" />
                  : <Trash2 size={11} className="text-red-400" />}
              </button>
            </div>
          )
        })}
      </div>
    </div>
  )
}

/** Send (or stop) the "build me a program" invitation for existing users */
function InviteSwitch() {
  const { user } = useAuth()
  const { sentAt, loaded } = useProgramInvite()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function set(send: boolean) {
    if (!user) return
    const msg = send
      ? (sentAt
        ? 'Retrimiți invitația? O vor vedea din nou și cei care au sărit-o.'
        : 'Trimiți invitația „Vrei un program făcut pentru tine?" tuturor utilizatorilor care nu și-au făcut încă un program?')
      : 'Oprești invitația? Utilizatorii existenți nu o vor mai vedea (cei noi o primesc în continuare).'
    if (!confirm(msg)) return
    setBusy(true)
    setError(null)
    try { await setProgramInvite(send, user.uid) }
    catch { setError('Nu s-a putut salva.') }
    finally { setBusy(false) }
  }

  const sentLabel = sentAt ? new Date(sentAt).toLocaleString('ro-RO', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : null

  return (
    <div className="rounded-2xl p-4 mb-4" style={{ backgroundColor: 'var(--app-surface)', border: '1px solid rgba(var(--accent-rgb), 0.25)' }}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-black text-white">Invitație „Programul meu&rdquo;</p>
          <p className="text-[11px] text-white/45 mt-1 leading-snug">
            Cardul din Workout → Program care îi invită să-și construiască un program.
            Utilizatorii noi (cont mai nou de {NEW_USER_DAYS} zile) și vizitatorii îl primesc automat;
            ceilalți doar după ce îl trimiți de aici.
          </p>
        </div>
        <span className={`text-[10px] font-black px-2 py-0.5 rounded-full flex-shrink-0 ${sentAt ? 'bg-brand-green/20 text-brand-green' : 'bg-white/10 text-white/40'}`}>
          {!loaded ? '…' : sentAt ? 'TRIMISĂ' : 'NETRIMISĂ'}
        </span>
      </div>
      {sentLabel && <p className="text-[11px] text-white/35 mt-2">Trimisă pe {sentLabel}</p>}
      {error && <p className="text-[11px] text-red-400 mt-2">{error}</p>}
      <div className="flex gap-2 mt-3">
        <button
          onClick={() => set(true)}
          disabled={busy || !loaded}
          className="flex-1 h-10 rounded-xl text-xs font-black text-black flex items-center justify-center gap-1.5 disabled:opacity-40"
          style={{ backgroundColor: 'var(--accent)' }}
        >
          <Send size={13} /> {sentAt ? 'Retrimite' : 'Trimite invitația'}
        </button>
        {sentAt && (
          <button
            onClick={() => set(false)}
            disabled={busy}
            className="h-10 px-4 rounded-xl text-xs font-bold text-white/60 bg-white/8 flex items-center justify-center gap-1.5 disabled:opacity-40"
          >
            <Square size={11} /> Oprește
          </button>
        )}
      </div>
    </div>
  )
}
