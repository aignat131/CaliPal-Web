import { type EmailLang, greetingHtml } from './lang'

const STR = {
  RO: {
    title: (c: string) => `Antrenament nou în ${c}`,
    added: 'Un antrenament nou a fost adăugat în comunitatea ta.',
    by: 'Organizat de',
    date: 'Data', time: 'Oră', location: 'Locație',
    question: 'Participi la antrenament?',
    cta: 'Vezi antrenamentul →',
    footer: (c: string) => `Ai primit acest email deoarece ești membru al comunității ${c} pe CaliPal.`,
    unsub: 'Dezabonare notificări email',
  },
  EN: {
    title: (c: string) => `New training in ${c}`,
    added: 'A new training was added to your community.',
    by: 'Organized by',
    date: 'Date', time: 'Time', location: 'Location',
    question: 'Are you coming?',
    cta: 'View training →',
    footer: (c: string) => `You received this email because you are a member of ${c} on CaliPal.`,
    unsub: 'Unsubscribe from email notifications',
  },
}

/** Generates the HTML email body for a training announcement. */
export function trainingEmailHtml({
  lang = 'RO',
  recipientName,
  trainingName,
  communityName,
  dateLabel,
  timeLabel,
  location,
  description,
  authorName,
  trainingUrl,
  unsubscribeUrl,
}: {
  lang?: EmailLang
  recipientName: string
  trainingName: string
  communityName: string
  dateLabel: string
  timeLabel: string
  location: string
  description: string
  authorName: string
  trainingUrl: string
  unsubscribeUrl: string
}): string {
  const L = STR[lang]
  const greeting = greetingHtml(lang, recipientName, escHtml)

  const descHtml = description
    ? `<p style="margin:0 0 20px;color:#9CA3AF;font-size:14px;line-height:1.6;">${escHtml(description)}</p>`
    : ''

  const locationHtml = location
    ? `<tr><td style="padding:6px 0;color:#6B7280;font-size:13px;">📍 ${L.location}</td><td style="padding:6px 0 6px 16px;color:#F9FAFB;font-size:13px;font-weight:600;">${escHtml(location)}</td></tr>`
    : ''

  return `<!DOCTYPE html>
<html lang="${lang.toLowerCase()}">
<head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escHtml(L.title(communityName))}</title></head>
<body style="margin:0;padding:0;background:#0D2E2B;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#0D2E2B;min-height:100vh;">
    <tr><td align="center" style="padding:40px 16px;">
      <table width="100%" style="max-width:520px;">

        <!-- Logo -->
        <tr><td style="padding-bottom:28px;text-align:center;">
          <span style="display:inline-block;background:#1ED75F18;border:1px solid #1ED75F30;border-radius:14px;padding:10px 20px;">
            <span style="color:#1ED75F;font-size:20px;font-weight:900;letter-spacing:-0.5px;">CaliPal</span>
          </span>
        </td></tr>

        <!-- Card -->
        <tr><td style="background:#164742;border-radius:20px;padding:28px;border:1px solid #1ED75F20;">

          <!-- Greeting -->
          <p style="margin:0 0 20px;color:#9CA3AF;font-size:15px;line-height:1.5;">${greeting}<br>
          <span style="color:#6B7280;font-size:13px;">${L.added}</span></p>

          <!-- Community badge -->
          <p style="margin:0 0 12px;font-size:11px;font-weight:700;color:#1ED75F;letter-spacing:2px;text-transform:uppercase;">${escHtml(communityName)}</p>

          <!-- Title -->
          <h1 style="margin:0 0 6px;color:#F9FAFB;font-size:22px;font-weight:900;line-height:1.2;">${escHtml(trainingName)}</h1>
          <p style="margin:0 0 20px;color:#6B7280;font-size:13px;">${L.by} ${escHtml(authorName)}</p>

          <!-- Details table -->
          <table width="100%" cellpadding="0" cellspacing="0" style="margin-bottom:20px;border-top:1px solid rgba(255,255,255,0.08);padding-top:16px;">
            <tr><td style="padding:6px 0;color:#6B7280;font-size:13px;">📅 ${L.date}</td><td style="padding:6px 0 6px 16px;color:#F9FAFB;font-size:13px;font-weight:600;">${escHtml(dateLabel)}</td></tr>
            <tr><td style="padding:6px 0;color:#6B7280;font-size:13px;">🕐 ${L.time}</td><td style="padding:6px 0 6px 16px;color:#F9FAFB;font-size:13px;font-weight:600;">${escHtml(timeLabel)}</td></tr>
            ${locationHtml}
          </table>

          ${descHtml}

          <!-- CTA -->
          <p style="margin:0 0 20px;color:#D1D5DB;font-size:15px;font-weight:600;">${L.question}</p>
          <a href="${trainingUrl}" style="display:block;background:#1ED75F;color:#000;text-align:center;padding:14px 24px;border-radius:12px;font-size:15px;font-weight:900;text-decoration:none;letter-spacing:0.2px;">
            ${L.cta}
          </a>

        </td></tr>

        <!-- Footer -->
        <tr><td style="padding:24px 0 8px;text-align:center;">
          <p style="margin:0 0 8px;color:#4B5563;font-size:12px;">${escHtml(L.footer(communityName))}</p>
          <a href="${unsubscribeUrl}" style="color:#374151;font-size:12px;text-decoration:underline;">${L.unsub}</a>
        </td></tr>

      </table>
    </td></tr>
  </table>
</body>
</html>`
}

function escHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}
