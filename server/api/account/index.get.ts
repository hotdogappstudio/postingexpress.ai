import { getAccount } from '../../services/account.service'

export default defineEventHandler(async event => getAccount(event, await requireMember(event)))
