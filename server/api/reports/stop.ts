import { z } from 'zod'
import { escapeHtml } from '../../services/email.service'

// Public: the "Stop these emails" link under a report sent to an address under "Send reports to" (see reportMail.ts).
// Opening the link only shows a button: mail scanners open links on their own, and must not take anyone off the list.
// Pressing the button (POST) takes the address off that account's list. The link is signed for that one address.
const query = z.object({ a: z.uuid(), e: z.string().trim().toLowerCase().max(320), t: z.string().max(100) })

export default defineEventHandler(async (event) => {
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  setResponseHeader(event, 'Content-Type', 'text/html; charset=utf-8')
  setResponseHeader(event, 'X-Robots-Tag', 'noindex')
  rateLimit(event, 'report-stop', 30, 10 * 60_000)
  const lang = requestUiLanguage(event)
  const page = (body: string) => `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>PostingExpress.ai</title></head>
<body style="font-family:Arial,Helvetica,sans-serif;max-width:480px;margin:48px auto;padding:0 24px;color:#1f2430">${body}</body></html>`

  const parsed = query.safeParse(getQuery(event))
  const valid = parsed.success && isSigned(`report-stop:${parsed.data.a}:${parsed.data.e}`, parsed.data.t)
  if (!valid) {
    logSecurity(event, 'report_stop_forged', {
      email: parsed.success ? parsed.data.e : undefined,
      detail: { accountId: parsed.success ? parsed.data.a : undefined }
    })
    setResponseStatus(event, 400)
    return page(`<p>${escapeHtml(stIn(lang, 'This link is not valid.'))}</p>`)
  }
  const { a: accountId, e: email } = parsed.data

  if (event.method !== 'POST') {
    return page(`<h1 style="font-size:20px">${escapeHtml(stIn(lang, 'Stop these emails'))}</h1>
<p style="line-height:1.6">${escapeHtml(stIn(lang, 'Stop sending PostingExpress.ai reports to {email}?', { email }))}</p>
<form method="post"><button type="submit" style="background:#6c47ff;color:#fff;border:0;border-radius:999px;padding:12px 24px;font-weight:bold;font-size:15px;cursor:pointer">${escapeHtml(stIn(lang, 'Stop the emails'))}</button></form>`)
  }

  const db = useAdminSupabase(event)
  const { data, error } = await db.from('account_settings').select('report_recipients').eq('account_id', accountId).maybeSingle()
  if (error) dbError(error, 'load report recipients')
  const list = (data?.report_recipients as string[] | null) ?? []
  const kept = list.filter(r => r.trim().toLowerCase() !== email)
  if (kept.length !== list.length) {
    const { error: saveError } = await db.from('account_settings').update({ report_recipients: kept }).eq('account_id', accountId)
    if (saveError) dbError(saveError, 'remove report recipient')
  }
  return page(`<p style="line-height:1.6">${escapeHtml(stIn(lang, 'Done. {email} will not get these reports any more.', { email }))}</p>`)
})
