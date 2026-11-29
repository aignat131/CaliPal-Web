export type EmailLang = 'RO' | 'EN'

/** Language for emails to a user: their app setting (mirrored on users/{uid}.language), default Romanian. */
export function emailLangOf(userData: { language?: unknown } | undefined | null): EmailLang {
  return userData?.language === 'EN' ? 'EN' : 'RO'
}

/** "Salut, Ana! 👋" / "Hi, Ana! 👋" */
export function greetingHtml(lang: EmailLang, recipientName: string, esc: (s: string) => string): string {
  const firstName = (recipientName ?? '').split(' ')[0]
  const hi = lang === 'EN' ? 'Hi' : 'Salut'
  return firstName && firstName !== 'Utilizator'
    ? `${hi}, <strong style="color:#F9FAFB;">${esc(firstName)}</strong>! 👋`
    : `${hi}! 👋`
}
