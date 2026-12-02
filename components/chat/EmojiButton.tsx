'use client'

import { useEffect, useRef, useState, type RefObject } from 'react'
import { Smile } from 'lucide-react'

const GROUPS: { icon: string; label: string; emojis: string[] }[] = [
  {
    icon: '💪', label: 'Sport',
    emojis: ['💪', '🔥', '🏆', '🥇', '🥈', '🥉', '🏅', '🎯', '⚡', '🚀', '🏋️', '🤸', '🧗', '🏃', '🚴', '🧘', '🤾', '🥊', '⏱️', '📈', '💯', '✅', '🆕', '👟', '💦', '🥵', '😮‍💨', '🧠', '🍗', '🥗', '🍌', '💧'],
  },
  {
    icon: '😀', label: 'Fețe',
    emojis: ['😀', '😃', '😄', '😁', '😆', '😅', '🤣', '😂', '🙂', '😉', '😊', '😇', '🥰', '😍', '🤩', '😘', '😋', '😜', '🤪', '😎', '🤓', '🧐', '🤔', '🤨', '😐', '😏', '😒', '🙄', '😬', '😴', '😮', '😲', '😳', '🥺', '😢', '😭', '😤', '😡', '🤯', '😱', '🥶', '🤗', '🤭', '🫡', '🤐', '😈', '💀', '🤡'],
  },
  {
    icon: '👍', label: 'Gesturi',
    emojis: ['👍', '👎', '👏', '🙌', '👐', '🤝', '🙏', '✌️', '🤞', '🤟', '🤘', '👌', '🤌', '👈', '👉', '👆', '👇', '☝️', '✋', '🤚', '👋', '🤙', '✊', '👊', '🫶', '💅', '👀', '🫠'],
  },
  {
    icon: '❤️', label: 'Simboluri',
    emojis: ['❤️', '🧡', '💛', '💚', '💙', '💜', '🖤', '🤍', '💔', '❣️', '💕', '💖', '✨', '⭐', '🌟', '💥', '💫', '🎉', '🎊', '🎈', '🎁', '☀️', '🌙', '🌈', '☔', '❄️', '📍', '📅', '⏰', '❗', '❓', '⚠️', '❌', '🆗', '🇷🇴'],
  },
]

/**
 * Smiley button that opens an emoji panel above the chat input bar and inserts
 * the picked emoji at the cursor. The panel stays open so several can be added.
 */
export default function EmojiButton({
  inputRef, value, onChange, maxLength = 4000,
}: {
  inputRef: RefObject<HTMLInputElement | null>
  value: string
  onChange: (next: string) => void
  maxLength?: number
}) {
  const [open, setOpen] = useState(false)
  const [group, setGroup] = useState(0)
  const rootRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    function onDown(e: PointerEvent) {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', onDown)
    return () => document.removeEventListener('pointerdown', onDown)
  }, [open])

  function insert(emoji: string) {
    const el = inputRef.current
    const start = el?.selectionStart ?? value.length
    const end = el?.selectionEnd ?? value.length
    const next = value.slice(0, start) + emoji + value.slice(end)
    if (next.length > maxLength) return
    onChange(next)
    const caret = start + emoji.length
    requestAnimationFrame(() => {
      if (!el) return
      // On touch screens, don't focus the input: the keyboard would cover the panel
      if (!window.matchMedia('(pointer: coarse)').matches) el.focus()
      el.setSelectionRange(caret, caret)
    })
  }

  return (
    <div ref={rootRef} className="flex-shrink-0">
      <button
        type="button"
        onClick={() => setOpen(v => !v)}
        aria-label="Emoji"
        aria-expanded={open}
        className={`w-9 h-9 rounded-full flex items-center justify-center transition-colors ${open ? 'bg-brand-green/20' : 'bg-white/8'}`}
      >
        <Smile size={17} className={open ? 'text-brand-green' : 'text-white/50'} />
      </button>

      {open && (
        <div
          className="absolute left-2 right-2 bottom-full mb-2 z-30 rounded-2xl border border-white/10 shadow-xl overflow-hidden"
          style={{ backgroundColor: 'var(--app-surface)' }}
        >
          <div className="flex border-b border-white/8">
            {GROUPS.map((g, i) => (
              <button
                key={g.label}
                type="button"
                onClick={() => setGroup(i)}
                aria-label={g.label}
                className={`flex-1 py-2 text-lg transition-colors ${i === group ? 'bg-white/8' : 'opacity-60'}`}
              >
                {g.icon}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-8 gap-0.5 p-2 max-h-52 overflow-y-auto">
            {GROUPS[group].emojis.map(e => (
              <button
                key={e}
                type="button"
                onClick={() => insert(e)}
                className="h-10 rounded-lg text-2xl flex items-center justify-center active:bg-white/10 hover:bg-white/8"
              >
                {e}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
