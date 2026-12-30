import { MODULE_PLANS_RELEASED, MODULE_RELEASE_DAY } from '../../../shared/utils/modules'
import { planMailDue } from '../../../shared/utils/planSwitch'
import { runPlanAnnouncements, runPlanNewsLive, runPlanNotices, type PlanAnnouncementsResult, type PlanNoticesResult } from '../../services/planNotice.service'

/**
 * The emails about the new plans that go out by themselves (set by the owner on 30 December 2026; the times are in
 * shared/utils/planSwitch.ts, who gets what in server/services/planNotice.service.ts):
 *
 * - the early announcement, from 18:00 on 30 December 2026 (Hong Kong) until the new plans are released, to
 *   everybody who has not had it. Someone who joins meanwhile gets it within minutes;
 * - the emails of the release day, from 23:59 on 31 December 2026 (Hong Kong) and only once the new plans are
 *   released: the notice with the link to customers on an old plan, and a short email with a button to the price
 *   cards to everybody else who had the announcement.
 *
 * It runs every minute. Outside those times it asks the database nothing. Nobody gets an email twice: an account is
 * marked in the same step that takes it. The follow-ups of the notice are another job (billing:switchRemind).
 *
 * A trial run sends nothing and marks nothing. It answers with the emails that would go out, also before it is time:
 *   runTask('billing:planMail', { payload: { dryRun: true } })
 *   On a developer's computer: http://localhost:3000/_nitro/tasks/billing:planMail?dryRun=true
 *
 * On a developer's computer the timer does nothing, and a real run is refused: the local website and the live one
 * share one database and one mail service, and the live one sends these emails.
 */
interface PlanMailResult {
  announcements: PlanAnnouncementsResult | null
  notices: PlanNoticesResult | null
  news: PlanAnnouncementsResult | null
}

export default defineTask<PlanMailResult | { skipped: string }>({
  meta: { name: 'billing:planMail', description: 'The early announcement of the new plans, and the emails of the release day' },
  async run({ payload }) {
    const dryRun = payload?.dryRun === true || payload?.dryRun === 'true'
    if (import.meta.dev && !dryRun) return { result: { skipped: 'On a developer\'s computer these emails are never sent: hand over dryRun true to see who would get them.' } }
    if (dryRun) {
      return { result: { announcements: await runPlanAnnouncements({ dryRun }), notices: await runPlanNotices({ dryRun }), news: await runPlanNewsLive({ dryRun }) } }
    }
    const due = planMailDue(Date.now(), MODULE_PLANS_RELEASED, MODULE_RELEASE_DAY)
    const result: PlanMailResult = {
      announcements: due.announce ? await runPlanAnnouncements() : null,
      notices: due.notice ? await runPlanNotices() : null,
      news: due.notice ? await runPlanNewsLive() : null
    }
    const sent = (result.announcements?.sent ?? 0) + (result.notices?.sent ?? 0) + (result.news?.sent ?? 0)
    const failed = (result.announcements?.failed ?? 0) + (result.notices?.failed ?? 0) + (result.news?.failed ?? 0)
    if (sent || failed) {
      console.info('[billing] plan mail', JSON.stringify({
        announcements: result.announcements && { sent: result.announcements.sent, failed: result.announcements.failed, left: result.announcements.left },
        notices: result.notices && { due: result.notices.due, sent: result.notices.sent, failed: result.notices.failed },
        news: result.news && { sent: result.news.sent, failed: result.news.failed, left: result.news.left }
      }))
    }
    return { result }
  }
})
