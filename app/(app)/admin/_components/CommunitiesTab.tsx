'use client'

import { useEffect, useState } from 'react'
import {
  collection, onSnapshot, updateDoc, deleteField,
  doc, query, orderBy, getDocs, serverTimestamp,
} from 'firebase/firestore'
import { db } from '@/lib/firebase/firestore'
import { useToast } from '@/lib/context/ToastContext'
import { ROLE_LABELS, type CommunityDoc, type MemberRole } from '@/types'
import { BadgeCheck, Trash2 } from 'lucide-react'
import { deleteCommunity as deleteCommunityApi } from './adminApi'

type MemberRow = { userId: string; displayName: string; role: MemberRole }

const ROLES: MemberRole[] = ['ADMIN', 'TRAINER', 'MODERATOR', 'MEMBER']

export function CommunitiesTab() {
  const { showToast } = useToast()
  const [communities, setCommunities] = useState<CommunityDoc[]>([])
  const [expandedId, setExpandedId] = useState<string | null>(null)
  const [members, setMembers] = useState<Record<string, MemberRow[]>>({})
  const [busy, setBusy] = useState<string | null>(null)

  useEffect(() => {
    const unsub = onSnapshot(
      query(collection(db, 'communities'), orderBy('memberCount', 'desc')),
      snap => setCommunities(snap.docs.map(d => ({ id: d.id, ...d.data() }) as CommunityDoc)),
      () => showToast('Nu am putut încărca comunitățile.', 'error'),
    )
    return unsub
  }, [showToast])

  async function deleteCommunity(c: CommunityDoc) {
    if (!confirm(`Ștergi comunitatea "${c.name}"?\n\nMembrii o vor pierde din profil, parcul va fi dezasociat și creatorul va fi notificat. Istoricul antrenamentelor rămâne în backup.`)) return
    setBusy(c.id)
    try {
      await deleteCommunityApi(c.id)
      showToast(`„${c.name}” a fost ștearsă.`, 'success')
    } catch {
      showToast('Nu am putut șterge comunitatea.', 'error')
    } finally {
      setBusy(null)
    }
  }

  async function toggleVerified(c: CommunityDoc) {
    setBusy(c.id)
    try {
      await updateDoc(doc(db, 'communities', c.id), c.verified
        ? { verified: false, verifiedAt: deleteField() }
        : { verified: true, verifiedAt: serverTimestamp() })
    } catch {
      showToast('Nu am putut schimba verificarea.', 'error')
    } finally {
      setBusy(null)
    }
  }

  async function loadMembers(communityId: string) {
    if (members[communityId]) { setExpandedId(expandedId === communityId ? null : communityId); return }
    try {
      const snap = await getDocs(collection(db, 'communities', communityId, 'members'))
      const roleOrder: Record<string, number> = { ADMIN: 0, TRAINER: 1, MODERATOR: 2, MEMBER: 3 }
      setMembers(prev => ({
        ...prev,
        [communityId]: snap.docs
          .map(d => {
            const m = d.data()
            // The doc id is the uid; older docs may lack the userId field
            return { userId: d.id, displayName: (m.displayName as string) || d.id, role: (m.role as MemberRole) ?? 'MEMBER' }
          })
          .sort((a, b) => (roleOrder[a.role] ?? 4) - (roleOrder[b.role] ?? 4)),
      }))
      setExpandedId(communityId)
    } catch {
      showToast('Nu am putut încărca membrii.', 'error')
    }
  }

  async function changeRole(communityId: string, userId: string, role: MemberRole) {
    try {
      await updateDoc(doc(db, 'communities', communityId, 'members', userId), { role })
      setMembers(prev => ({
        ...prev,
        [communityId]: prev[communityId]?.map(m => m.userId === userId ? { ...m, role } : m) ?? [],
      }))
    } catch {
      showToast('Nu am putut schimba rolul.', 'error')
    }
  }

  if (communities.length === 0) {
    return <p className="text-sm text-white/35 text-center py-12">Nicio comunitate.</p>
  }

  return (
    <div className="flex flex-col gap-2">
      <p className="text-xs text-white/40 px-1">{communities.length} comunități · bifa verde = badge verificat</p>
      {communities.map(c => (
        <div key={c.id} className="rounded-2xl overflow-hidden" style={{ backgroundColor: 'var(--app-surface)' }}>
          <div className="flex items-center">
            <button onClick={() => loadMembers(c.id)} className="flex-1 min-w-0 flex items-center gap-3 p-3.5 text-left">
              <div className="w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0"
                style={{ backgroundColor: 'rgba(var(--accent-rgb), 0.13)' }}>
                <span className="font-black text-brand-green text-sm">{c.name.charAt(0)}</span>
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-bold text-white truncate">{c.name}</p>
                <p className="text-xs text-white/40">{c.memberCount} membri</p>
              </div>
              <span className="text-white/30 text-xs">{expandedId === c.id ? '▲' : '▼'}</span>
            </button>
            <button onClick={() => toggleVerified(c)} disabled={busy === c.id}
              aria-label={c.verified ? `Scoate verificarea pentru ${c.name}` : `Verifică ${c.name}`}
              title={c.verified ? 'Verificată — apasă pentru a scoate badge-ul' : 'Neverificată — apasă pentru a da badge-ul'}
              className={`w-9 h-9 flex items-center justify-center mr-1 rounded-full flex-shrink-0 disabled:opacity-40 ${
                c.verified ? 'bg-brand-green/20' : 'bg-white/8'
              }`}>
              <BadgeCheck size={15} className={c.verified ? 'text-brand-green' : 'text-white/30'} />
            </button>
            <button onClick={() => deleteCommunity(c)} disabled={busy === c.id}
              aria-label={`Șterge ${c.name}`}
              className="w-9 h-9 flex items-center justify-center mr-2 rounded-full bg-red-500/15 flex-shrink-0 disabled:opacity-40">
              {busy === c.id
                ? <span className="w-3.5 h-3.5 border-2 border-red-400 border-t-transparent rounded-full animate-spin" />
                : <Trash2 size={14} className="text-red-400" />}
            </button>
          </div>

          {expandedId === c.id && members[c.id] && (
            <div className="border-t border-white/8 px-3 pb-3">
              {members[c.id].length === 0 && <p className="text-xs text-white/35 py-2">Niciun membru.</p>}
              {members[c.id].map(m => (
                <div key={m.userId} className="flex items-center gap-2 py-2">
                  <p className="text-xs text-white/70 flex-1 truncate">{m.displayName}</p>
                  <select value={m.role} onChange={e => changeRole(c.id, m.userId, e.target.value as MemberRole)}
                    aria-label={`Rol pentru ${m.displayName}`}
                    className="text-xs text-white bg-[var(--app-bg)] border border-white/20 rounded-lg px-2 py-1 outline-none">
                    {ROLES.map(r => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}
                  </select>
                </div>
              ))}
            </div>
          )}
        </div>
      ))}
    </div>
  )
}
