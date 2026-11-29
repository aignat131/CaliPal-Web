'use client'

import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { markAllRead, deleteNotification } from '@/lib/firebase/notifications'
import { useNotifications } from '@/lib/context/NotificationContext'
import type { AppNotification } from '@/types'
import { X, Bell, MessageSquare, UserPlus, UserCheck, Dumbbell, MapPin, Trash2, Users, Star, AtSign, Swords, Trophy, CalendarClock, Medal, Lightbulb, CalendarDays } from 'lucide-react'
import { useT } from '@/lib/context/LanguageContext'

function timeAgo(ts: { toDate?: () => Date } | null | undefined, nowLabel: string, daySuffix: string): string {
  if (!ts) return ''
  const date = ts.toDate ? ts.toDate() : new Date()
  const diff = Math.floor((Date.now() - date.getTime()) / 1000)
  if (diff < 60) return nowLabel
  if (diff < 3600) return `${Math.floor(diff / 60)}m`
  if (diff < 86400) return `${Math.floor(diff / 3600)}h`
  return `${Math.floor(diff / 86400)}${daySuffix}`
}

function notifIcon(type: AppNotification['type']) {
  switch (type) {
    case 'NEW_MESSAGE': return <MessageSquare size={16} className="text-blue-400" />
    case 'FRIEND_REQUEST': return <UserPlus size={16} className="text-brand-green" />
    case 'FRIEND_REQUEST_ACCEPTED': return <UserCheck size={16} className="text-brand-green" />
    case 'FRIEND_AT_YOUR_PARK': return <MapPin size={16} className="text-brand-green" />
    case 'PARK_CREATED':
    case 'PARK_REQUEST': return <MapPin size={16} className="text-yellow-400" />
    case 'COMMUNITY_REQUEST_APPROVED': return <Users size={16} className="text-brand-green" />
    case 'COMMUNITY_REQUEST_REJECTED': return <Users size={16} className="text-red-400" />
    case 'COMMUNITY_DELETED': return <Users size={16} className="text-red-400" />
    case 'TRAINING_RSVP':
    case 'TRAINING_STARTED':
    case 'TRAINING_UPDATED':
    case 'TRAINING_DELETED': return <Dumbbell size={16} className="text-red-400" />
    case 'OFFICIAL_TRAINING_POSTED': return <Dumbbell size={16} className="text-brand-green" />
    case 'TASK_COMPLETED': return <Star size={16} className="text-yellow-400" />
    case 'POST_MENTION': return <AtSign size={16} className="text-brand-green" />
    case 'BATTLE_INVITE': return <Swords size={16} className="text-brand-green" />
    case 'BATTLE_RESULT': return <Trophy size={16} className="text-yellow-400" />
    case 'EVENT_INVITE': return <Trophy size={16} className="text-amber-400" />
    case 'EVENT_RESULT': return <Trophy size={16} className="text-amber-400" />
    case 'AVAILABILITY_REMINDER': return <CalendarClock size={16} className="text-brand-green" />
    case 'PLAN_REMINDER': return <CalendarClock size={16} className="text-[#FFB800]" />
    case 'COACH_TIP': return <Lightbulb size={16} className="text-[#FFB800]" />
    case 'COACH_PLAN': return <CalendarDays size={16} className="text-brand-green" />
    case 'BADGE_EARNED': return <Medal size={16} className="text-[#E3B24C]" />
    case 'NEW_RECORD': return <Trophy size={16} className="text-brand-green" />
    case 'CHALLENGE_RECEIVED':
    case 'CHALLENGE_UPDATE': return <Swords size={16} className="text-[#F97316]" />
    default: return <Bell size={16} className="text-white/50" />
  }
}

function notifRoute(notif: AppNotification, myUid: string): string | null {
  switch (notif.type) {
    case 'NEW_MESSAGE': return notif.relatedId ? `/chat/${notif.relatedId}` : '/chat'
    case 'FRIEND_REQUEST': return '/profile/friends'
    case 'FRIEND_REQUEST_ACCEPTED': return notif.relatedId ? `/profile/${notif.relatedId}` : '/profile/friends'
    case 'FRIEND_AT_YOUR_PARK': return '/map'
    case 'TRAINING_RSVP':
    case 'TRAINING_STARTED':
    case 'TRAINING_UPDATED':
    case 'OFFICIAL_TRAINING_POSTED': return notif.relatedId ? `/community/${notif.relatedId}` : '/community'
    case 'TRAINING_DELETED': return '/admin'
    case 'TASK_COMPLETED': return '/profile'
    case 'BADGE_EARNED':
    case 'NEW_RECORD': return '/profile?tab=badges'
    case 'CHALLENGE_RECEIVED':
    case 'CHALLENGE_UPDATE': return '/challenges'
    case 'POST_MENTION': return notif.relatedId ? `/community/${notif.relatedId}` : '/community'
    case 'PARK_CREATED': return '/map'
    case 'COMMUNITY_REQUEST_APPROVED': return notif.relatedId ? `/community/${notif.relatedId}` : '/map'
    case 'COMMUNITY_REQUEST_REJECTED': return '/map'
    case 'COMMUNITY_DELETED': return '/map'
    case 'BATTLE_INVITE': return notif.relatedId ? `/battle/${notif.relatedId}` : '/battle'
    case 'BATTLE_RESULT': return notif.relatedId ? `/battle/${notif.relatedId}` : '/battle'
    case 'EVENT_INVITE': return notif.relatedId ? `/event/${notif.relatedId}` : '/event'
    case 'EVENT_RESULT': return notif.relatedId ? `/event/${notif.relatedId}` : '/event'
    case 'AVAILABILITY_REMINDER':
    case 'PLAN_REMINDER': return notif.relatedId ? `/community/${notif.relatedId}` : '/community'
    case 'COACH_TIP':
    case 'COACH_PLAN': return notif.relatedId ? `/community/${notif.relatedId}/member/${myUid}` : '/community'
    default: return null
  }
}

