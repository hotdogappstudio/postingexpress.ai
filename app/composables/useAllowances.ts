/**
 * What the account has left of every button that spends AI money (see ACTION_LIMITS): "Suggest topics", "Plan my
 * month", "Add to calendar", "Read my website again", "Draft a reply with AI" and articles written.
 *
 * One shared request, so the same button shows the same number on every page and in every card, and a `refresh()`
 * after a press updates them all. The server holds the real count and refuses a press that is over it; this only
 * shows what is left and switches a used-up button off, so nobody presses into an error.
 */
export const useAllowances = () => {
  const request = useRequestFetch()
  const { account } = useAuth()
  // If the numbers cannot be loaded the buttons stay on: the server still decides.
  const { data, refresh } = useAsyncData<ActionUsage | null>(
    'action-usage',
    () => request<ActionUsage>('/api/usage').catch(() => null),
    { default: () => null }
  )

  /** How many uses are left. Null while it is not known, and on a testing account where nothing is counted. */
  const left = (action: ActionId): number | null => {
    const u = data.value
    return !u || u.unlimited ? null : u.actions[action].left
  }
  /** The button has nothing left, so it is switched off. */
  const usedUp = (action: ActionId) => left(action) === 0
  /** "3 left this month", or "2 left in your trial". Empty while it is not known. */
  const leftText = (action: ActionId): string => {
    const n = left(action)
    if (n === null || !data.value?.allowed) return ''
    return data.value.trial ? tx('{n} left in your trial', { n }) : tx('{n} left this month', { n })
  }
  /** Why a used-up button is off, in the words the server would refuse with and in the reader's language. Empty while there is something left. */
  const usedUpText = (action: ActionId): string => {
    const u = data.value
    if (!u || !usedUp(action)) return ''
    // A button of a module the account does not hold has nothing to give: it says which module, like its lock card.
    const module = ACTION_MODULE[action]
    if (u.allowed && module !== 'account' && account.value?.modules[module] === null) return moduleNotHeldMessage(module, tx)
    return u.allowed ? actionUsedUpMessage(action, u.actions[action].limit, u.period, u.plan, tx, uiTag('en-GB')) : actionNoPlanMessage(action, tx)
  }

  return { usage: data, left, usedUp, leftText, usedUpText, refresh: () => refresh() }
}
