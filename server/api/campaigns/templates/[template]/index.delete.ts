import { removeTemplate } from '../../../../services/campaignTemplates.service'

export default defineEventHandler(async (event) => {
  const ws = await requirePostEditor(event)
  rateLimit(event, 'campaigns', 60, 10 * 60_000)
  const { title } = await removeTemplate(event, ws, campaignParam(event, 'template'))
  await logActivity(event, ws, 'campaign.template_remove', `"${title}"`)
  setResponseStatus(event, 204)
  return null
})
