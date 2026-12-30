import { planSwitchBoard, runPlanAnnouncements, runPlanNotices, runSwitchReminders } from '../../../services/planNotice.service'

/**
 * Subscriptions → Switch offer: whether the notice about the new plans can be sent, who is due it, and every switch
 * so far. With `?recipients=1` it also lists each email address and the paragraph it would get (a trial run: nothing
 * is sent, nothing is marked). That list asks Stripe for each customer's address, so it is only made when asked for.
 * With `?followUps=1` it lists, the same way, who is due a follow-up today, and with `?announcement=1` who has not
 * had the early announcement yet.
 */
export default defineEventHandler(async (event) => {
  await requireStaff(event, 'subscriptions.view')
  const board = await planSwitchBoard()
  const query = getQuery(event)
  if (query.recipients !== '1' && query.followUps !== '1' && query.announcement !== '1') return { board, recipients: null, followUps: null, announcement: null }
  await requireStaff(event, 'subscriptions.manage')
  return {
    board,
    recipients: query.recipients === '1' ? await runPlanNotices({ dryRun: true }) : null,
    followUps: query.followUps === '1' ? await runSwitchReminders({ dryRun: true }) : null,
    announcement: query.announcement === '1' ? await runPlanAnnouncements({ dryRun: true }) : null
  }
})
