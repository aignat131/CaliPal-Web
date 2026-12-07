'use client'

import { useEffect, useRef, useState } from 'react'
import {
  collection, deleteDoc, doc, onSnapshot, query, serverTimestamp, setDoc, where,
} from 'firebase/firestore'
import { deleteObject, ref } from 'firebase/storage'
import { db } from '@/lib/firebase/firestore'
import { storage, uploadDailyPic, DAILY_VIDEO_MAX_SECONDS } from '@/lib/firebase/storage'
import { todayKey } from '@/lib/schedule/week'
import { useFocusTrap } from '@/lib/hooks/useFocusTrap'
import { useT } from '@/lib/context/LanguageContext'
import { useToast } from '@/lib/context/ToastContext'
import type { DailyPic } from '@/types'
import { Camera, ChevronLeft, ChevronRight, Play, Plus, Trash2, X } from 'lucide-react'
import { MemberAvatar } from './Avatars'

const TILE_W = 72
const TILE_H = 104

/**
 * "Poza zilei" — a stories-like strip at the top of the community feed. Each member can
 * post one photo or short video per day (Europe/Bucharest); a new upload replaces it.
 * Shown only when the community has dailyPicEnabled (Fondator / superadmin toggle).
 */
export function DailyPicStrip({ communityId, myUid, myName, myPhoto, canModerate }: {
  communityId: string
  myUid: string
  myName: string
  myPhoto: string | null
  canModerate: boolean
}) {
  const t = useT()
  const [day, setDay] = useState(() => todayKey())
  const [pics, setPics] = useState<DailyPic[]>([])
  const [loaded, setLoaded] = useState(false)
  const [showUpload, setShowUpload] = useState(false)
  const [viewIndex, setViewIndex] = useState<number | null>(null)

  // Roll over at midnight without a reload
  useEffect(() => {
    const iv = setInterval(() => setDay(todayKey()), 60_000)
    return () => clearInterval(iv)
  }, [])

  useEffect(() => {
    const q = query(collection(db, 'communities', communityId, 'dailyPics'), where('day', '==', day))
    return onSnapshot(q,
      snap => {
        const list = snap.docs.map(d => ({ id: d.id, ...d.data() }) as DailyPic)
        list.sort((a, b) => (b.createdAt?.toMillis?.() ?? Date.now()) - (a.createdAt?.toMillis?.() ?? Date.now()))
        setPics(list)
        setLoaded(true)
      },
      () => setLoaded(true),
    )
  }, [communityId, day])

  const mine = pics.find(p => p.authorId === myUid) ?? null
  // Mine first, then everyone else newest first — the viewer walks this order
  const ordered = mine ? [mine, ...pics.filter(p => p !== mine)] : pics

  return (
    <div className="mb-4 rounded-2xl p-3" style={{ backgroundColor: 'var(--app-surface)' }}>
      <div className="flex items-center justify-between mb-2.5 px-0.5">
        <div className="flex items-center gap-2">
          <Camera size={14} className="text-brand-green" />
          <p className="text-sm font-black text-white">{t('daily_pic.title')}</p>
        </div>
        {pics.length > 0 && (
          <span className="text-[11px] font-bold text-white/40">{t('daily_pic.count', { n: pics.length })}</span>
        )}
      </div>

      <div className="flex gap-2 overflow-x-auto pb-1 -mx-0.5 px-0.5" style={{ scrollbarWidth: 'none' }}>
        {!mine && (
          <button onClick={() => setShowUpload(true)}
            className="flex-shrink-0 rounded-xl flex flex-col items-center justify-center gap-1.5 border-2 border-dashed border-brand-green/40 text-brand-green active:scale-95 transition-transform"
            style={{ width: TILE_W, height: TILE_H, backgroundColor: 'rgba(var(--accent-rgb), 0.06)' }}>
            <div className="w-8 h-8 rounded-full bg-brand-green flex items-center justify-center">
              <Plus size={16} className="text-black" />
            </div>
            <span className="text-[11px] font-bold">{t('daily_pic.add')}</span>
          </button>
        )}

        {ordered.map((p, i) => (
          <button key={p.id} onClick={() => setViewIndex(i)}
            aria-label={`${t('daily_pic.title')}: ${p.authorName}`}
            className="relative flex-shrink-0 rounded-xl overflow-hidden active:scale-95 transition-transform"
            style={{
              width: TILE_W, height: TILE_H,
              border: p.authorId === myUid ? '2px solid var(--accent)' : '1px solid rgba(255,255,255,0.1)',
            }}>
            <Media pic={p} thumb />
            <div className="absolute inset-0" style={{ background: 'linear-gradient(to bottom, transparent 50%, rgba(0,0,0,0.75))' }} />
            {p.mediaType === 'video' && (
              <Play size={12} className="absolute top-1.5 right-1.5 text-white drop-shadow" fill="white" />
            )}
            <span className="absolute bottom-1 left-1 right-1 text-[10px] font-bold text-white truncate text-left">
              {p.authorId === myUid ? t('daily_pic.yours') : p.authorName.split(' ')[0]}
            </span>
          </button>
        ))}

        {loaded && pics.length === 0 && (
          <p className="text-xs text-white/40 self-center px-2 leading-snug">{t('daily_pic.empty')}</p>
        )}
      </div>

      {showUpload && (
        <UploadSheet
          communityId={communityId} day={day} myUid={myUid} myName={myName} myPhoto={myPhoto}
          replacing={!!mine}
          onClose={() => setShowUpload(false)}
        />
      )}

      {viewIndex !== null && ordered[viewIndex] && (
        <Viewer
          pics={ordered}
          index={viewIndex}
          myUid={myUid}
          canModerate={canModerate}
          communityId={communityId}
          onIndex={setViewIndex}
          onReplace={() => { setViewIndex(null); setShowUpload(true) }}
          onClose={() => setViewIndex(null)}
        />
      )}
    </div>
  )
}

