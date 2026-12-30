import { listSites } from '../../services/sites.service'

export default defineEventHandler(async event => listSites(event, (await requireMember(event)).accountId))
