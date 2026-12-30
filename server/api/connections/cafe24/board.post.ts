import { cafe24Allowed, chooseCafe24Board, listCafe24Boards } from '../../../services/connections.service'

// The board of the connected Cafe24 shop that articles are published in.
// Without `boardNo`: the boards to choose from ({ connection: null, boards }). With it: saves the choice ({ connection }).
export default defineEventHandler(async (event) => {
  const ws = await requireMember(event, 'integrations.connect')
  await requirePlan(event, ws)
  if (!(await cafe24Allowed(event, ws.accountId))) throw createError({ statusCode: 404, message: 'Publishing to Cafe24 is not available yet.' })
  const input = await validateBody(event, cafe24BoardSchema)
  if (input.boardNo === undefined) return { connection: null, boards: await listCafe24Boards(event, ws, input.domain) }
  return { connection: await chooseCafe24Board(event, ws, input.domain, input.boardNo) }
})
