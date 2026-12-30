import { z } from 'zod'
import { requireAiPr } from '../../../services/aiPr/access'
import { claimTracked, opportunityForAccount, planForAccount } from '../../../services/aiPr/quota'

const patchSchema = z.object({
  status: z.enum(['open', 'drafted', 'sent', 'listed', 'dismissed']).optional(),
  subject: z.string().max(300).optional(),
  body: z.string().max(8000).optional(),
  approved: z.boolean().optional()
})

// Save an edited draft, or mark the opportunity as sent, listed or dismissed. Sending stays with the customer.
export default defineEventHandler(async (event) => {
  const ws = await requireMember(event, 'pr.send')
  await requirePlan(event, ws)
  await requireAiPr(event, ws)
  const id = getRouterParam(event, 'id') ?? ''
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw createError({ statusCode: 404, message: 'Opportunity not found.' })
  const input = await validateBody(event, patchSchema)
  const { opportunity } = await opportunityForAccount(event, ws, id)
  const db = useAdminSupabase(event)
  const now = new Date().toISOString()

  if (input.subject != null || input.body != null || input.approved != null) {
    const { data: draft } = await db.from('pr_outreach_drafts').select('id').eq('opportunity_id', id)
      .order('created_at', { ascending: false }).limit(1).maybeSingle()
    if (!draft) throw createError({ statusCode: 409, message: 'Prepare a draft before you edit it.' })
    const patch: Record<string, unknown> = { updated_at: now }
    if (input.subject != null) patch.subject = input.subject
    if (input.body != null) patch.body = input.body
    if (input.approved != null) patch.approved_by_user = input.approved
    const { error } = await db.from('pr_outreach_drafts').update(patch).eq('id', draft.id)
    if (error) dbError(error, 'save draft')
  }

  if (input.status) {
    if (input.status === 'sent' && opportunity.status !== 'sent' && opportunity.status !== 'listed') {
      const plan = await planForAccount(ws.accountId)
      await claimTracked(ws.accountId, id, plan.plan, plan.unlimited)
      const { error: sentError } = await db.from('pr_outreach_drafts').update({ sent_at: now, approved_by_user: true, follow_up_at: new Date(Date.now() + 7 * 86400_000).toISOString(), updated_at: now })
        .eq('opportunity_id', id)
      if (sentError) dbError(sentError, 'mark draft sent')
    } else {
      const { error } = await db.from('pr_opportunities').update({ status: input.status, updated_at: now }).eq('id', id)
      if (error) dbError(error, 'update opportunity')
    }
  }

  return { ok: true }
})
