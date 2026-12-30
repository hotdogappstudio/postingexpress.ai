import { z } from 'zod'
import type { H3Event } from 'h3'
import type { Staff } from '../../utils/staff'

/**
 * Remarks staff write about a customer (the "Staff remarks" box on the customer's page). For the team only: no
 * customer-facing page or API ever reads this table.
 */

export const remarkSchema = z.object({
  body: z.string().trim().min(1, { error: 'Please write the remark first.' })
    .max(STAFF_REMARK_MAX, { error: `A remark can be ${STAFF_REMARK_MAX.toLocaleString('en')} characters at most.` })
})

const COLUMNS = 'id, body, staff_id, staff_email, staff_role, created_at'
interface RemarkRow { id: string; body: string; staff_id: string | null; staff_email: string; staff_role: string | null; created_at: string }

/** A remark can be deleted by the person who wrote it, and by anyone who manages staff (a super admin). */
const mayDelete = (staff: Staff, r: RemarkRow) => r.staff_id === staff.id || staff.can('staff.manage')
const toRemark = (staff: Staff, r: RemarkRow): AdminRemark => ({
  id: r.id, body: r.body, author: r.staff_email, role: isStaffRole(r.staff_role) ? r.staff_role : null, createdAt: r.created_at, canDelete: mayDelete(staff, r)
})

/** Newest first. */
export async function listRemarks(event: H3Event, staff: Staff, accountId: string): Promise<AdminRemark[]> {
  const { data, error } = await useAdminSupabase(event).from('customer_remarks').select(COLUMNS)
    .eq('account_id', accountId).order('created_at', { ascending: false }).limit(200)
  if (error) dbError(error, 'list remarks')
  return (data as RemarkRow[]).map(r => toRemark(staff, r))
}

export async function addRemark(event: H3Event, staff: Staff, accountId: string, input: z.output<typeof remarkSchema>): Promise<AdminRemark> {
  const db = useAdminSupabase(event)
  // Only account owners are customers (an invited team member has no plan of their own), as on the customer's page.
  const { data: customer, error: findError } = await db.from('subscriptions').select('user_id').eq('user_id', accountId).maybeSingle()
  if (findError) dbError(findError, 'find customer')
  if (!customer) throw createError({ statusCode: 404, message: 'Customer not found.' })
  const { data, error } = await db.from('customer_remarks')
    .insert({ account_id: accountId, body: input.body, staff_id: staff.id, staff_email: staff.email, staff_role: staff.role })
    .select(COLUMNS).single()
  if (error) dbError(error, 'save remark')
  return toRemark(staff, data as RemarkRow)
}

export async function deleteRemark(event: H3Event, staff: Staff, accountId: string, remarkId: string): Promise<void> {
  const db = useAdminSupabase(event)
  const { data, error } = await db.from('customer_remarks').select(COLUMNS).eq('id', remarkId).eq('account_id', accountId).maybeSingle()
  if (error) dbError(error, 'load remark')
  if (!data) throw createError({ statusCode: 404, message: 'This remark no longer exists.' })
  const remark = data as RemarkRow
  if (!mayDelete(staff, remark)) throw createError({ statusCode: 403, message: 'Only the person who wrote a remark, or a super admin, can delete it.' })
  const { error: deleteError } = await db.from('customer_remarks').delete().eq('id', remarkId)
  if (deleteError) dbError(deleteError, 'delete remark')
  // A deleted remark leaves a trace under "Staff activity", so nothing about a customer disappears silently.
  await logAdmin(event, staff, 'remark.delete', accountId, { writer: remark.staff_email, note: remark.body.length > 200 ? `${remark.body.slice(0, 200)}…` : remark.body })
}