function Media({ pic, thumb = false }: { pic: DailyPic; thumb?: boolean }) {
  if (pic.mediaType === 'video') {
    return thumb
      ? <video src={`${pic.mediaUrl}#t=0.1`} muted playsInline preload="metadata" className="w-full h-full object-cover" />
      : <video src={pic.mediaUrl} controls autoPlay playsInline loop className="max-w-full max-h-full object-contain" />
  }
  return thumb
    // eslint-disable-next-line @next/next/no-img-element
    ? <img src={pic.mediaUrl} alt="" loading="lazy" className="w-full h-full object-cover" />
    // eslint-disable-next-line @next/next/no-img-element
    : <img src={pic.mediaUrl} alt={pic.caption ?? ''} className="max-w-full max-h-full object-contain" />
}

// ── Upload ───────────────────────────────────────────────────────────────────

function UploadSheet({ communityId, day, myUid, myName, myPhoto, replacing, onClose }: {
  communityId: string
  day: string
  myUid: string
  myName: string
  myPhoto: string | null
  replacing: boolean
  onClose: () => void
}) {
  const t = useT()
  const { showToast } = useToast()
  const [file, setFile] = useState<File | null>(null)
  const [preview, setPreview] = useState<string | null>(null)
  const [caption, setCaption] = useState('')
  const [saving, setSaving] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  useFocusTrap(panelRef, true)

  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview) }, [preview])

  function pick(f: File | undefined) {
    if (!f) return
    if (!f.type.startsWith('image/') && !f.type.startsWith('video/')) {
      showToast(t('daily_pic.hint', { s: DAILY_VIDEO_MAX_SECONDS }), 'error')
      return
    }
    setFile(f)
    setPreview(URL.createObjectURL(f))
  }

  async function post() {
    if (!file || saving) return
    setSaving(true)
    try {
      const { url, mediaType } = await uploadDailyPic(communityId, myUid, day, file)
      await setDoc(doc(db, 'communities', communityId, 'dailyPics', `${day}_${myUid}`), {
        authorId: myUid,
        authorName: myName,
        authorPhotoUrl: myPhoto ?? null,
        day,
        mediaUrl: url,
        mediaType,
        ...(caption.trim() && { caption: caption.trim().slice(0, 150) }),
        createdAt: serverTimestamp(),
      })
      showToast(t('daily_pic.posted'))
      onClose()
    } catch (e) {
      // Our own validation errors (size, length, type) are worth showing; Firebase ones carry a `code`
      const msg = e instanceof Error && !('code' in e) ? e.message : t('daily_pic.error')
      showToast(msg, 'error')
    } finally {
      setSaving(false)
    }
  }

  const isVideo = file?.type.startsWith('video/')

  return (
    <div className="fixed inset-0 z-[500] flex items-end justify-center bg-black/70"
      onClick={e => e.target === e.currentTarget && !saving && onClose()}>
      <div ref={panelRef} className="w-full max-w-lg rounded-t-3xl px-5 pt-4 pb-8" style={{ backgroundColor: 'var(--app-surface)' }}>
        <div className="w-10 h-1 rounded-full bg-white/20 mx-auto mb-4" />
        <div className="flex items-center justify-between mb-1">
          <p className="text-base font-black text-white">{replacing ? t('daily_pic.replace') : t('daily_pic.title')}</p>
          <button onClick={onClose} disabled={saving} aria-label="Închide" className="w-8 h-8 rounded-full bg-white/8 flex items-center justify-center">
            <X size={14} className="text-white/60" />
          </button>
        </div>
        <p className="text-xs text-white/45 mb-4">{t('daily_pic.hint', { s: DAILY_VIDEO_MAX_SECONDS })}</p>

        <input ref={inputRef} type="file" accept="image/*,video/mp4,video/webm,video/quicktime" className="hidden"
          onChange={e => { pick(e.target.files?.[0]); e.target.value = '' }} />

        {preview ? (
          <div className="relative rounded-2xl overflow-hidden bg-black flex items-center justify-center mb-3" style={{ height: 280 }}>
            {isVideo
              ? <video src={preview} controls playsInline muted className="max-w-full max-h-full" />
              // eslint-disable-next-line @next/next/no-img-element
              : <img src={preview} alt="" className="max-w-full max-h-full object-contain" />}
            <button onClick={() => inputRef.current?.click()} disabled={saving}
              className="absolute top-2 right-2 h-8 px-3 rounded-full bg-black/60 text-xs font-bold text-white">
              {t('daily_pic.pick')}
            </button>
          </div>
        ) : (
          <button onClick={() => inputRef.current?.click()}
            className="w-full rounded-2xl border-2 border-dashed border-brand-green/40 flex flex-col items-center justify-center gap-2 text-brand-green mb-3"
            style={{ height: 180, backgroundColor: 'rgba(var(--accent-rgb), 0.05)' }}>
            <Camera size={28} />
            <span className="text-sm font-bold">{t('daily_pic.pick')}</span>
          </button>
        )}

        <input value={caption} onChange={e => setCaption(e.target.value)} maxLength={150}
          placeholder={t('daily_pic.caption')}
          className="w-full h-11 rounded-xl px-3 text-sm text-white placeholder:text-white/30 outline-none border border-white/12 bg-white/7 focus:border-brand-green/50 transition-colors mb-3" />

        <button onClick={post} disabled={!file || saving}
          className="w-full h-11 rounded-xl bg-brand-green text-black text-sm font-black disabled:opacity-40 flex items-center justify-center gap-2">
          {saving && <span className="w-4 h-4 border-2 border-black/30 border-t-black rounded-full animate-spin" />}
          {t('daily_pic.post')}
        </button>
      </div>
    </div>
  )
}

