import { NextRequest, NextResponse } from 'next/server'
import { Resend } from 'resend'
import { adminDb, adminAuth } from '@/lib/firebase/admin'
import { messageEmailHtml, messageEmailSubject } from '@/lib/email/messageTemplate'
import { emailLangOf } from '@/lib/email/lang'
import { FieldValue } from 'firebase-admin/firestore'
import { parseBody } from '@/lib/api/parseBody'
import { getEmail } from '@/lib/server/emails'

const EMAIL_RATE_LIMIT = 5 // max new-conversation emails per sender per hour

export const dynamic = 'force-dynamic'

const FROM_EMAIL = process.env.EMAIL_FROM ?? 'CaliPal <noreply@calipal.ro>'
const APP_URL    = process.env.NEXT_PUBLIC_APP_URL ?? 'https://calipal.ro'

export async function POST(req: NextRequest) {
  try {
    // ── 1. Auth ───────────────────────────────────────────────────────────────
    const authHeader = req.headers.get('authorization') ?? ''
    const idToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : ''
    if (!idToken) return NextResponse.json({ ok: false }, { status: 401 })

    let senderUid: string
    try {
      const decoded = await adminAuth().verifyIdToken(idToken)
      senderUid = decoded.uid
    } catch {
      return NextResponse.json({ ok: false }, { status: 401 })
    }

    // ── 2. Parse body ─────────────────────────────────────────────────────────
    const [parsed, bodyErr] = await parseBody(req)
    if (bodyErr) return bodyErr
    const { conversationId, recipientUid, preview } = parsed as {
      conversationId: string
      recipientUid: string
      preview: string
    }

    if (typeof conversationId !== 'string' || typeof recipientUid !== 'string' || typeof preview !== 'string'
      || !conversationId || !recipientUid || !preview) {
      return NextResponse.json({ ok: false, reason: 'missing-fields' }, { status: 400 })
    }
    if (senderUid === recipientUid) {
      return NextResponse.json({ ok: false, reason: 'self-message' }, { status: 400 })
    }

    // ── 3a. Rate limit: 5 new-conversation emails / hour per sender ──────────
    const now = Date.now()
    const windowStart = now - 60 * 60 * 1000
    const emailRateRef = adminDb().collection('email_rate').doc(senderUid)
    const emailRateSnap = await emailRateRef.get()
    const emailRateData = emailRateSnap.data() ?? {}
    const windowTs: number = emailRateData.windowStart ?? 0
    const emailCount: number = windowTs > windowStart ? (emailRateData.count ?? 0) : 0

    if (emailCount >= EMAIL_RATE_LIMIT) {
      return NextResponse.json({ ok: false, reason: 'rate-limited' }, { status: 429 })
    }

    // ── 3. Check one-time guard on conversation doc ───────────────────────────
    const convRef = adminDb().collection('conversations').doc(conversationId)
    const convSnap = await convRef.get()

    if (convSnap.exists && convSnap.data()?.firstMessageEmailSent === true) {
      // Already sent the one-time email for this conversation
      return NextResponse.json({ ok: true, skipped: 'already-sent' })
    }

    // Only a real conversation between these two people can trigger an email
    const participants: string[] = convSnap.data()?.participantIds ?? []
    if (!convSnap.exists || !participants.includes(senderUid) || !participants.includes(recipientUid)) {
      return NextResponse.json({ ok: false, reason: 'not-participant' }, { status: 403 })
    }

    // ── 4. Check recipient's preference ──────────────────────────────────────
    const recipientSnap = await adminDb().collection('users').doc(recipientUid).get()
    const recipientData = recipientSnap.data() ?? {}

    if (recipientData.messageEmailNotifications === false) {
      return NextResponse.json({ ok: true, skipped: 'opted-out' })
    }

    const recipientEmail: string = await getEmail(recipientUid)
    const recipientName: string  = recipientData.displayName ?? 'Utilizator'

    if (!recipientEmail || !recipientEmail.includes('@')) {
      return NextResponse.json({ ok: false, reason: 'no-email' }, { status: 400 })
    }

    // ── 5. Fetch sender name ──────────────────────────────────────────────────
    const senderSnap = await adminDb().collection('users').doc(senderUid).get()
    const lang = emailLangOf(recipientData)
    const senderName: string = senderSnap.data()?.displayName ?? (lang === 'EN' ? 'Someone' : 'Cineva')

    const chatUrl = `${APP_URL}/chat/${conversationId}?otherUserId=${senderUid}&otherName=${encodeURIComponent(senderName)}`

    // ── 6. Send email ─────────────────────────────────────────────────────────
    const resend = new Resend(process.env.RESEND_API_KEY)
    await resend.emails.send({
      from: FROM_EMAIL,
      to: recipientEmail,
      subject: messageEmailSubject(lang, senderName),
      html: messageEmailHtml({
        lang,
        recipientName,
        senderName,
        preview: preview.length > 120 ? preview.slice(0, 117) + '…' : preview,
        chatUrl,
      }),
    })

    // ── 7. Mark conversation so we never send again + update rate counter ────
    await Promise.all([
      convRef.set({ firstMessageEmailSent: true }, { merge: true }),
      emailRateRef.set({
        windowStart: windowTs > windowStart ? windowTs : now,
        count: FieldValue.increment(1),
      }, { merge: true }),
    ])

    return NextResponse.json({ ok: true })
  } catch (err) {
    console.error('[email/message] error:', err)
    return NextResponse.json({ ok: false, reason: 'server-error' }, { status: 500 })
  }
}
