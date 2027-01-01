import type { H3Event } from 'h3'
import { z } from 'zod'

/** The campaign, post, picture or template named in the address. Anything that is no id is simply "not found". */
export function campaignParam(event: H3Event, name: 'id' | 'post' | 'picture' | 'template' = 'id'): string {
  const id = z.uuid().safeParse(getRouterParam(event, name))
  if (!id.success) throw createError({ statusCode: 404, message: 'Campaign not found.' })
  return id.data
}

/** The post named in an address of /api/posts. */
export function postParam(event: H3Event): string {
  const id = z.uuid().safeParse(getRouterParam(event, 'id'))
  if (!id.success) throw createError({ statusCode: 404, message: 'This post is no longer there. Please refresh the page.' })
  return id.data
}

/** For the routes that give or take back an OK. Writing a post and approving it are two powers. */
export async function requirePostApprover(event: H3Event): Promise<Workspace> {
  const ws = await requireMember(event, 'posts.approve')
  await requirePlan(event, ws)
  return ws
}

/** For every route that changes a campaign: the person may make posts, and the account has a plan. */
export async function requirePostEditor(event: H3Event): Promise<Workspace> {
  const ws = await requireMember(event, 'social.post')
  await requirePlan(event, ws)
  return ws
}
