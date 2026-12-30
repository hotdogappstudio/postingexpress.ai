import type { FetchError } from 'ofetch'

export const useAuth = () => {
  const me = useState<Me | null>('me', () => null)

  const account = computed(() => me.value?.account ?? null)
  const sites = computed(() => me.value?.sites ?? [])
  const loggedIn = computed(() => !!me.value)

  async function refresh() {
    me.value = (await $fetch<Me | null>('/api/auth/me')) ?? null
  }

  async function login(input: LoginInput) {
    me.value = await $fetch<Me>('/api/auth/login', { method: 'POST', body: input })
  }

  /** Creates the account and emails a link to confirm the address. Nobody is logged in until that link is opened. */
  async function signup(input: SignupInput) {
    await $fetch('/api/auth/signup', { method: 'POST', body: input })
  }

  async function startTrial(input: StartTrialInput) {
    me.value = await $fetch<Me>('/api/billing/trial', { method: 'POST', body: input })
  }

  /**
   * Ends the free trial and charges the saved payment method. Only the confirmation box calls this (see
   * useSubscribeNow): `amountCents` is the amount it showed, and the server refuses any other.
   */
  async function subscribeNow(amountCents: number) {
    me.value = await $fetch<Me>('/api/billing/subscribe', { method: 'POST', body: { amountCents } })
    // One-click subscribe never visits /payment/success, so fire Meta's Subscribe event here.
    if (me.value.account) trackMetaSubscribeNow(me.value.account)
    return me.value
  }

  async function logout() {
    await $fetch('/api/auth/logout', { method: 'POST' }).catch(() => {})
    me.value = null
    await navigateTo('/login')
  }

  /** `place` is where the business is and where it serves customers, asked in the same form (see WebsiteForm.vue). */
  async function addSite(domain: string, place?: SitePlace) {
    // `notCovered`: the plans that had no room for this website (see AddedSite). The form says so at once.
    const site = await $fetch<AddedSite>('/api/sites', { method: 'POST', body: { domain, ...place } })
    if (me.value) me.value = { ...me.value, sites: [...me.value.sites, site] }
    if (site.notCovered.length) useNotCoveredNotice().value = { domain: site.domain, plans: site.notCovered }
    return site
  }

  /**
   * A tick box on Plan & billing: whether a plan works on one website (see shared/utils/planCover.ts). The server
   * answers the whole account, so every page shows the new choice at once.
   */
  async function setSiteCover(id: string, plan: CoverPlan, covered: boolean) {
    me.value = await $fetch<Me>(`/api/sites/${id}/cover`, { method: 'PUT', body: { plan, covered } })
  }

  /** A change to one website answers the website without the plans that work on it: those stay as they were. */
  const withCover = (site: Site, before: Site): Site => ({ ...site, cover: site.cover ?? before.cover })

  async function updateSite(id: string, patch: { autopilot?: boolean, autoPublish?: boolean }) {
    const site = await $fetch<Site>(`/api/sites/${id}`, { method: 'PATCH', body: patch })
    if (me.value) me.value = { ...me.value, sites: me.value.sites.map(s => (s.id === id ? withCover(site, s) : s)) }
    return site
  }

  /** Keeps the tool a website is built with, as the person chose it (see useGuidePlatform). `null` takes the choice away. */
  async function setSitePlatform(id: string, platform: GuidePlatform | null) {
    const site = await $fetch<Site>(`/api/sites/${id}/platform`, { method: 'PUT', body: { platform } })
    if (me.value) me.value = { ...me.value, sites: me.value.sites.map(s => (s.id === id ? withCover(site, s) : s)) }
    return site
  }

  /** Sets how often Autopilot starts a quick refresh for the website by itself (see shared/utils/scanRoutine.ts). */
  async function setSiteRoutine(id: string, routine: ScanRoutineId) {
    const site = await $fetch<Site>(`/api/sites/${id}/routine`, { method: 'PUT', body: { routine } })
    if (me.value) me.value = { ...me.value, sites: me.value.sites.map(s => (s.id === id ? withCover(site, s) : s)) }
    return site
  }

  return { me, account, sites, loggedIn, refresh, login, signup, startTrial, subscribeNow, logout, addSite, setSiteCover, updateSite, setSitePlatform, setSiteRoutine }
}

/** Human-readable message from an API error (our server always sends `{ message }`). */
export const apiErrorMessage = (err: unknown) =>
  (err as FetchError)?.data?.message || tx('Something went wrong. Please try again.')
