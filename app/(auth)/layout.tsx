import { LanguageProvider } from '@/lib/context/LanguageContext'
import { RedirectIfAuthed } from '@/components/auth/RedirectIfAuthed'

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <LanguageProvider>
      <RedirectIfAuthed>{children}</RedirectIfAuthed>
    </LanguageProvider>
  )
}
