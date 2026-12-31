import { startWaitingScans } from '../../services/scan/queue'

// Starts the full scans waiting in line, as many as there are free places (see server/services/scan/queue.ts).
// Called by Vercel every minute (vercel.json) and by the server itself the moment a full scan ends. The scans keep
// running in this server function after the answer is sent.
export default defineEventHandler(async (event) => {
  requireCronCall(event, 'scan-queue')
  if (seoJobClosed('scan-queue')) return { task: 'scan:queue', result: { off: true } }
  return { task: 'scan:queue', result: { started: await startWaitingScans(event) } }
})
