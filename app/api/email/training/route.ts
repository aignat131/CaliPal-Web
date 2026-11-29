import { NextRequest, NextResponse } from 'next/server'
import { createHmac } from 'crypto'
import { Resend } from 'resend'
import { adminDb, adminAuth } from '@/lib/firebase/admin'
import { trainingEmailHtml } from '@/lib/email/trainingTemplate'
import { parseBody } from '@/lib/api/parseBody'
import { getEmails } from '@/lib/server/emails'
import { emailLangOf, type EmailLang } from '@/lib/email/lang'

export const dynamic = 'force-dynamic'

const APP_URL = process.env.NEXT_PUBLIC_APP_URL ?? 'https://calipal.ro'
const FROM_EMAIL = process.env.EMAIL_FROM ?? 'CaliPal <noreply@calipal.ro>'
function getUnsubSecret(): string {
  const secret = process.env.UNSUBSCRIBE_SECRET
  if (!secret) throw new Error('UNSUBSCRIBE_SECRET env var is required')
  return secret
}

function unsubToken(uid: string, communityId: string): string {
  return createHmac('sha256', getUnsubSecret()).update(`${uid}:${communityId}`).digest('hex')
}

/** Format "dd/MM/yyyy HH:mm" → readable label */
function formatDateLabel(ts: string, lang: EmailLang): string {
  const m = ts.match(/^(\d{2})\/(\d{2})\/(\d{4})\s+(\d{2}):(\d{2})$/)
  if (!m) return ts
  const [, dd, mm, yyyy] = m
  const d = new Date(`${yyyy}-${mm}-${dd}`)
  return d.toLocaleDateString(lang === 'EN' ? 'en-GB' : 'ro', { weekday: 'long', day: '2-digit', month: 'long', year: 'numeric' })
}

