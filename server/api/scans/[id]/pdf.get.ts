import { z } from 'zod'
import { getScan } from '../../../services/scans.service'
import { chosenPlatform } from '../../../services/sites.service'
import { buildScanPdf, scanPdfFilename } from '../../../services/scan/pdf'
import { requestUiLanguage, sayIn } from '../../../utils/phrases'
import { normalizeUiLanguage, uiLanguageTag } from '../../../../shared/utils/uiLanguages'

/**
 * Downloads a branded PDF of a finished scan report. Access, plan trimming and
 * trial locking all go through getScan — same data the report page shows.
 */
export default defineEventHandler(async (event) => {
  const id = z.uuid().safeParse(getRouterParam(event, 'id'))
  if (!id.success) throw createError({ statusCode: 404, message: 'Scan not found.' })
  rateLimit(event, 'scan-pdf', 20, 10 * 60_000)

  const scan = await getScan(event, id.data, true)
  if (scan.status !== 'done' || !scan.report || !scan.scores) {
    throw createError({ statusCode: 404, message: 'This report is not ready to download yet.' })
  }

  // Prefer the language the report was written in (owner dashboard at scan time); fall back to this request.
  const language = normalizeUiLanguage(scan.report.language) ?? requestUiLanguage(event)
  const locale = language === 'en' ? 'en-GB' : uiLanguageTag(language)
  // The steps are the ones the report page shows: for the tool someone chose for this website, if anyone did.
  const ws = await requireMember(event)
  const pdf = await buildScanPdf(scan, {
    say: sayIn(language),
    locale,
    language,
    platform: await chosenPlatform(event, ws.accountId, scan.domain)
  })
  const name = scanPdfFilename(scan)

  setResponseHeaders(event, {
    'Content-Type': 'application/pdf',
    'Content-Disposition': `attachment; filename="${name}"`,
    'Cache-Control': 'private, no-store'
  })
  return pdf
})
