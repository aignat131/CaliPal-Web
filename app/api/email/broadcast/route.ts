import { NextRequest, NextResponse } from 'next/server'
import { Resend } from 'resend'
import { adminDb, adminAuth } from '@/lib/firebase/admin'
import { broadcastEmailHtml } from '@/lib/email/broadcastTemplate'
import { parseBody } from '@/lib/api/parseBody'
import { getEmails } from '@/lib/server/emails'
import { emailLangOf, type EmailLang } from '@/lib/email/lang'

export const dynamic = 'force-dynamic'

const FROM_EMAIL  = process.env.EMAIL_FROM ?? 'CaliPal <noreply@calipal.ro>'
const APP_URL     = process.env.NEXT_PUBLIC_APP_URL ?? 'https://calipal.ro'
const SUPERADMIN_EMAIL = process.env.SUPERADMIN_EMAIL ?? ''

export async function POST(req: NextRequest) {
  try {
    // ── 1. Auth — superadmin only ─────────────────────────────────────────────
    const authHeader = req.headers.get('authorization') ?? ''
    const idToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : ''
    if (!idToken) return NextResponse.json({ ok: false }, { status: 401 })

    let callerUid: string
    let callerEmail: string
    try {
      const decoded = await adminAuth().verifyIdToken(idToken)
      callerUid  = decoded.uid
      callerEmail = decoded.email ?? ''
    } catch {
      return NextResponse.json({ ok: false }, { status: 401 })
    }

    if (!SUPERADMIN_EMAIL || callerEmail !== SUPERADMIN_EMAIL) {
      return NextResponse.json({ ok: false, reason: 'not-superadmin' }, { status: 403 })
    }

    // ── 2. Parse body ─────────────────────────────────────────────────────────
    const [parsed, bodyErr] = await parseBody(req)
    if (bodyErr) return bodyErr
    const { subject, body, subjectEn, bodyEn } = parsed as {
      subject: string; body: string
      /** Optional English version — sent to users whose app is in English */
      subjectEn?: string; bodyEn?: string
    }
    const hasEn = typeof subjectEn === 'string' && subjectEn.trim().length > 0
      && typeof bodyEn === 'string' && bodyEn.trim().length > 0
      && subjectEn.length <= 150 && bodyEn.length <= 5000

    if (!subject?.trim() || !body?.trim()) {
      return NextResponse.json({ ok: false, reason: 'missing-fields' }, { status: 400 })
    }

    // ── 3. Fetch all users with newsEmailNotifications !== false ──────────────
    // Firestore doesn't index missing fields so we fetch all and filter in-memory
    const usersSnap = await adminDb().collection('users').get()

    const wanted = usersSnap.docs.filter(d => d.data().newsEmailNotifications !== false && d.id !== callerUid)
    const emails = await getEmails(wanted.map(d => d.id))
    const targets: { email: string; displayName: string; lang: EmailLang }[] = []
    wanted.forEach(d => {
      const data = d.data()
      const email = emails.get(d.id)
      if (!email) return
      targets.push({ email, displayName: data.displayName ?? 'Utilizator', lang: emailLangOf(data) })
    })

    if (targets.length === 0) {
      return NextResponse.json({ ok: true, sent: 0 })
    }

    // ── 4. Send in batches of 50 (Resend batch limit) ─────────────────────────
    // Resend rejects a whole batch if one address is bad, and reports it as
    // { error } rather than throwing. A failed batch is retried one by one so
    // only the bad addresses are skipped.
    const resend = new Resend(process.env.RESEND_API_KEY)
    const MAIL_BATCH = 50
    let sent = 0
    let failed = 0

    for (let i = 0; i < targets.length; i += MAIL_BATCH) {
      const slice = targets.slice(i, i + MAIL_BATCH)
      const emails = slice.map(({ email, displayName, lang }) => {
        const useEn = lang === 'EN' && hasEn
        const s = useEn ? subjectEn!.trim() : subject
        const b = useEn ? bodyEn!.trim() : body
        return {
          from: FROM_EMAIL,
          to: email,
          subject: s,
          html: broadcastEmailHtml({ lang, recipientName: displayName, subject: s, body: b, appUrl: APP_URL }),
        }
      })
      let batchOk = false
      try {
        const { error } = await resend.batch.send(emails)
        if (error) console.error('[email/broadcast] batch rejected, retrying one by one:', error.message)
        else batchOk = true
      } catch (err) {
        console.error('[email/broadcast] batch error, retrying one by one:', err)
      }
      if (batchOk) { sent += slice.length; continue }
      for (const mail of emails) {
        try {
          const { error } = await resend.emails.send(mail)
          if (error) { failed++; console.error('[email/broadcast] skipped one address:', error.message) }
          else sent++
        } catch (err) {
          failed++
          console.error('[email/broadcast] send error:', err)
        }
      }
    }

    return NextResponse.json({ ok: true, sent, failed, total: targets.length })
  } catch (err) {
    console.error('[email/broadcast] error:', err)
    return NextResponse.json({ ok: false, reason: 'server-error' }, { status: 500 })
  }
}
