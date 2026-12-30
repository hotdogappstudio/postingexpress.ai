import { createHash, timingSafeEqual } from 'node:crypto'
import type { H3Event } from 'h3'

const digest = (value: string) => createHash('sha256').update(value).digest()

/** Lets through only a call signed with CRON_SECRET: Vercel's timed jobs, or the server asking itself. */
export function requireCronCall(event: H3Event, task: string) {
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  const secret = process.env.CRON_SECRET
  if (!secret) throw createError({ statusCode: 503, message: 'Timed jobs are not set up: CRON_SECRET is missing.' })
  const sent = getRequestHeader(event, 'authorization') ?? ''
  if (!timingSafeEqual(digest(sent), digest(`Bearer ${secret}`))) {
    logSecurity(event, 'cron_forged', { detail: { task } })
    throw createError({ statusCode: 401, message: 'Not allowed.' })
  }
}
