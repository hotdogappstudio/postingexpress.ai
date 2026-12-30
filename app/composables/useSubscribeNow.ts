/**
 * "Subscribe" for a trial account: ends the free trial today and charges the payment method saved at sign-up.
 *
 * No button does that by itself. Every Subscribe button (the scan buttons, the article writer, the report, Plan &
 * billing) calls `subscribe`, which only opens the confirmation box (DashSubscribeDialog, drawn once by the
 * dashboard layout). The box says what is charged today, and the payment is taken when the customer presses its
 * "Pay … now" button (`pay`). `after` runs once the server has confirmed the payment, to reload whatever the page
 * shows.
 */

// What to do after the payment of the box that is open now. Only ever set by a click, so in the browser.
let afterPaid: (() => unknown) | undefined

export const useSubscribeNow = () => {
  const auth = useAuth()
  const { can } = useCan()
  // One box for the whole dashboard, so these are shared by every button.
  const open = useState('subscribe-now-open', () => false)
  const busy = useState('subscribe-now-busy', () => false)
  const error = useState('subscribe-now-error', () => '')
  /** Only people who may change the plan can pay. Others are told to ask the account owner. */
  const allowed = computed(() => can('billing.plan'))
  /** What paying now comes to, in cents: the box shows it and the server checks it (see payNowCents). */
  const amountCents = computed(() => auth.account.value ? payNowCents(auth.account.value) : 0)

  /** Opens the confirmation box. Nothing is charged here. */
  function subscribe(after?: () => unknown) {
    if (busy.value) return
    // Only a free trial can be ended early. Any other account picks its plan on Plan & billing.
    if (auth.account.value?.status !== 'trialing') return navigateTo('/app/billing')
    afterPaid = after
    error.value = ''
    open.value = true
  }

  function close() {
    if (busy.value) return
    open.value = false
    error.value = ''
    afterPaid = undefined
  }

  /** The box's own button: takes the payment for the amount the box is showing. */
  async function pay() {
    if (busy.value || !open.value || !allowed.value) return
    busy.value = true
    error.value = ''
    try {
      await auth.subscribeNow(amountCents.value)
    } catch (err) {
      error.value = apiErrorMessage(err)
      // The plan or its price may have changed since the box was opened: show what the account is on now.
      await auth.refresh().catch(() => {})
      busy.value = false
      return
    }
    // Paid. Reloading the page's own numbers must not look like a failed payment if it goes wrong.
    open.value = false
    const after = afterPaid
    afterPaid = undefined
    try {
      await after?.()
    } catch (err) {
      console.warn('[subscribe] could not reload the page after the payment', err)
    } finally {
      busy.value = false
    }
  }

  return { open, busy, error, allowed, amountCents, subscribe, close, pay }
}
