import type { H3Event } from 'h3'
import { z } from 'zod'

/** The campaign, post or picture named in the address. Anything that is no id is simply "not found". */
export function campaignParam(event: H3Event, name: 'id' | 'post' | 'picture' = 'id'): string {
  const id = z.uuid().safeParse(getRouterParam(event, name))
  if (!id.success) throw createError({ statusCode: 404, message: 'Campaign not found.' })
  return id.data
}

/** For every route that changes a campaign: the person may make posts, and the account has a plan. */
export async function requirePostEditor(event: H3Event): Promise<Workspace> {
  const ws = await requireMember(event, 'social.post')
  await requirePlan(event, ws)
  return ws
}
