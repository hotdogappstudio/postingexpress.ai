import { z } from 'zod'
import { planSwitchBoard, runPlanNotices } from '../../../services/planNotice.service'

/**
 * Sends the notice about the new plans to every account on an old plan that has not had it yet. It starts each
 * account's 30 days to switch, and it cannot be taken back, so the person pressing the button sends along the
 * number of emails they were shown: when that is no longer the number, nothing is sent and they look again.
 */
const schema = z.object({ expect: z.number().int().min(1) })

export default defineEventHandler(async (event) => {
  const staff = await requireStaff(event, 'subscriptions.manage')
  const { expect } = await validateBody(event, schema)
  const board = await planSwitchBoard()
  if (board.blocker) throw createError({ statusCode: 409, message: board.blocker })
  const due = Object.values(board.due).reduce((sum, n) => sum + n, 0)
  if (due !== expect) throw createError({ statusCode: 409, message: `The number of customers has changed (now ${due}). Check the list and send again.` })
  const result = await runPlanNotices()
  await logAdmin(event, staff, 'plan_notice.send', null, { due: result.due, sent: result.sent, failed: result.failed, deadline: result.deadline })
  return { result, board: await planSwitchBoard() }
})
