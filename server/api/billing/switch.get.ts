import { loadSwitchOffer } from '../../services/billing/switch'

// What the switch page shows to a customer on one of the plans sold before the modules: whether the offer is open,
// until when, and what the amounts of a switch are worked out from (shared/utils/planSwitch.ts).
export default defineEventHandler(async (event) => {
  const ws = await requireMember(event, 'billing.plan')
  setResponseHeader(event, 'Cache-Control', 'private, no-store')
  return loadSwitchOffer(ws)
})
