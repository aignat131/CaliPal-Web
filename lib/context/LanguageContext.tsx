'use client'

import { createContext, useContext, useState, useEffect, useCallback, useMemo, type ReactNode } from 'react'
import { doc, updateDoc } from 'firebase/firestore'
import { translations, type Lang } from '@/lib/i18n/translations'
import { auth } from '@/lib/firebase/auth'
import { db } from '@/lib/firebase/firestore'
import { useAuth } from '@/lib/hooks/useAuth'

export type TFunction = (key: string, vars?: Record<string, string | number>) => string

interface LanguageContextValue {
  lang: Lang
  setLang: (lang: Lang) => void
  t: TFunction
}

const LanguageContext = createContext<LanguageContextValue>({
  lang: 'RO',
  setLang: () => {},
  t: (key) => key,
})

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>('RO')
  const [detected, setDetected] = useState(false)

  useEffect(() => {
    // 1. Check stored preference
    const stored = localStorage.getItem('calipal_lang') as Lang | null
    if (stored === 'RO' || stored === 'EN') {
      setLangState(stored)
      setDetected(true)
      return
    }
    // 2. Auto-detect from browser/device language
    const browserLang = (navigator.language ?? navigator.languages?.[0] ?? '').toLowerCase()
    setLangState(browserLang.startsWith('ro') ? 'RO' : 'EN')
    setDetected(true)
  }, [])

  // Firebase's own emails (verify email, reset password) follow the app language
  useEffect(() => {
    if (auth) auth.languageCode = lang === 'EN' ? 'en' : 'ro'
  }, [lang])

  // Mirror the language onto the user's profile so server-sent emails use it too.
  // Only written when it changes (cached per user in localStorage).
  const { user } = useAuth()
  useEffect(() => {
    if (!user || !detected) return
    const syncKey = `calipal_lang_synced_${user.uid}`
    try { if (localStorage.getItem(syncKey) === lang) return } catch { /* */ }
    updateDoc(doc(db, 'users', user.uid), { language: lang })
      .then(() => { try { localStorage.setItem(syncKey, lang) } catch { /* */ } })
      .catch(() => { /* user doc may not exist yet — retried on next load */ })
  }, [user, lang, detected])

  const setLang = useCallback((l: Lang) => {
    setLangState(l)
    localStorage.setItem('calipal_lang', l)
  }, [])

  const t = useCallback((key: string, vars?: Record<string, string | number>): string => {
    const dict = translations[lang] as Record<string, string>
    const fallback = translations.RO as Record<string, string>
    let str = dict[key] ?? fallback[key] ?? key
    if (vars) {
      str = Object.entries(vars).reduce(
        (s, [k, v]) => s.replaceAll(`{${k}}`, String(v)),
        str,
      )
    }
    return str
  }, [lang])

  const value = useMemo(() => ({ lang, setLang, t }), [lang, setLang, t])

  return (
    <LanguageContext.Provider value={value}>
      {children}
    </LanguageContext.Provider>
  )
}

export function useLanguage() {
  return useContext(LanguageContext)
}

/** Shorthand: just get the t() function */
export function useT(): TFunction {
  return useContext(LanguageContext).t
}
