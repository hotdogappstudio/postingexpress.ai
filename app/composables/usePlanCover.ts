/**
 * Websites and people are counted per plan (the rules: shared/utils/planCover.ts). On an account sold in separate
 * plans, a plan the account holds can still be shut here: it does not work on the website being looked at
 * (`Site.cover`), or this person has no seat in it (`Me.member.seats`). The server refuses the same things with
 * the same words (see requirePlanUse in server/services/cover.service.ts).
 *
 * An account on one of the plans sold before them has every plan on every website and for every person, so
 * nothing here ever holds anything back for it.
 */
export const usePlanCover = () => {
  const { me, account, sites } = useAuth()
  const { selected } = useCurrentSite()
  /** The website the dashboard is showing. */
  const site = computed(() => sites.value.find(s => s.domain === selected.value) ?? null)
  const coverOf = (domain?: string) => (domain ? sites.value.find(s => s.domain === domain) : site.value)?.cover

  /**
   * Why `module` cannot be used by this person on a website, or null when it can: 'module' (the account does not
   * hold it), 'seat' or 'site'. `domain`: another website than the one being shown (a report knows its own).
   */
  const whyNot = (module: ModuleId, domain?: string) => moduleLockWhy(module, account.value?.modules, me.value?.member.seats, coverOf(domain))
  /** The same for a tab of the left menu, which one of several plans may open (see tabLockWhy). */
  const tabWhy = (opens: readonly ModuleId[] | null | undefined) => tabLockWhy(opens, account.value?.modules, me.value?.member.seats, site.value?.cover)
  /** A plan the account holds that is shut here: 'site' or 'seat'. Null when it can be used, and when it is not held. */
  const shut = (module: ModuleId, domain?: string): 'site' | 'seat' | null => {
    const why = whyNot(module, domain)
    return why === 'module' ? null : why
  }

  return { site, whyNot, tabWhy, shut }
}

/** Where on Plan & billing the websites of each plan are chosen: the lock card and the heads-up lead here. */
export const PLAN_WEBSITES_LINK = '/app/billing#plan-websites'

/**
 * A website was just added and a plan the account holds had no room for it: the website and the plans. The
 * dashboard says so at once, above the page, until the person closes it (see layouts/app.vue).
 */
export const useNotCoveredNotice = () => useState<{ domain: string; plans: CoverPlan[] } | null>('siteNotCoveredNotice', () => null)
