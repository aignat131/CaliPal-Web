'use client'

import { Quote as QuoteIcon } from 'lucide-react'
import { useLanguage, useT } from '@/lib/context/LanguageContext'
import { useQuotes } from '@/lib/quotes/store'
import { quoteOfTheDay } from '@/lib/quotes/quotes'

/** "Citatul zilei" — same quote for everyone on a given day. */
export function QuoteOfTheDay() {
  const { lang } = useLanguage()
  const t = useT()
  const { list } = useQuotes()
  const quote = quoteOfTheDay(list)

  return (
    <figure className="mb-4 rounded-2xl px-4 py-3.5 relative overflow-hidden"
      style={{ backgroundColor: 'rgba(var(--accent-rgb), 0.07)', border: '1px solid rgba(var(--accent-rgb), 0.18)' }}>
      <QuoteIcon aria-hidden size={56} className="absolute -right-2 -top-2 opacity-[0.07]" style={{ color: 'var(--accent)' }} />
      <figcaption className="text-[10px] font-bold tracking-widest mb-1.5" style={{ color: 'var(--accent)' }}>
        {t('home.quote_of_day')}
      </figcaption>
      <blockquote className="text-[15px] leading-snug font-semibold italic text-white/90">
        „{quote[lang]}”
      </blockquote>
    </figure>
  )
}