export async function POST(req: NextRequest) {
  try {
  // ── 1. Auth: require valid Firebase ID token ───────────────────────────────
  const authHeader = req.headers.get('authorization') ?? ''
  const idToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : ''
  if (!idToken) return NextResponse.json({ ok: false }, { status: 401 })

  let callerUid: string
  try {
    const decoded = await adminAuth().verifyIdToken(idToken)
    callerUid = decoded.uid
  } catch (err) {
    console.error('[email/training] verifyIdToken failed:', err)
    return NextResponse.json({ ok: false }, { status: 401 })
  }

  // ── 2. Parse body ──────────────────────────────────────────────────────────
  const [parsed, bodyErr] = await parseBody(req)
  if (bodyErr) return bodyErr
  const {
    communityId,
    trainingId,
    trainingName,
    description,
    timeStart,
    timeEnd,
    location,
    authorName,
  } = parsed as {
    communityId: string
    trainingId: string
    trainingName: string
    description?: string
    timeStart: string
    timeEnd?: string
    location?: string
    authorName: string
  }

  if (!communityId || !trainingId || !trainingName || !timeStart) {
    return NextResponse.json({ ok: false, reason: 'missing-fields' }, { status: 400 })
  }

  // ── 3. Verify caller is staff in this community ────────────────────────────
  console.log('[email/training] step 3: checking membership for', callerUid, 'in', communityId)
  const callerMemberSnap = await adminDb()
    .collection('communities').doc(communityId)
    .collection('members').doc(callerUid)
    .get()

  if (!callerMemberSnap.exists) {
    return NextResponse.json({ ok: false, reason: 'not-member' }, { status: 403 })
  }
  const callerRole = callerMemberSnap.data()?.role as string | undefined
  const userRecord = await adminAuth().getUser(callerUid)
  const isSuperAdmin = userRecord.customClaims?.superAdmin === true
  console.log('[email/training] step 3: role=', callerRole, 'superAdmin=', isSuperAdmin)
  if (!isSuperAdmin && callerRole !== 'ADMIN' && callerRole !== 'MODERATOR' && callerRole !== 'TRAINER') {
    return NextResponse.json({ ok: false, reason: 'not-admin' }, { status: 403 })
  }

  // ── 4. Fetch community name ────────────────────────────────────────────────
  const communitySnap = await adminDb().collection('communities').doc(communityId).get()
  const communityName = (communitySnap.data()?.name as string | undefined) ?? 'Comunitate'
  console.log('[email/training] step 4: community=', communityName)

  // ── 5. Fetch all members, filter out opted-out ─────────────────────────────
  const membersSnap = await adminDb()
    .collection('communities').doc(communityId)
    .collection('members')
    .get()

  const memberUids = membersSnap.docs
    .filter(d => {
      if (d.data().emailNotifications === false) return false
      if (d.id === callerUid) return false
      return true
    })
    .map(d => d.id)

  console.log('[email/training] step 5: eligible members=', memberUids.length)

  if (memberUids.length === 0) {
    return NextResponse.json({ ok: true, sent: 0 })
  }

  // ── 6. Fetch user emails + names in batches of 30 ─────────────────────────
  const BATCH = 30
  const emailTargets: { uid: string; email: string; displayName: string; lang: EmailLang }[] = []
  const emails = await getEmails(memberUids)

  for (let i = 0; i < memberUids.length; i += BATCH) {
    const slice = memberUids.slice(i, i + BATCH)
    const userDocs = await Promise.all(
      slice.map(uid => adminDb().collection('users').doc(uid).get())
    )
    userDocs.forEach((snap, idx) => {
      const data = snap.data()
      if (data?.trainingEmailNotifications === false) return  // global opt-out
      const email = emails.get(slice[idx])
      const displayName = (data?.displayName as string | undefined) ?? ''
      if (email && email.includes('@')) {
        emailTargets.push({ uid: slice[idx], email, displayName, lang: emailLangOf(data) })
      }
    })
  }

  console.log('[email/training] step 6: targets with email=', emailTargets.length)

  if (emailTargets.length === 0) {
    return NextResponse.json({ ok: true, sent: 0 })
  }

  // ── 7. Build labels ────────────────────────────────────────────────────────
  const startTime = timeStart.slice(-5)
  const endTime = timeEnd ? timeEnd.slice(-5) : ''
  const timeLabel = endTime ? `${startTime} – ${endTime}` : startTime
  // Straight to the training: it's public, so it works even when the mail is opened logged out
  const trainingUrl = `${APP_URL}/training/${encodeURIComponent(communityId)}/${encodeURIComponent(trainingId)}`

  // ── 8. Send emails in batches of 50 (Resend batch limit) ──────────────────
  const MAIL_BATCH = 50
  let sent = 0

  for (let i = 0; i < emailTargets.length; i += MAIL_BATCH) {
    const slice = emailTargets.slice(i, i + MAIL_BATCH)
    const emails = slice.map(({ uid, email, displayName, lang }) => {
      const token = unsubToken(uid, communityId)
      const unsubscribeUrl = `${APP_URL}/api/email/unsubscribe?uid=${uid}&cid=${communityId}&t=${token}${lang === 'EN' ? '&l=en' : ''}`
      return {
        from: FROM_EMAIL,
        to: email,
        subject: `📅 ${trainingName} — ${communityName}`,
        html: trainingEmailHtml({
          lang,
          recipientName: displayName,
          trainingName,
          communityName,
          dateLabel: formatDateLabel(timeStart, lang),
          timeLabel,
          location: location ?? '',
          description: description ?? '',
          authorName,
          trainingUrl,
          unsubscribeUrl,
        }),
      }
    })

    try {
      console.log('[email/training] step 8: sending batch of', emails.length, 'emails')
      const resend = new Resend(process.env.RESEND_API_KEY)
      const result = await resend.batch.send(emails)
      console.log('[email/training] step 8: batch result=', JSON.stringify(result))
      sent += slice.length
    } catch (err) {
      console.error('[email/training] batch send error:', err)
      // Continue — partial success is better than failing all
    }
  }

  console.log('[email/training] done: sent=', sent)
  return NextResponse.json({ ok: true, sent })
  } catch (err) {
    console.error('[email/training] unhandled error:', err)
    return NextResponse.json({ ok: false, reason: 'server-error' }, { status: 500 })
  }
}