// ── Bell button with live unread badge ────────────────────────────────────────

export function NotificationBell({ uid }: { uid: string }) {
  const { unreadCount } = useNotifications()
  const [open, setOpen] = useState(false)
  const [wiggleKey, setWiggleKey] = useState(0)
  const prevUnread = useRef(0)

  // Trigger wiggle animation when a new notification arrives
  useEffect(() => {
    if (unreadCount > prevUnread.current) setWiggleKey(k => k + 1)
    prevUnread.current = unreadCount
  }, [unreadCount])

  async function handleOpen() {
    setOpen(true)
    if (unreadCount > 0) await markAllRead(uid)
  }

  return (
    <>
      <button
        onClick={handleOpen}
        aria-label="Notifications"
        className="relative w-10 h-10 rounded-full flex items-center justify-center hover:bg-white/8 transition-colors"
        style={{ backgroundColor: 'var(--app-surface)' }}
      >
        <Bell
          key={wiggleKey}
          size={18}
          className={`text-white/70 ${wiggleKey > 0 ? 'animate-wiggle' : ''}`}
        />
        {unreadCount > 0 && (
          <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-brand-green text-black text-[9px] font-black flex items-center justify-center">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {open && <NotificationPanel uid={uid} onClose={() => setOpen(false)} />}
    </>
  )
}

// ── Panel ─────────────────────────────────────────────────────────────────────

function NotificationPanel({ uid, onClose }: { uid: string; onClose: () => void }) {
  const router = useRouter()
  const t = useT()
  const { notifications } = useNotifications()
  const panelRef = useRef<HTMLDivElement>(null)

  // Close on backdrop click
  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (panelRef.current && !panelRef.current.contains(e.target as Node)) {
        onClose()
      }
    }
    document.addEventListener('mousedown', handleClick)
    return () => document.removeEventListener('mousedown', handleClick)
  }, [onClose])

  function handleNotifClick(notif: AppNotification) {
    const route = notifRoute(notif, uid)
    if (route) {
      onClose()
      router.push(route)
    }
  }

  async function handleDelete(e: React.MouseEvent, notifId: string) {
    e.stopPropagation()
    await deleteNotification(uid, notifId)
  }

  return (
    <div className="fixed inset-0 z-[4000] flex justify-end">
      {/* Backdrop */}
      <div className="absolute inset-0 bg-black/50" />

      {/* Panel */}
      <div
        ref={panelRef}
        className="relative w-full max-w-sm h-full flex flex-col shadow-2xl"
        style={{ backgroundColor: 'var(--app-surface)' }}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-4 pt-5 pb-3 border-b border-white/8 flex-shrink-0">
          <div className="flex items-center gap-2">
            <Bell size={16} className="text-brand-green" />
            <span className="font-black text-white text-sm">{t('notif.title')}</span>
          </div>
          <button
            onClick={onClose}
            aria-label="Close notifications"
            className="w-8 h-8 rounded-full bg-white/8 flex items-center justify-center"
          >
            <X size={14} className="text-white/70" />
          </button>
        </div>

        {/* List */}
        <div className="flex-1 overflow-y-auto">
          {notifications.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-full gap-3 px-6 text-center">
              <Bell size={40} className="text-white/15" />
              <p className="text-sm text-white/40 font-medium">{t('notif.empty')}</p>
              <p className="text-xs text-white/25">{t('notif.empty_desc')}</p>
            </div>
          ) : (
            <div className="divide-y divide-white/6">
              {notifications.map(n => (
                <div
                  key={n.id}
                  onClick={() => handleNotifClick(n)}
                  className={`flex items-start gap-3 px-4 py-3 cursor-pointer hover:bg-white/4 transition-colors ${
                    !n.isRead ? 'bg-brand-green/5' : ''
                  }`}
                >
                  {/* Icon */}
                  <div
                    className="w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 mt-0.5"
                    style={{ backgroundColor: 'var(--app-bg)' }}
                  >
                    {notifIcon(n.type)}
                  </div>

                  {/* Text */}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <p className={`text-xs font-bold truncate ${n.isRead ? 'text-white/70' : 'text-white'}`}>
                        {n.title}
                      </p>
                      <span className="text-[10px] text-white/30 flex-shrink-0">
                        {timeAgo(n.createdAt, t('notif.now'), t('notif.day_suffix'))}
                      </span>
                    </div>
                    <p className="text-[11px] text-white/50 leading-relaxed mt-0.5 line-clamp-2">{n.body}</p>
                  </div>

                  {/* Unread dot + delete */}
                  <div className="flex flex-col items-center gap-1.5 flex-shrink-0">
                    {!n.isRead && (
                      <span className="w-2 h-2 rounded-full bg-brand-green" />
                    )}
                    <button
                      onClick={e => handleDelete(e, n.id)}
                      aria-label="Delete notification"
                      className="w-6 h-6 rounded-full bg-white/6 flex items-center justify-center hover:bg-red-500/20 transition-colors"
                    >
                      <Trash2 size={10} className="text-white/30" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
