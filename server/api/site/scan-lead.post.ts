import { scanLeadOffer } from '../../../shared/utils/scanLeadOffer'
import { claimScanLeadOffer } from '../../services/scanLead.service'

// Public: claim the 24-hour offer after the free homepage check (10%, or 50% off the first month while the Christmas
// promotion is on). Honeypot `company` is ignored with the same ok answer.
export default defineEventHandler(async (event) => {
  rateLimit(event, 'scan-lead', 5, 10 * 60_000)
  const { company, consent: _consent, ...input } = await validateBody(event, scanLeadSchema)
  if (company) {
    const offer = scanLeadOffer()
    return { ok: true as const, code: offer.code, expiresAt: offer.expiresAt }
  }
  await ipLimit(event, 'scan-lead', 15, 60 * 60_000)
  const result = await claimScanLeadOffer(event, input)
  return { ok: true as const, ...result }
})
