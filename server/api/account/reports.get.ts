import { getReportSwitches } from '../../services/account.service'

// Which of the daily, weekly and monthly report the person who is logged in gets. Their own, whatever their role.
export default defineEventHandler(async (event): Promise<ReportSwitches> => {
  return getReportSwitches(event, await requireMember(event))
})
