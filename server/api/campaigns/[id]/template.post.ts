import { saveTemplate } from '../../../services/campaignTemplates.service'

/** Keeps a campaign as a template. */
export default defineEventHandler(async (event) => {
  const ws = await requirePostEditor(event)
  rateLimit(event, 'campaigns', 60, 10 * 60_000)
  const { title } = await validateBody(event, saveTemplateSchema)
  await saveTemplate(event, ws, campaignParam(event), title)
  await logActivity(event, ws, 'campaign.template', `"${title}"`)
  setResponseStatus(event, 204)
  return null
})
