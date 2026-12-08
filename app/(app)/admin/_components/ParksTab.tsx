'use client'

import { useEffect, useState } from 'react'
import {
  collection, onSnapshot, addDoc, updateDoc, deleteDoc,
  doc, query, orderBy, where, serverTimestamp,
} from 'firebase/firestore'
import { db } from '@/lib/firebase/firestore'
import { createNotification } from '@/lib/firebase/notifications'
import { useAuth } from '@/lib/hooks/useAuth'
import { useToast } from '@/lib/context/ToastContext'
import type { ParkDoc, CommunityDoc, ParkRequest } from '@/types'
import { Plus, Trash2, Pencil, Check, X, MapPin, ChevronDown, ChevronUp } from 'lucide-react'

/** A request sent without a map location (e.g. from "Create community") stores 0,0 */
function hasLocation(r: Pick<ParkRequest, 'latitude' | 'longitude'>): boolean {
  return Number.isFinite(r.latitude) && Number.isFinite(r.longitude) && !(r.latitude === 0 && r.longitude === 0)
}

export function ParksTab() {
  const { user } = useAuth()
  const { showToast } = useToast()
  const [parks, setParks] = useState<ParkDoc[]>([])
  const [communities, setCommunities] = useState<CommunityDoc[]>([])
  const [parkRequests, setParkRequests] = useState<ParkRequest[]>([])
  const [showRequests, setShowRequests] = useState(true)
  const [showForm, setShowForm] = useState(false)
  const [editPark, setEditPark] = useState<ParkDoc | null>(null)
  const [fromRequest, setFromRequest] = useState<ParkRequest | null>(null)
  const [busy, setBusy] = useState<string | null>(null)

  useEffect(() => {
    const u1 = onSnapshot(collection(db, 'parks'), snap => {
      setParks(snap.docs.map(d => ({ id: d.id, ...d.data() }) as ParkDoc)
        .sort((a, b) => (a.city || '').localeCompare(b.city || '', 'ro') || (a.name || '').localeCompare(b.name || '', 'ro')))
    })
    const u2 = onSnapshot(query(collection(db, 'communities'), orderBy('memberCount', 'desc')), snap => {
      setCommunities(snap.docs.map(d => ({ id: d.id, ...d.data() }) as CommunityDoc))
    })
    // 'NEW' = older requests sent from the Create community page
    const u3 = onSnapshot(
      query(collection(db, 'park_requests'), where('status', 'in', ['PENDING', 'NEW'])),
      snap => setParkRequests(snap.docs.map(d => ({ id: d.id, ...d.data() }) as ParkRequest)
        .sort((a, b) => (b.createdAt?.toDate?.()?.getTime() ?? 0) - (a.createdAt?.toDate?.()?.getTime() ?? 0))),
      () => showToast('Nu am putut încărca cererile de parcuri.', 'error'),
    )
    return () => { u1(); u2(); u3() }
  }, [showToast])

  async function deletePark(p: ParkDoc) {
    const linked = p.communityId ? communities.find(c => c.id === p.communityId)?.name : null
    const msg = linked
      ? `Ștergi parcul "${p.name}"? Comunitatea "${linked}" va rămâne fără parc pe hartă.`
      : `Ștergi parcul "${p.name}"?`
    if (!confirm(msg)) return
    setBusy(p.id)
    try { await deleteDoc(doc(db, 'parks', p.id)) }
    catch { showToast('Nu am putut șterge parcul.', 'error') }
    finally { setBusy(null) }
  }

  async function notifyApproved(req: ParkRequest, parkId: string) {
    if (!req.requestedByUid) return
    await createNotification(
      req.requestedByUid, 'PARK_CREATED',
      'Parc aprobat! 🎉',
      `Parcul "${req.name}" pe care l-ai solicitat a fost adăugat pe hartă.`,
      parkId,
      user?.uid,
    ).catch(() => { /* best-effort */ })
  }

  async function approveParkRequest(req: ParkRequest) {
    if (!hasLocation(req)) {
      // No coordinates: let the admin place it first
      setEditPark(null)
      setFromRequest(req)
      setShowForm(true)
      return
    }
    setBusy(req.id)
    try {
      const parkRef = await addDoc(collection(db, 'parks'), {
        name: req.name,
        address: req.address ?? '',
        city: req.city ?? '',
        description: req.description ?? '',
        latitude: req.latitude,
        longitude: req.longitude,
        communityId: null,
        placeId: '',
        addedByUid: req.requestedByUid,
        createdAt: serverTimestamp(),
      })
      await deleteDoc(doc(db, 'park_requests', req.id))
      await notifyApproved(req, parkRef.id)
      showToast(`„${req.name}” a fost adăugat pe hartă.`, 'success')
    } catch {
      showToast('Nu am putut aproba cererea.', 'error')
    } finally {
      setBusy(null)
    }
  }

  async function rejectParkRequest(req: ParkRequest) {
    if (!confirm(`Respingi cererea pentru "${req.name}"?`)) return
    setBusy(req.id)
    try { await deleteDoc(doc(db, 'park_requests', req.id)) }
    catch { showToast('Nu am putut respinge cererea.', 'error') }
    finally { setBusy(null) }
  }

  function closeForm() {
    setShowForm(false)
    setEditPark(null)
    setFromRequest(null)
  }

  return (
    <div>
      {/* Pending park requests */}
      {parkRequests.length > 0 && (
        <div className="rounded-2xl overflow-hidden mb-4 border border-yellow-400/25" style={{ backgroundColor: 'var(--app-surface)' }}>
          <button
            onClick={() => setShowRequests(s => !s)}
            className="w-full flex items-center justify-between px-4 py-3"
          >
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-yellow-400 tracking-widest">CERERI PARCURI</span>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-yellow-400/20 text-yellow-400">
                {parkRequests.length}
              </span>
            </div>
            {showRequests
              ? <ChevronUp size={14} className="text-yellow-400/60" />
              : <ChevronDown size={14} className="text-yellow-400/60" />}
          </button>

          {showRequests && (
            <div className="flex flex-col divide-y divide-white/6 border-t border-white/8">
              {parkRequests.map(req => {
                const located = hasLocation(req)
                return (
                  <div key={req.id} className="px-4 py-3">
                    <p className="text-sm font-bold text-white truncate">{req.name}</p>
                    <p className="text-xs text-white/45 mt-0.5">
                      {[req.address, req.city].filter(Boolean).join(', ')
                        || (located ? `${req.latitude.toFixed(4)}, ${req.longitude.toFixed(4)}` : '—')}
                    </p>
                    {!located && (
                      <p className="text-[11px] text-yellow-400/80 mt-0.5">Fără locație pe hartă — o setezi la aprobare.</p>
                    )}
                    {req.requestedByName && <p className="text-[11px] text-white/35 mt-0.5">de {req.requestedByName}</p>}
                    {req.description ? (
                      <p className="text-[11px] text-white/50 mt-1 leading-relaxed">{req.description}</p>
                    ) : null}
                    <div className="flex gap-2 mt-2">
                      <button
                        onClick={() => rejectParkRequest(req)}
                        disabled={busy === req.id}
                        className="flex-1 h-8 rounded-xl border border-red-500/40 text-xs font-bold text-red-400 flex items-center justify-center gap-1 disabled:opacity-40"
                      >
                        <X size={12} /> Respinge
                      </button>
                      <button
                        onClick={() => approveParkRequest(req)}
                        disabled={busy === req.id}
                        className="flex-1 h-8 rounded-xl bg-brand-green text-black text-xs font-bold flex items-center justify-center gap-1 disabled:opacity-40"
                      >
                        {located ? <><Check size={12} /> Aprobă</> : <><MapPin size={12} /> Setează locația</>}
                      </button>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      )}

      <button onClick={() => { setEditPark(null); setFromRequest(null); setShowForm(true) }}
        className="w-full h-11 rounded-xl mb-4 border border-brand-green/40 text-brand-green text-sm font-bold flex items-center justify-center gap-2">
        <Plus size={15} /> Adaugă parc
      </button>

      {showForm && (
        <ParkForm
          key={editPark?.id ?? fromRequest?.id ?? 'new'}
          park={editPark}
          request={fromRequest}
          communities={communities}
          onSaved={async parkId => {
            if (fromRequest) {
              try {
                await deleteDoc(doc(db, 'park_requests', fromRequest.id))
                await notifyApproved(fromRequest, parkId)
              } catch { /* park is saved; request can be rejected by hand */ }
            }
            closeForm()
          }}
          onClose={closeForm}
        />
      )}

      <p className="text-xs text-white/40 mb-2 px-1">{parks.length} parcuri</p>
      <div className="flex flex-col gap-2">
        {parks.map(p => (
          <div key={p.id} className="rounded-2xl p-3.5" style={{ backgroundColor: 'var(--app-surface)' }}>
            <div className="flex items-start gap-2">
              <div className="flex-1 min-w-0">
                <p className="text-sm font-bold text-white truncate">{p.name}</p>
                <p className="text-xs text-white/40">
                  {p.city || p.address || (Number.isFinite(p.latitude) ? `${p.latitude.toFixed(4)}, ${p.longitude.toFixed(4)}` : '—')}
                </p>
                {p.communityId && (
                  <p className="text-[10px] text-brand-green mt-0.5">
                    🔗 {communities.find(c => c.id === p.communityId)?.name ?? `${p.communityId} (ștearsă?)`}
                  </p>
                )}
              </div>
              <button onClick={() => { setFromRequest(null); setEditPark(p); setShowForm(true) }}
                aria-label={`Editează ${p.name}`}
                className="w-7 h-7 rounded-full bg-white/8 flex items-center justify-center">
                <Pencil size={11} className="text-white/60" />
              </button>
              <button onClick={() => deletePark(p)} disabled={busy === p.id}
                aria-label={`Șterge ${p.name}`}
                className="w-7 h-7 rounded-full bg-red-500/15 flex items-center justify-center disabled:opacity-40">
                <Trash2 size={11} className="text-red-400" />
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

function ParkForm({ park, request, communities, onSaved, onClose }: {
  park: ParkDoc | null
  request: ParkRequest | null
  communities: CommunityDoc[]
  onSaved: (parkId: string) => void | Promise<void>
  onClose: () => void
}) {
  const { showToast } = useToast()
  const src = park ?? request
  const [name, setName] = useState(src?.name ?? '')
  const [address, setAddress] = useState(src?.address ?? '')
  const [city, setCity] = useState(src?.city ?? '')
  const [description, setDescription] = useState(src?.description ?? '')
  const [lat, setLat] = useState(park ? String(park.latitude ?? '') : request && hasLocation(request) ? String(request.latitude) : '')
  const [lng, setLng] = useState(park ? String(park.longitude ?? '') : request && hasLocation(request) ? String(request.longitude) : '')
  const [communityId, setCommunityId] = useState(park?.communityId ?? '')
  const [saving, setSaving] = useState(false)
  const [locating, setLocating] = useState(false)

  const latNum = Number(lat.replace(',', '.'))
  const lngNum = Number(lng.replace(',', '.'))
  const coordsOk = lat.trim() !== '' && lng.trim() !== ''
    && Number.isFinite(latNum) && Number.isFinite(lngNum)
    && Math.abs(latNum) <= 90 && Math.abs(lngNum) <= 180
    && !(latNum === 0 && lngNum === 0)
  const canSave = !!name.trim() && coordsOk && !saving

  function detectLocation() {
    if (!navigator.geolocation) { showToast('Locația nu e disponibilă pe acest dispozitiv.', 'error'); return }
    setLocating(true)
    navigator.geolocation.getCurrentPosition(
      pos => {
        setLat(pos.coords.latitude.toFixed(6))
        setLng(pos.coords.longitude.toFixed(6))
        setLocating(false)
      },
      () => { setLocating(false); showToast('Nu am putut afla locația.', 'error') },
    )
  }

  async function save() {
    if (!canSave) return
    setSaving(true)
    try {
      const data = {
        name: name.trim(),
        address: address.trim(),
        city: city.trim(),
        description: description.trim(),
        latitude: latNum,
        longitude: lngNum,
        communityId: communityId || null,
      }
      let parkId: string
      if (park) {
        // Keep who added it, its Places id and creation date
        await updateDoc(doc(db, 'parks', park.id), data)
        parkId = park.id
      } else {
        const ref = await addDoc(collection(db, 'parks'), {
          ...data,
          placeId: '',
          addedByUid: request?.requestedByUid || 'admin',
          createdAt: serverTimestamp(),
        })
        parkId = ref.id
      }
      await onSaved(parkId)
    } catch {
      showToast('Nu am putut salva parcul.', 'error')
    } finally {
      setSaving(false)
    }
  }

  const inputCls = "w-full h-10 rounded-xl px-3 text-sm text-white placeholder:text-white/25 outline-none border border-white/12 bg-white/7 focus:border-brand-green/50"

  return (
    <div className="rounded-2xl p-4 mb-4 border border-brand-green/25" style={{ backgroundColor: 'var(--app-surface)' }}>
      <p className="text-sm font-bold text-white mb-1">{park ? 'Editează parc' : request ? 'Aprobă cererea de parc' : 'Parc nou'}</p>
      {request && <p className="text-[11px] text-white/45 mb-3">Completează coordonatele, apoi salvează. Cererea se închide și solicitantul e notificat.</p>}
      <div className="flex flex-col gap-2">
        <input value={name} onChange={e => setName(e.target.value)} placeholder="Nume *" maxLength={80} className={inputCls} />
        <input value={address} onChange={e => setAddress(e.target.value)} placeholder="Adresă" className={inputCls} />
        <input value={city} onChange={e => setCity(e.target.value)} placeholder="Oraș" className={inputCls} />
        <input value={description} onChange={e => setDescription(e.target.value)} placeholder="Descriere" maxLength={500} className={inputCls} />
        <div className="flex gap-2">
          <input value={lat} onChange={e => setLat(e.target.value)} placeholder="Latitudine *" inputMode="decimal" className={`${inputCls} flex-1`} />
          <input value={lng} onChange={e => setLng(e.target.value)} placeholder="Longitudine *" inputMode="decimal" className={`${inputCls} flex-1`} />
          <button onClick={detectLocation} disabled={locating} aria-label="Folosește locația mea"
            className="w-10 h-10 rounded-xl border border-white/12 bg-white/7 flex items-center justify-center flex-shrink-0 disabled:opacity-40">
            <MapPin size={14} className="text-brand-green" />
          </button>
        </div>
        {(lat.trim() !== '' || lng.trim() !== '') && !coordsOk && (
          <p className="text-[11px] text-red-400">Coordonate invalide (ex. 45.79, 24.15).</p>
        )}
        <select value={communityId} onChange={e => setCommunityId(e.target.value)}
          className="w-full h-10 rounded-xl px-3 text-sm text-white outline-none border border-white/12 bg-[var(--app-bg)]">
          <option value="">— Fără comunitate —</option>
          {communities.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        <div className="flex gap-2 mt-1">
          <button onClick={onClose} className="flex-1 h-9 rounded-xl border border-white/15 text-sm text-white/60">Anulează</button>
          <button onClick={save} disabled={!canSave}
            className="flex-1 h-9 rounded-xl bg-brand-green text-black text-sm font-bold disabled:opacity-40">
            {saving ? '...' : 'Salvează'}
          </button>
        </div>
      </div>
    </div>
  )
}
