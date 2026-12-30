import { z } from 'zod'
import type { H3Event } from 'h3'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { Staff } from '../../utils/staff'
import { REVIEW_COLUMNS, forgetSiteReviews, giveReviewReward, removeReview, reviewFilesSchema, reviewInputSchema, reviewOf, reviewTickets, reviewsBase, saveReview, toMyReview, type ReviewInputChecked, type ReviewRow } from '../reviews'

/**
 * The admin's Website → Reviews: what customers wrote about us, and what the public pages show of it.
 *
 * A review waits here until staff approve it. Staff choose the order on the Reviews page and which reviews the home
 * page shows, add an English translation, and can take a photo, the video or the profile picture off a review while
 * keeping its words. The stars and words of a review a customer typed themselves cannot be changed here: what the
 * website shows under a customer's name is what that customer wrote. Staff can type in a review a customer sent
 * another way (by email, on LINE), but only for someone who has an account.
 * Approving the first review of an account adds its thank-you credit, one extra full scan, once per account.
 */

const toAdmin = (row: ReviewRow, base: string, email: string): AdminReview => ({
  ...toMyReview(row, base), email, onHome: row.on_home, position: row.position,
  createdAt: row.created_at, updatedAt: row.updated_at, publishedAt: row.published_at, updatedBy: row.updated_by
})

/** The login of each of these people. */
async function emailsOf(db: SupabaseClient, userIds: string[]): Promise<Map<string, string>> {
  if (!userIds.length) return new Map()
  const { data, error } = await db.from('account_members').select('user_id, email').in('user_id', userIds)
  if (error) dbError(error, 'load review writers')
  return new Map((data as { user_id: string; email: string }[]).map(m => [m.user_id, m.email]))
}

const one = async (event: H3Event, row: ReviewRow): Promise<AdminReview> =>
  toAdmin(row, reviewsBase(event), (await emailsOf(useAdminSupabase(event), [row.user_id])).get(row.user_id) ?? '')

async function load(event: H3Event, id: string): Promise<ReviewRow> {
  const { data, error } = await useAdminSupabase(event).from('site_reviews').select(REVIEW_COLUMNS).eq('id', id).maybeSingle()
  if (error) dbError(error, 'load review')
  if (!data) throw createError({ statusCode: 404, message: 'This review no longer exists. The customer may have deleted it.' })
  return data as unknown as ReviewRow
}

/** Every review, whatever its status: in staff's order, then the newest first. */
export async function listAdminReviews(event: H3Event): Promise<{ reviews: AdminReview[] }> {
  const db = useAdminSupabase(event)
  const { data, error } = await db.from('site_reviews').select(REVIEW_COLUMNS).order('position').order('updated_at', { ascending: false }).limit(1000)
  if (error) dbError(error, 'load reviews')
  const rows = data as unknown as ReviewRow[]
  const emails = await emailsOf(db, rows.map(r => r.user_id))
  const base = reviewsBase(event)
  return { reviews: rows.map(r => toAdmin(r, base, emails.get(r.user_id) ?? '')) }
}

/**
 * How many reviews wait for approval: new ones, and ones their writer changed. The number in the bubble on the
 * Reviews tab, and part of the one next to "Website" in the admin menu, so staff see there is something to look at
 * without opening the list.
 */
export async function countWaitingReviews(event: H3Event): Promise<number> {
  const { count, error } = await useAdminSupabase(event).from('site_reviews').select('id', { count: 'exact', head: true }).eq('status', 'pending')
  if (error) dbError(error, 'count waiting reviews')
  return count ?? 0
}

/** The customer who logs in with this email. A review can only belong to someone who has an account. */
async function customerByEmail(event: H3Event, email: string): Promise<{ userId: string; accountId: string }> {
  const { data, error } = await useAdminSupabase(event).from('account_members')
    .select('user_id, account_id').ilike('email', email.trim().replace(/[\\%_]/g, '\\$&')).maybeSingle()
  if (error) dbError(error, 'find customer')
  const seat = data as { user_id: string | null; account_id: string } | null
  if (!seat?.user_id) throw createError({ statusCode: 422, message: 'No customer logs in with this email. A review can only be added for someone who has an account.' })
  return { userId: seat.user_id, accountId: seat.account_id }
}

const emailField = z.email({ error: 'Please type the email the customer logs in with.' })

export const adminReviewFilesSchema = reviewFilesSchema.extend({
  /** The review the files are for, or the email of the customer a new review is being added for. */
  id: z.uuid().optional(),
  email: emailField.optional()
})

/** One-time upload addresses for files staff add to a customer's review. */
export async function adminReviewTickets(event: H3Event, input: z.output<typeof adminReviewFilesSchema>): Promise<{ tickets: ReviewTicket[] }> {
  const userId = input.id ? (await load(event, input.id)).user_id : input.email ? (await customerByEmail(event, input.email)).userId : null
  if (!userId) throw createError({ statusCode: 422, message: 'Please type the email the customer logs in with first.' })
  return { tickets: await reviewTickets(event, userId, input.files) }
}

