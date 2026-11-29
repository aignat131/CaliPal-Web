'use client'

import { useEffect, useState } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import { useAuth } from '@/lib/hooks/useAuth'

const AUTH_REDIRECT_KEY = 'calipal_auth_redirect'
// Pages that make no sense for a signed-in user (verify-email / intro are post-signup pages)
const GUEST_ONLY = ['/login', '/register', '/forgot-password']

/**
 * If the user is already signed in when they open login/register (bookmark, URL-bar
 * autocomplete, home-screen icon saved on /login…), skip the form and go into the app.
 * Only acts on the *initial* auth state, so a fresh sign-in on the page itself keeps
 * its own navigation (e.g. register → /intro).
 */
export function RedirectIfAuthed({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth()
  const router = useRouter()
  const pathname = usePathname()
  const [phase, setPhase] = useState<'checking' | 'redirect' | 'show'>('checking')
  const guestOnly = GUEST_ONLY.includes(pathname)

  useEffect(() => {
    if (loading || phase !== 'checking') return
    if (!user || !guestOnly) { setPhase('show'); return }
    setPhase('redirect')
    let target = '/home'
    try {
      const saved = sessionStorage.getItem(AUTH_REDIRECT_KEY)
      if (saved && saved.startsWith('/') && !saved.startsWith('//')) target = saved
      sessionStorage.removeItem(AUTH_REDIRECT_KEY)
    } catch { /* storage blocked */ }
    router.replace(target)
  }, [loading, user, guestOnly, router, phase])

  if (guestOnly && phase !== 'show') {
    return (
      <div className="auth-bg min-h-screen flex items-center justify-center">
        <div className="w-8 h-8 border-2 border-brand-green border-t-transparent rounded-full animate-spin" />
      </div>
    )
  }
  return <>{children}</>
}
