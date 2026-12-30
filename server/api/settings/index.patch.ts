import { updateSettings } from '../../services/account.service'

export default defineEventHandler(async (event): Promise<AccountSettings> => {
  const ws = await requireMember(event, 'settings.edit')
  const input = await validateBody(event, settingsSchema)
  const saved = await updateSettings(event, ws, input)
  await logActivity(event, ws, 'settings.update', 'Updated business profile, notifications or preferences')
  return saved
})