// ── Viewer ───────────────────────────────────────────────────────────────────

function Viewer({ pics, index, myUid, canModerate, communityId, onIndex, onReplace, onClose }: {
  pics: DailyPic[]
  index: number
  myUid: string
  canModerate: boolean
  communityId: string
  onIndex: (i: number) => void
  onReplace: () => void
  onClose: () => void
}) {
  const t = useT()
  const { showToast } = useToast()
  const panelRef = useRef<HTMLDivElement>(null)
  useFocusTrap(panelRef, true)
  const [deleting, setDeleting] = useState(false)
  const pic = pics[index]
  const isMine = pic.authorId === myUid
  const hasPrev = index > 0
  const hasNext = index < pics.length - 1

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
      if (e.key === 'ArrowLeft' && hasPrev) onIndex(index - 1)
      if (e.key === 'ArrowRight' && hasNext) onIndex(index + 1)
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [index, hasPrev, hasNext, onIndex, onClose])

  async function remove() {
    if (deleting) return
    setDeleting(true)
    try {
      await deleteDoc(doc(db, 'communities', communityId, 'dailyPics', pic.id))
      // The file is only the author's to delete (storage rules); staff removals leave it orphaned
      if (isMine) deleteObject(ref(storage, `daily_pics/${communityId}/${pic.authorId}_${pic.day}`)).catch(() => {})
      showToast(t('daily_pic.deleted'))
      onClose()
    } catch {
      showToast(t('daily_pic.error'), 'error')
      setDeleting(false)
    }
  }

  const time = pic.createdAt?.toDate?.().toLocaleTimeString('ro-RO', { hour: '2-digit', minute: '2-digit' })

  return (
    <div ref={panelRef} role="dialog" aria-modal="true" aria-label={t('daily_pic.title')}
      className="fixed inset-0 z-[600] bg-black flex flex-col">
      {/* Progress bars */}
      <div className="flex gap-1 px-3 pt-3">
        {pics.map((p, i) => (
          <span key={p.id} className="h-0.5 flex-1 rounded-full" style={{ backgroundColor: i <= index ? 'white' : 'rgba(255,255,255,0.25)' }} />
        ))}
      </div>

      {/* Header */}
      <div className="flex items-center gap-2.5 px-3 py-3">
        <MemberAvatar photoUrl={pic.authorPhotoUrl} name={pic.authorName} size={32} />
        <div className="flex-1 min-w-0">
          <p className="text-sm font-bold text-white truncate">{pic.authorName}</p>
          {time && <p className="text-[11px] text-white/50">{time}</p>}
        </div>
        {isMine && (
          <button onClick={onReplace} className="h-8 px-3 rounded-full bg-white/10 text-xs font-bold text-white">
            {t('daily_pic.replace')}
          </button>
        )}
        {(isMine || canModerate) && (
          <button onClick={remove} disabled={deleting} aria-label={t('daily_pic.delete')}
            className="w-9 h-9 rounded-full bg-white/10 flex items-center justify-center disabled:opacity-50">
            <Trash2 size={15} className="text-red-400" />
          </button>
        )}
        <button onClick={onClose} aria-label="Închide" className="w-9 h-9 rounded-full bg-white/10 flex items-center justify-center">
          <X size={16} className="text-white" />
        </button>
      </div>

      {/* Media */}
      <div className="relative flex-1 min-h-0 flex items-center justify-center">
        <Media key={pic.id} pic={pic} />
        {hasPrev && (
          <button onClick={() => onIndex(index - 1)} aria-label="Anterior"
            className="absolute left-2 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-black/40 flex items-center justify-center">
            <ChevronLeft size={20} className="text-white" />
          </button>
        )}
        {hasNext && (
          <button onClick={() => onIndex(index + 1)} aria-label="Următorul"
            className="absolute right-2 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-black/40 flex items-center justify-center">
            <ChevronRight size={20} className="text-white" />
          </button>
        )}
      </div>

      {pic.caption && (
        <p className="px-4 py-4 text-sm text-white/90 text-center leading-relaxed">{pic.caption}</p>
      )}
    </div>
  )
}
