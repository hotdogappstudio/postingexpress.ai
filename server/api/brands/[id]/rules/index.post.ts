import { addRule } from '../../../../services/brandBrain.service'

export default defineEventHandler(async (event): Promise<BrandRule> => {
  const { ws, id } = await requireBrandEditor(event)
  rateLimit(event, 'brand-brain', 120, 10 * 60_000)
  const { name, rule } = await addRule(event, ws, id, await validateBody(event, brandRuleSchema))
  await logActivity(event, ws, 'brand.rule_add', `Added a rule to ${name}`)
  setResponseStatus(event, 201)
  return rule
})
