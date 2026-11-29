'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Home, Users, Dumbbell, Trophy, User, LogIn } from 'lucide-react'
import { useTheme } from '@/lib/hooks/useTheme'
import { useAuth } from '@/lib/hooks/useAuth'
import { useT } from '@/lib/context/LanguageContext'

export default function AppNav() {
  const pathname = usePathname()
  const { theme } = useTheme()
  const { user, loading } = useAuth()
  const t = useT()
  const inactiveColor = theme === 'light' ? '#888888' : 'rgba(255,255,255,0.45)'
  const [keyboardOpen, setKeyboardOpen] = useState(false)

  useEffect(() => {
    if (typeof window === 'undefined' || !window.visualViewport) return
    const vv = window.visualViewport
    function handleResize() {
      setKeyboardOpen(vv!.height < window.innerHeight * 0.75)
    }
    vv.addEventListener('resize', handleResize)
    return () => vv.removeEventListener('resize', handleResize)
  }, [])

  // PRs sit in the middle — the main tab. The map moved into Workout
  // ("Communities on the map") and is still reachable at /map.
  const tabs = [
    { href: '/home',      label: t('nav.home'),      Icon: Home },
    { href: '/community', label: t('nav.community'), Icon: Users },
    { href: '/records',   label: t('nav.records'),   Icon: Trophy },
    { href: '/workout',   label: t('nav.workout'),   Icon: Dumbbell },
    { href: '/profile',   label: t('nav.profile'),   Icon: User },
  ]
  const guestTabs = [
    { href: '/home',      label: t('nav.home'),      Icon: Home },
    { href: '/community', label: t('nav.community'), Icon: Users },
    { href: '/records',   label: t('nav.records'),   Icon: Trophy },
    { href: '/workout',   label: t('nav.workout'),   Icon: Dumbbell },
    { href: '/login',     label: t('nav.account'),   Icon: LogIn },
  ]
  const navTabs = (!loading && !user) ? guestTabs : tabs

  return (
    <>
      {/* ── Mobile bottom bar (hidden on md+) ── */}
      <nav
        className={`fixed bottom-0 left-0 right-0 z-50 flex items-center border-t border-white/8 md:hidden${keyboardOpen ? ' hidden' : ''}`}
        style={{
          backgroundColor: 'var(--app-bg)',
          height: 'calc(56px + env(safe-area-inset-bottom))',
          paddingBottom: 'env(safe-area-inset-bottom)',
        }}
      >
        {navTabs.map(({ href, label, Icon }) => {
          const active = pathname === href || pathname.startsWith(href + '/')
          return (
            <Link
              key={href}
              href={href}
              aria-label={label}
              className="flex-1 flex flex-col items-center justify-center gap-0.5 py-1.5 transition-colors duration-150"
            >
              <div
                className="flex items-center justify-center rounded-full transition-all duration-200"
                style={{
                  width: 32,
                  height: 24,
                  backgroundColor: active ? 'rgba(var(--accent-rgb), 0.12)' : 'transparent',
                  transform: active ? 'translateY(-1px)' : 'translateY(0)',
                }}
              >
                <Icon
                  size={22}
                  className="transition-colors duration-150"
                  style={{ color: active ? 'var(--accent)' : inactiveColor }}
                  strokeWidth={active ? 2.5 : 1.8}
                />
              </div>
              <span
                className="text-[10px] font-semibold tracking-wide transition-colors duration-150"
                style={{ color: active ? 'var(--accent)' : inactiveColor }}
              >
                {label}
              </span>
            </Link>
          )
        })}
      </nav>

      {/* ── Desktop left sidebar (hidden below md) ── */}
      <nav
        className="hidden md:flex fixed top-0 left-0 bottom-0 z-50 flex-col items-center pt-6 pb-4 border-r border-white/8 lg:w-48 w-16"
        style={{ backgroundColor: 'var(--app-bg)' }}
      >
        {/* Logo mark */}
        <div className="mb-8 flex items-center justify-center w-full px-3">
          <span className="text-brand-green font-black text-xl tracking-tight lg:inline hidden">CaliPal</span>
          <span className="text-brand-green font-black text-xl lg:hidden">C</span>
        </div>

        <div className="flex flex-col gap-1 w-full px-2 flex-1">
          {navTabs.map(({ href, label, Icon }) => {
            const active = pathname === href || pathname.startsWith(href + '/')
            return (
              <Link
                key={href}
                href={href}
                className="flex items-center gap-3 px-3 py-2.5 rounded-xl transition-colors duration-150 group"
                style={{
                  backgroundColor: active ? 'rgba(var(--accent-rgb), 0.09)' : 'transparent',
                }}
              >
                <Icon
                  size={22}
                  className="flex-shrink-0 transition-colors"
                  style={{ color: active ? 'var(--accent)' : inactiveColor }}
                  strokeWidth={active ? 2.5 : 1.8}
                />
                <span
                  className="text-sm font-semibold tracking-wide transition-colors hidden lg:block"
                  style={{ color: active ? 'var(--accent)' : inactiveColor }}
                >
                  {label}
                </span>
              </Link>
            )
          })}
        </div>
      </nav>
    </>
  )
}
