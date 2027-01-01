import { fillPhrase, phrase, type PhraseValues } from './phrases'
import { needsPicture, postNetworkName, type PostCheck, type PostNetwork } from './campaigns'

/**
 * The owner's OK and the calendar (supabase/migrations/20270224000100_post_plan.sql, server/services/postPlan.service.ts).
 * No network is connected yet: a person posts by hand and says so.
 */

/** Posts that one press approves or plans at most. */
export const MAX_POSTS_PLANNED = 100
/** The longest time the calendar asks for at once: a month with the days around it. */
export const MAX_CALENDAR_DAYS = 45

export type PostState = 'waiting' | 'approved' | 'due' | 'posted'
export const POST_STATES: Record<PostState, { label: string; tone: string }> = {
  waiting: { label: phrase('Needs your OK'), tone: 'bg-amber-100 text-amber-800' },
  approved: { label: phrase('Approved'), tone: 'bg-emerald-100 text-emerald-700' },
  due: { label: phrase('Time to post'), tone: 'bg-primary text-white' },
  posted: { label: phrase('Posted'), tone: 'bg-zinc-200 text-zinc-700' }
}

/** Where a post is. A post whose time has come still needs the OK first. */
export function postState(post: { approvedAt: string | null; plannedAt: string | null; postedAt: string | null }, now: number): PostState {
  if (post.postedAt) return 'posted'
  if (!post.approvedAt) return 'waiting'
  return post.plannedAt && Date.parse(post.plannedAt) <= now ? 'due' : 'approved'
}

type Say = (english: string, values?: PhraseValues) => string
/** Why a post cannot be approved as it is. Empty: it can. The server asks the same. */
export function approvalStops(network: PostNetwork, checks: readonly PostCheck[], hasPicture: boolean, say: Say = fillPhrase): string[] {
  const stops = checks.filter(c => c.stop).map(c => c.text)
  if (needsPicture(network) && !hasPicture) stops.push(say(phrase('{network} needs a picture. Add one to the campaign.'), { network: postNetworkName(network) }))
  return stops
}

/** "Approve all" leaves out a post that has anything to look at: a number nobody gave, a doubt of the AI. */
export const cleanPost = (network: PostNetwork, checks: readonly PostCheck[], doubt: string, hasPicture: boolean): boolean =>
  !checks.length && !doubt && !approvalStops(network, checks, hasPicture).length

// ---------- Days, by the clock of the person who looks ----------

const two = (n: number) => String(n).padStart(2, '0')
/** The day a moment falls on, as "2027-01-05", by this computer's clock. */
export const dayKey = (at: Date | string | number): string => {
  const d = new Date(at)
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`
}
/** The same moment as a date-and-time field writes it. */
export const fieldTime = (at: Date | string | number): string => {
  const d = new Date(at)
  return `${dayKey(d)}T${two(d.getHours())}:${two(d.getMinutes())}`
}
/** The days of a month's calendar in whole weeks, Monday first. */
export function calendarDays(year: number, month: number): Date[] {
  const before = (new Date(year, month, 1).getDay() + 6) % 7
  const count = Math.ceil((before + new Date(year, month + 1, 0).getDate()) / 7) * 7
  return Array.from({ length: count }, (_, i) => new Date(year, month, 1 - before + i))
}
