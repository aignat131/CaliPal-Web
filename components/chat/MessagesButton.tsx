'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { collection, query, where, orderBy, limit, onSnapshot } from 'firebase/firestore'
import { MessageSquare } from 'lucide-react'
import { db } from '@/lib/firebase/firestore'
import { useT } from '@/lib/context/LanguageContext'
import type { ConversationDoc } from '@/types'

// Messages shortcut for the home header, with a badge counting conversations that have unread messages
export function MessagesButton({ uid }: { uid: string }) {
  const t = useT()
  const [unreadConvs, setUnreadConvs] = useState(0)

  useEffect(() => {
    const q = query(
      collection(db, 'conversations'),
      where('participantIds', 'array-contains', uid),
      orderBy('lastMessageTimestamp', 'desc'),
      limit(50)
    )
    return onSnapshot(
      q,
      snap => {
        const count = snap.docs.filter(d => ((d.data() as ConversationDoc).unreadCount?.[uid] ?? 0) > 0).length
        setUnreadConvs(count)
      },
      () => setUnreadConvs(0)
    )
  }, [uid])

  return (
    <Link
      href="/chat"
      aria-label={t('nav.messages')}
      className="relative w-10 h-10 rounded-full flex items-center justify-center hover:bg-white/8 transition-colors"
      style={{ backgroundColor: 'var(--app-surface)' }}
    >
      <MessageSquare size={18} className="text-white/70" />
      {unreadConvs > 0 && (
        <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-brand-green text-black text-[9px] font-black flex items-center justify-center">
          {unreadConvs > 9 ? '9+' : unreadConvs}
        </span>
      )}
    </Link>
  )
}
