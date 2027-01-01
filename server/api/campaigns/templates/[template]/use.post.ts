import { startFromTemplate } from '../../../../services/campaignTemplates.service'

/** Starts a new campaign from a template. */
export default defineEventHandler(async (event): Promise<{ id: string }> => {
  const ws = await requirePostEditor(event)
  rateLimit(event, 'campaigns', 60, 10 * 60_000)
  const { id, title, name } = await startFromTemplate(event, ws, campaignParam(event, 'template'), await validateBody(event, useTemplateSchema))
  await logActivity(event, ws, 'campaign.add', `"${title}" for ${name}, from a template`)
  setResponseStatus(event, 201)
  return { id }
})
