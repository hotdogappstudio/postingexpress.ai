import { dataRemovalList } from '../../../services/dataRemoval.service'

/**
 * Subscriptions → Data removal: the accounts whose plan ended 90 days ago and whose data is due to be removed, those
 * that come due within 30 days, and those a person has to decide about. It only reads. There is no address that
 * removes anything: the removal is switched off (DATA_REMOVAL_ON in server/utils/standing.ts).
 */
export default defineEventHandler(async (event) => {
  await requireStaff(event, 'subscriptions.view')
  return { board: await dataRemovalList() }
})