export const adminReviewAddSchema = reviewInputSchema.extend({ email: emailField })

/** Staff type in a review a customer sent another way. It goes under "Waiting" like any other, until it is approved. */
export async function addAdminReview(event: H3Event, staff: Staff, input: z.output<typeof adminReviewAddSchema>): Promise<AdminReview> {
  const owner = await customerByEmail(event, input.email)
  if (await reviewOf(event, owner.userId)) throw createError({ statusCode: 409, message: 'This customer already has a review. Find it in the list and change that one.' })
  const row = await saveReview(event, owner, input, staff)
  await logAdmin(event, staff, 'website.review_add', row.account_id, { customer: input.email.trim().toLowerCase(), name: row.name, stars: row.rating })
  return one(event, row)
}

/** Staff change a review: name, job title, profile picture, photos, video. (And the words, of a review staff typed in.) */
export async function editAdminReview(event: H3Event, staff: Staff, id: string, input: ReviewInputChecked): Promise<AdminReview> {
  const old = await load(event, id)
  const row = await saveReview(event, { userId: old.user_id, accountId: old.account_id }, input, staff)
  await logAdmin(event, staff, 'website.review_edit', row.account_id, { name: row.name })
  return one(event, row)
}

export const adminReviewPatchSchema = z.object({
  status: z.enum(['pending', 'published', 'hidden']).optional(),
  onHome: z.boolean().optional(),
  translation: z.string().max(10_000).optional()
})

/** Approve, hide, tick for the home page, or change the English translation. */
export async function patchAdminReview(event: H3Event, staff: Staff, id: string, input: z.output<typeof adminReviewPatchSchema>): Promise<AdminReview> {
  const db = useAdminSupabase(event)
  const old = await load(event, id)
  const patch: Record<string, unknown> = {}

  if (input.status && input.status !== old.status) {
    patch.status = input.status
    if (input.status === 'published') {
      patch.published_at = old.published_at ?? new Date().toISOString()
      // A review that comes onto the website goes to the top of the Reviews page. Staff can move it from there.
      const { data, error } = await db.from('site_reviews').select('position').eq('status', 'published').order('position').limit(1)
      if (error) dbError(error, 'find the top of the reviews')
      patch.position = ((data as { position: number }[])[0]?.position ?? 1) - 1
    }
  }
  if (input.onHome !== undefined && input.onHome !== old.on_home) patch.on_home = input.onHome
  if (input.translation !== undefined) {
    const translation = tidyReviewText(input.translation)
    if (translation.length > REVIEW_LIMITS.text) throw createError({ statusCode: 422, message: `The translation is too long. Please keep it under ${REVIEW_LIMITS.text} characters.` })
    if (translation !== old.translation) patch.translation = translation
  }
  if (!Object.keys(patch).length) return one(event, old)

  const { data, error } = await db.from('site_reviews').update({ ...patch, updated_by: staff.email }).eq('id', id).select(REVIEW_COLUMNS).single()
  if (error) dbError(error, 'change review')
  const row = data as unknown as ReviewRow
  forgetSiteReviews()

  if (patch.status) await logAdmin(event, staff, { published: 'website.review_approve', hidden: 'website.review_hide', pending: 'website.review_wait' }[row.status], row.account_id, { name: row.name })
  if (patch.on_home !== undefined) await logAdmin(event, staff, 'website.review_home', row.account_id, { name: row.name, home: row.on_home ? 'shown' : 'not shown' })
  if (patch.translation !== undefined) await logAdmin(event, staff, 'website.review_translation', row.account_id, { name: row.name })

  // The thank-you credit: the first time a review of this account is approved, and never again (see REVIEW_REWARD).
  const reward = patch.status === 'published' ? await giveReviewReward(event, row.account_id) : 'already'
  if (reward === 'given') await logAdmin(event, staff, 'website.review_reward', row.account_id, { name: row.name, credit: '1 extra full scan' })
  const answer = await one(event, row)
  return reward === 'already' ? answer : { ...answer, reward }
}

/** Deletes a review and every file it had. */
export async function deleteAdminReview(event: H3Event, staff: Staff, id: string): Promise<{ ok: true }> {
  const row = await load(event, id)
  await removeReview(event, row)
  await logAdmin(event, staff, 'website.review_delete', row.account_id, { name: row.name, stars: row.rating })
  return { ok: true }
}

export const adminReviewOrderSchema = z.object({ ids: z.array(z.uuid()).min(1).max(1000) })

/** Saves the order staff put the reviews in: the first id is shown first. */
export async function orderAdminReviews(event: H3Event, staff: Staff, ids: string[]): Promise<{ ok: true }> {
  const { error } = await useAdminSupabase(event).rpc('set_site_review_order', { p_ids: [...new Set(ids)] })
  if (error) dbError(error, 'save the order of the reviews')
  forgetSiteReviews()
  await logAdmin(event, staff, 'website.review_order', null, { reviews: ids.length })
  return { ok: true }
}
