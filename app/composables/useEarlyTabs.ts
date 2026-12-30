/**
 * Whether this account opens the dashboard tabs customers still see as "Coming soon" (Local, Social, Ads and AI PR):
 * an account the owner tries them on before they are released. The server decides which accounts those are
 * (server/utils/earlyTabs.ts) and checks every request itself; this only tells the pages what to draw.
 * False for every customer.
 */
export const useEarlyTabs = () => {
  const { account } = useAuth()
  return computed(() => !!account.value?.earlyTabs)
}
