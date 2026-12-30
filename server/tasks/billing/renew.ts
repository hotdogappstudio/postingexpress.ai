import { useBilling } from '../../services/billing'

export default defineTask({
  meta: { name: 'billing:renew', description: 'Charge plans that are due today and expire lapsed ones' },
  async run() {
    const changed = await useBilling().processRenewals()
    if (changed) console.info(`[billing] ${changed} subscription(s) renewed, failed or expired`)
    return { result: changed }
  }
})
