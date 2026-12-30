import { saveReportSwitches } from '../../services/account.service'

// The "Email reports" switches in Settings → Your profile. They are the person's own: every team member can change
// theirs whatever their role, and it changes nothing for anyone else on the account.
export default defineEventHandler(async (event): Promise<ReportSwitches> => {
  const ws = await requireMember(event)
  return saveReportSwitches(event, ws, await validateBody(event, reportSwitchesSchema))
})
