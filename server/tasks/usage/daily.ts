import { runUsageDaily } from '../../services/admin/costs'

export default defineTask({
  meta: { name: 'usage:daily', description: 'Adds up yesterday\'s AI costs, checks the providers\' bills and every customer\'s 25% budget, and emails the super admins about anything new' },
  async run() {
    const result = await runUsageDaily()
    console.info('[usage]', JSON.stringify(result))
    return { result }
  }
})
