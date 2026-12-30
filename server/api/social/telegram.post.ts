import { connectTelegram, requireSocial, socialPublishAllowed } from '../../services/social/accounts.service'

// Connects a Telegram channel: the person has added our bot to it as an administrator and typed the channel's name.
export default defineEventHandler(async (event) => {
  const ws = await requireMember(event, 'integrations.connect')
  await requirePlan(event, ws)
  await requireSocial(event, ws)
  if (!(await socialPublishAllowed('telegram', ws.accountId, event))) throw createError({ statusCode: 404, message: 'This network cannot be connected yet.' })
  const { domain, channel } = await validateBody(event, socialTelegramSchema)
  await connectTelegram(event, ws, domain, channel)
  return { ok: true }
})
