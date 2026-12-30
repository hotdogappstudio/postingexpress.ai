// The timed jobs on the live website. Nitro's own timer (nitro.scheduledTasks in nuxt.config.ts) does not run on
// Vercel, so Vercel calls these addresses on the same schedule (the "crons" in vercel.json). Vercel signs each call
// with the CRON_SECRET set in the project's environment variables. Without that secret nothing here runs.
// (The waiting line for full scans has its own address, scan-queue.get.ts: it starts scans that keep running after the answer.)
const TASKS: Record<string, string> = {
  'billing-renew': 'billing:renew',
  'trial-remind': 'billing:trialRemind',
  'switch-remind': 'billing:switchRemind',
  'plan-mail': 'billing:planMail',
  'autopilot-run': 'autopilot:run',
  'reports-send': 'reports:send',
  'billing-ledger': 'billing:ledger',
  'usage-daily': 'usage:daily',
  'signup-remind': 'signup:remind',
  'scan-lead-remind': 'scanLead:remind',
  'broadcast-send': 'broadcast:send',
  'blogs-keep-alive': 'blogs:keepAlive',
  'social-publish': 'social:publish',
  'content-read': 'content:read',
  'ai-pr-verify': 'aiPr:verify'
}

export default defineEventHandler(async (event) => {
  requireCronCall(event, getRouterParam(event, 'task') ?? '')
  const task = TASKS[getRouterParam(event, 'task') ?? '']
  if (!task) throw createError({ statusCode: 404, message: 'No such job.' })
  const { result } = await runTask(task, { payload: {} })
  return { task, result }
})
