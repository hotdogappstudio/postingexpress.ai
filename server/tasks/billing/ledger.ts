import { syncLedger } from '../../services/billing/ledger'

export default defineTask({
  meta: { name: 'billing:ledger', description: 'Copies new payouts, Stripe fees, refunds and disputes from Stripe for the admin Accounting page' },
  async run() {
    const result = await syncLedger()
    if (result.ran && (result.payouts || result.transactions || result.disputes || result.linked || result.more)) console.info('[ledger]', JSON.stringify(result))
    return { result }
  }
})
