import { fillAccountCountry } from '../../services/account.service'
import { saveSiteLocation } from '../../services/contentSetup.service'
import { addSite } from '../../services/sites.service'

export default defineEventHandler(async (event) => {
  const ws = await requireMember(event, 'sites.add')
  await requirePlan(event, ws)
  const { domain, country, city, serviceArea } = await validateBody(event, addSiteSchema)
  const site = await addSite(event, ws.accountId, domain)
  // Where the business is, asked in the same form as the address. The website is already added by now, so a failure
  // here is not an error for the customer: the first scan asks for the place instead.
  if (country) {
    try {
      await saveSiteLocation(useAdminSupabase(event), ws.accountId, site.id, { country, city: city ?? '', serviceArea: serviceArea ?? '' })
      await fillAccountCountry(ws.accountId, country)
    } catch (err) {
      console.warn('[sites] location', (err as Error).message)
    }
  }
  await logActivity(event, ws, 'site.add', `Added ${domain}`)
  setResponseStatus(event, 201)
  return site
})
