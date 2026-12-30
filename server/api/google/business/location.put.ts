import { chooseLocation } from '../../../services/business.service'

// Links one of the Google account's businesses to a website. Answers with the Local tab's data for it.
export default defineEventHandler(async (event) => {
  const ws = await requireMember(event, 'integrations.connect')
  await requirePlan(event, ws)
  const { domain, location } = await validateBody(event, businessLocationSchema)
  return chooseLocation(event, ws, domain, location)
})
