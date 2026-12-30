import { aiPrNotInDatabase } from '../../../shared/utils/aiPr'

export interface DbFault { message: string; code?: string | null }

/**
 * A question to one of AI PR's own tables or functions failed. When the database simply does not have them yet
 * (the code went live before `npm run db:migrate` was run), the page says exactly that: "something went wrong"
 * sends people looking for a fault in the code that is not there. Anything else is answered like every other
 * database fault.
 */
export function aiPrDbError(error: DbFault | null, context: string): never {
  if (aiPrNotInDatabase(error)) {
    console.error(`[db] ${context}: ${error?.message} (the AI PR migrations are not on this database: npm run db:migrate)`)
    throw sayError(503, 'AI PR is not ready yet: its database update has not been applied.')
  }
  dbError(error, context)
}
