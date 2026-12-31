import type { H3Event } from 'h3'
import { z } from 'zod'

/** An id from the address of a brand route. One that is no id at all is "not found", like one that does not exist. */
export function brandParam(event: H3Event, name: 'id' | 'fact' | 'rule' | 'market' = 'id'): string {
  const id = z.uuid().safeParse(getRouterParam(event, name))
  if (!id.success) throw createError({ statusCode: 404, message: 'Brand not found.' })
  return id.data
}

/** For every route that changes a brand: the person may do it, and the account has a plan. */
export async function requireBrandEditor(event: H3Event): Promise<{ ws: Workspace; id: string }> {
  const ws = await requireMember(event, 'brands.edit')
  await requirePlan(event, ws)
  return { ws, id: brandParam(event) }
}
