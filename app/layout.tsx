import type { Metadata, Viewport } from 'next'
import { Geist, Geist_Mono } from 'next/font/google'
import './globals.css'
import { ServiceWorkerRegistrar } from '@/components/layout/ServiceWorkerRegistrar'

const geistSans = Geist({ variable: '--font-geist-sans', subsets: ['latin', 'latin-ext'] })
const geistMono = Geist_Mono({ variable: '--font-geist-mono', subsets: ['latin', 'latin-ext'] })

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL ?? 'https://calipal.ro'),
  title: 'CaliPal',
  description: 'Înregistrează antrenamente, găsește parcuri și conectează-te cu comunitatea de calisthenics.',
  manifest: '/manifest.json',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'CaliPal',
  },
  other: {
    'mobile-web-app-capable': 'yes',
  },
  openGraph: {
    title: 'CaliPal — Calisthenics & Street Workout',
    description: 'Înregistrează antrenamente, găsește parcuri și conectează-te cu comunitatea.',
    url: process.env.NEXT_PUBLIC_APP_URL ?? 'https://calipal.ro',
    siteName: 'CaliPal',
    images: [{ url: '/og-image.png', width: 1200, height: 630, alt: 'CaliPal' }],
    type: 'website',
    locale: 'ro_RO',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'CaliPal — Calisthenics & Street Workout',
    description: 'Înregistrează antrenamente, găsește parcuri și conectează-te cu comunitatea.',
    images: ['/og-image.png'],
  },
}

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: dark)', color: '#0D2E2B' },
    { media: '(prefers-color-scheme: light)', color: '#1ED75F' },
  ],
  width: 'device-width',
  initialScale: 1,
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ro" className={`${geistSans.variable} ${geistMono.variable} dark`}>
      <head>
        <link rel="apple-touch-icon" href="/icons/icon-192.png" />
      </head>
      <body className="antialiased bg-brand-darkBg">
        <ServiceWorkerRegistrar />
        {children}
      </body>
    </html>
  )
}
