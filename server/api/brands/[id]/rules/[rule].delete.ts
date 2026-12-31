import { removeRule } from '../../../../services/brandBrain.service'

export default defineEventHandler(async (event) => {
  const { ws, id } = await requireBrandEditor(event)
  const { name } = await removeRule(event, ws, id, brandParam(event, 'rule'))
  await logActivity(event, ws, 'brand.rule_remove', `Removed a rule of ${name}`)
  setResponseStatus(event, 204)
  return null
})
