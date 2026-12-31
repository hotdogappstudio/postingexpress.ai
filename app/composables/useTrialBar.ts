/**
 * The "Start your 7-day free trial" bar fixed to the bottom of the screen (TrialBar.vue), for a visitor who checked
 * a website on the free check (/scan) and then went on to read other pages.
 *
 * It belongs to the SEO check, so it is not shown while that is switched off (shared/utils/seoFeatures.ts).
 * It is shown on every public page to someone who:
 *   - checked a website in the last 7 days (the free check remembers it in a cookie, see shared/utils/scanHost.ts), and
 *   - has no account yet, or has one that never started a trial.
 * Pressing it goes back to that check with the sign-up box open. Someone on a trial or a plan, or whose plan has
 * ended, never sees it.
 */

/** How long the website of a free check is remembered: each new check starts the 7 days again. */
const REMEMBER_SECONDS = 60 * 60 * 24 * 7

/** Pages where the visitor is already signing up, logging in or paying: nothing there should pull them away. */
const BUSY_PAGES = ['/scan', '/login', '/forgot-password', '/reset-password', '/verify-email', '/join', '/payment']
export function isSignupPath(path: string): boolean {
  const plain = pathWithoutLanguage(path).replace(/\/+$/, '')
  return BUSY_PAGES.some(page => plain === page || plain.startsWith(`${page}/`))
}

/** Added to the address of the free check by the bar: the sign-up box opens as the page does. */
export const START_TRIAL_PARAM = 'start'

export function useTrialBar() {
  const route = useRoute()
  const { account } = useAuth()
  const cookie = useCookie<string | null>(SCAN_HOST_COOKIE, { maxAge: REMEMBER_SECONDS, sameSite: 'lax', path: '/' })
  // One copy for the whole page, so the layout's bar knows at once about a website the free check just remembered.
  const site = useState('trial-bar-site', () => cleanDomain(cookie.value || ''))

  /** Called by the free check with the website being checked. */
  function remember(host: string) {
    const clean = cleanDomain(host)
    if (!clean) return
    cookie.value = clean
    site.value = clean
  }

  const noTrialYet = computed(() => !account.value || account.value.access === 'free')
  /**
   * True where the layout of the public pages shows the bar. The free check and /results show their own (see those
   * pages). The customer dashboard and the admin area have their own layouts, without it.
   */
  const show = computed(() => SEO_FEATURES_LIVE && !!site.value && noTrialYet.value && !isSignupPath(route.path) && !/^\/(app|admin|admin-login)(\/|$)/.test(route.path))
  /** Back to the visitor's own check, with the sign-up box open. */
  const link = computed(() => ({ path: '/scan', query: { site: site.value, [START_TRIAL_PARAM]: '1' } }))

  return { site, show, link, remember }
}
