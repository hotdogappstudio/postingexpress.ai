import { z } from 'zod'
import type { Workspace } from '../utils/workspace'
import { MODELS } from './scan/models'
import { AiUnavailableError, chat } from './scan/openrouter'

/**
 * Writing help for a customer's review of us ("Polish my words" in the review form): the customer jots down what
 * they think, and the AI tidies the spelling and the sentences. No review is saved here. The customer gets the
 * tidied words back in the form, reads them, changes what they like, and sends the review themselves, or goes
 * back to their own words.
 *
 * What the AI may and may not do is in reviewPolishPrompt (shared/utils/reviews.ts): it tidies, it never adds.
 * The cost is ours, not the customer's: it is recorded as our own use ("internal"), against no plan's budget.
 *
 * It is limited (REVIEW_POLISH): three presses a day per account, and a minute's break after each. Both are
 * counted in the database, so they hold on every device and every server. A press that gave the customer nothing,
 * because the AI could not be reached, is given back; the minute's break stays.
 */

export const reviewPolishSchema = z.object({
  text: z.string({ error: 'Please write a few words first.' }).max(10_000, { error: filledPhrase('Your review is too long. Please keep it under {max} characters.', { max: REVIEW_LIMITS.text }) })
})

// ---------- The limit ----------

const pressKey = (accountId: string) => `review-polish:${accountId}`
const gapKey = (accountId: string) => `review-polish-gap:${accountId}`

/** Counts one more use (see take_rate in the database). False when the limit is passed. Refused when it cannot be counted. */
async function take(key: string, limit: number, seconds: number): Promise<boolean> {
  const { data, error } = await useAdminSupabase().rpc('take_rate', { p_key: key, p_limit: limit, p_seconds: seconds })
  if (error) {
    console.error('[reviews] writing help limit:', error.message)
    throw createError({ statusCode: 503, message: 'Please try again in a minute.' })
  }
  return data === true
}

/** What the account has left. A careful guess (wait the whole break) when it cannot be read. */
async function allowance(accountId: string): Promise<ReviewPolishAllowance> {
  const { data, error } = await useAdminSupabase().from('rate_counters').select('key, n, reset_at').in('key', [pressKey(accountId), gapKey(accountId)])
  if (error) {
    console.error('[reviews] writing help allowance:', error.message)
    return { left: null, waitSeconds: REVIEW_POLISH.gapSeconds }
  }
  const now = Date.now()
  const running = (key: string) => (data as { key: string; n: number; reset_at: string }[]).find(row => row.key === key && Date.parse(row.reset_at) > now)
  const presses = running(pressKey(accountId))
  const gap = running(gapKey(accountId))
  return {
    left: Math.max(0, REVIEW_POLISH.presses - (presses?.n ?? 0)),
    waitSeconds: gap ? Math.min(REVIEW_POLISH.gapSeconds, Math.max(1, Math.ceil((Date.parse(gap.reset_at) - now) / 1000))) : 0
  }
}

/** Takes one press off the count again. Only this account's own presses move the number, a minute apart, so reading it first is safe. */
async function giveBack(accountId: string) {
  const db = useAdminSupabase()
  const { data } = await db.from('rate_counters').select('n').eq('key', pressKey(accountId)).maybeSingle()
  const n = (data as { n: number } | null)?.n ?? 0
  if (n > 0) await db.from('rate_counters').update({ n: n - 1 }).eq('key', pressKey(accountId)).eq('n', n)
}

/** "Please wait … before you polish again." with the time left, as a whole sentence for each way of saying the time. */
const waitError = (now: ReviewPolishAllowance) => {
  const seconds = now.waitSeconds || REVIEW_POLISH.gapSeconds
  if (seconds >= REVIEW_POLISH.gapSeconds) return sayError(429, 'Please wait a minute before you polish again.', undefined, { ...now })
  return seconds === 1
    ? sayError(429, 'Please wait 1 second before you polish again.', undefined, { ...now })
    : sayError(429, 'Please wait {seconds} seconds before you polish again.', { seconds }, { ...now })
}

// ---------- A press ----------

export async function polishReview(ws: Workspace, input: string): Promise<ReviewPolishAnswer> {
  // Words that cannot be tidied use up nothing.
  const text = tidyReviewText(input)
  if (text.length < REVIEW_LIMITS.textMin) throw createError({ statusCode: 422, message: 'Please write a few words first. Rough notes are fine: we tidy them for you.' })
  if (text.length > REVIEW_LIMITS.text) throw sayError(422, 'Your review is too long. Please keep it under {max} characters.', { max: REVIEW_LIMITS.text })

  const usedUp = () => sayError(
    429,
    'You have used your {presses} polishes for today. Your words are fine as they are: you can change them yourself and send your review.',
    { presses: REVIEW_POLISH.presses },
    { left: 0, waitSeconds: 0 } satisfies ReviewPolishAllowance
  )
  // The break first: a press that came too soon does not use up one of the day's three.
  if (!await take(gapKey(ws.accountId), 1, REVIEW_POLISH.gapSeconds)) {
    const now = await allowance(ws.accountId)
    // Waiting helps nobody who has none left: say that instead.
    if (now.left === 0) throw usedUp()
    throw waitError(now)
  }
  if (!await take(pressKey(ws.accountId), REVIEW_POLISH.presses, REVIEW_POLISH.windowHours * 3600)) throw usedUp()

  const { system, prompt } = reviewPolishPrompt(text)
  try {
    const better = await withUsage({ accountId: ws.accountId, feature: 'review_polish', trigger: 'customer', paidWith: 'internal' }, async () => {
      // Three quick tries at most, inside half a minute: the customer is waiting with the form open, and their own
      // words are good enough. An answer takes about a second. The extra tries are for a call that failed, and for
      // an answer we cannot use (see cleanPolishedReview): now and then the model adds a remark of its own (seen
      // about one time in six with Traditional Chinese), and asking again gives a clean answer.
      const deadline = Date.now() + 30_000
      let problem: unknown = new Error('nothing usable came back')
      for (let attempt = 0; attempt < 3; attempt++) {
        try {
          const res = await chat({ model: MODELS.helper, system, prompt, temperature: 0.2, maxTokens: 1600, tries: 1, timeoutMs: 15_000, deadline, usage: { section: 'content', step: 'review_polish' } })
          const clean = cleanPolishedReview(res.text, text)
          if (clean) return clean
        } catch (err) {
          if (err instanceof AiUnavailableError) throw err
          problem = err
        }
      }
      throw problem
    })
    return { text: better, ...await allowance(ws.accountId) }
  } catch (err) {
    console.warn('[reviews] writing help:', (err as Error).message)
    await giveBack(ws.accountId).catch(() => null)
    throw createError({
      statusCode: err instanceof AiUnavailableError ? 503 : 502,
      message: 'We could not tidy your words just now, so this try was not counted. Your words are fine as they are: you can send your review, or try again in a minute.',
      data: await allowance(ws.accountId)
    })
  }
}
