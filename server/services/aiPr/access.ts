import type { H3Event } from 'h3'
import type { Workspace } from '../../utils/workspace'
import { AI_PR_LIVE } from '../../../shared/utils/aiPr'

/**
 * Whether this account may use the AI PR tab: everyone once it is open (AI_PR_LIVE). Before that, only the
 * testing account the owner tries new tabs on (server/utils/earlyTabs.ts).
 */
export const aiPrAllowed = async (event: H3Event, accountId: string): Promise<boolean> =>
  AI_PR_LIVE || await isEarlyTabsAccount(accountId, event)

/** Stops a request for the AI PR tab from an account that may not use it yet. */
export async function requireAiPr(event: H3Event, ws: Workspace): Promise<void> {
  if (!(await aiPrAllowed(event, ws.accountId))) {
    throw createError({ statusCode: 404, message: 'AI PR is not available yet.', data: { code: 'ai-pr-off' } })
  }
}
