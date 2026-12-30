import type { CookieRef } from '#app'

/** In the browser there is one copy for the whole visit, see `rememberedSite`. */
let browserCookie: CookieRef<string | null> | undefined

/**
 * The cookie that remembers which website is still being set up.
 *
 * Nuxt stops saving a cookie once the component that asked for it is removed. The form that adds the first website
 * is removed the moment the website exists, which is before it can call `start`, so in the browser the cookie is
 * created once, outside any component, and lives for the whole visit.
 */
function rememberedSite(): CookieRef<string | null> {
  const read = () => useCookie<string | null>('sx_setup', { maxAge: 60 * 60 * 24 * 30, sameSite: 'lax', path: '/' })
  if (import.meta.server) return read()
  return browserCookie ??= effectScope(true).run(read)!
}

/**
 * The first-time setup guide (SetupGuide.vue): add a website, connect Google, run the first scan.
 *
 * It opens whenever the account has no website: a new trial or subscription that did not start from a website,
 * or an account whose last website was removed. It then stays open for the website added there, until its first
 * scan starts or the customer skips the rest.
 *
 * That website is remembered in a cookie, so the guide is still open after the trip to Google's sign-in page and
 * back, and the server can render it straight away instead of showing the dashboard for a moment first.
 */
export const useSetupGuide = () => {
  const cookie = rememberedSite()
  const domain = useState<string>('setupGuideSite', () => cookie.value ?? '')
  /** The website whose guide was finished or skipped during this visit. */
  const closedFor = useState<string>('setupGuideClosedFor', () => '')

  const { sites } = useAuth()
  const { selected } = useCurrentSite()
  const active = computed(() => !sites.value.length || (!!domain.value && domain.value === selected.value))

  /** Called when the account's first website is added: the rest of the guide is for this website. */
  function start(site: string) {
    domain.value = site
    cookie.value = site
    closedFor.value = ''
  }

  /** The first scan has started, or the customer chose to skip the rest. */
  function finish() {
    rememberDone(domain.value)
    closedFor.value = domain.value
    domain.value = ''
    cookie.value = null
  }

  return { active, closedFor, start, finish, doneBefore }
}

// ---------- Finished before, on this browser ----------
// `closedFor` is forgotten when the visit ends, which is fine for an account that scans: its guide comes back until
// the website has its first scan. A trial of AI Content alone has no scan to tell by, so the websites whose guide
// was finished or skipped are also kept in this browser, and Home does not open the guide for them again.
const DONE_KEY = 'sx_setup_done'
function doneList(): string[] {
  try {
    const kept = JSON.parse(localStorage.getItem(DONE_KEY) ?? '[]')
    return Array.isArray(kept) ? kept.filter((d): d is string => typeof d === 'string') : []
  } catch {
    // A browser that keeps nothing, or the server: nothing is remembered.
    return []
  }
}
function rememberDone(site: string) {
  if (!site || !import.meta.client) return
  try {
    localStorage.setItem(DONE_KEY, JSON.stringify([...doneList().filter(d => d !== site), site].slice(-20)))
  } catch { /* A browser that keeps nothing: the guide may open once more on the next visit. */ }
}
/** The guide of this website was finished or skipped on this browser before. Only asked in the browser. */
const doneBefore = (site: string): boolean => import.meta.client && doneList().includes(site)
