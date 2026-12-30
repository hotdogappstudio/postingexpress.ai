import { z } from 'zod'
import { requirePlanUse } from '../../../services/cover.service'
import { requireScanRoutine } from '../../../services/scanRoutine.service'
import { setSiteRoutine } from '../../../services/sites.service'

// Sets how often Autopilot starts a quick refresh for a website by itself: off, twice a month, every 10 days or
// weekly. Each run is one of the account's own quick refreshes of the month (see scanRoutine.service.ts).
// Open to whoever may switch Autopilot on and off: the routine is part of it.
export default defineEventHandler(async (event) => {
  const ws = await requireMember(event, 'autopilot.toggle')
  const id = z.uuid().safeParse(getRouterParam(event, 'id'))
  if (!id.success) throw createError({ statusCode: 404, message: 'Website not found.' })
  const { routine } = await validateBody(event, siteRoutineSchema)
  // Switching it off is always possible, also for an account that no longer holds SEO & GEO Scan.
  if (routine !== 'off') await requireScanRoutine(event, ws.accountId, id.data)
  // The routine spends SEO & GEO Scan's quick refreshes: the person who switches it on needs a seat in that plan.
  // (Whether the plan works on this website is checked just above.)
  if (routine !== 'off') await requirePlanUse(event, ws.accountId, 'scan')
  const site = await setSiteRoutine(event, ws.accountId, id.data, routine)
  await logActivity(event, ws, 'site.routine', `${site.domain}: scan routine ${routine === 'off' ? 'off' : SCAN_ROUTINES[routine].label.toLowerCase()}`)
  return site
})
