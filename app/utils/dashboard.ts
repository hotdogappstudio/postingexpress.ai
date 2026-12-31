import type { CookieRef } from '#app'

export interface DashSection { id: string; label: string }

export interface DashHub {
  id: string
  label: string
  to: string
  icon: string
  tone: string
  blurb: string
  /**
   * Phase 2 tool: shown in menus but not clickable yet. An account the owner tries new tabs on can open it all the
   * same (see useEarlyTabs and `closed` in layouts/app.vue).
   */
  soon?: boolean
  /**
   * Just released: once the tab is open (not `soon`), it carries a "Beta" label in the left menu and beside its page
   * title. Taken off only when the owner says so (see .cursor/rules/beta-before-new.mdc).
   */
  beta?: boolean
  /**
   * A tab new customers tend to miss: it carries a blinking "Try me" bubble in the left menu until the person opens
   * it, or the website has what the tab makes (see layouts/app.vue).
   */
  tryMe?: boolean
  /** The step of the first-login tour that lights this tab up (see DASH_TOUR_STEPS). Two tabs can share a step. */
  tour?: DashTourStepId
  /**
   * The modules that open this tab: holding one of them is enough. An account that holds none of them sees the tab
   * with a lock, and its page shows what the tab does, the price and an "Add" button (see tabLock in
   * shared/utils/moduleTabs.ts). A tab that names none is open to everyone.
   */
  modules?: readonly ModuleId[]
  sections: DashSection[]
}

/**
 * The first-login tour (components/dash/Tour.vue): the flow of the dashboard in five steps, each lighting up one
 * part of the screen. Every part is on screen for every new person, whichever page they land on: the tabs of the
 * left menu marked with `tour` below, and the bell in the top bar.
 *
 * `menu`: the part is in the left menu, which a phone keeps closed until the tour opens it.
 */
export type DashTourStepId = 'home' | 'results' | 'content' | 'apps' | 'bell'
export const DASH_TOUR_STEPS: { id: DashTourStepId; menu: boolean; title: string; text: string }[] = [
  {
    id: 'home', menu: true, title: phrase('Start on Home'),
    text: phrase('Home is where you add your website, tell us where your business is, and run your full scan. The rest of your dashboard is filled from that scan.')
  },
  {
    id: 'results', menu: true, title: phrase('Then read your results'),
    text: phrase('After the scan, Google Search shows your rankings and your website\'s health, and AI Visibility shows how ChatGPT, Gemini and other AI assistants talk about you.')
  },
  {
    id: 'content', menu: true, title: phrase('Get articles written for you'),
    text: phrase('Content writes articles for your website, around the keywords your scan found. Read them, change what you like, then publish them.')
  },
  {
    id: 'apps', menu: true, title: phrase('Connect your website and Google'),
    text: phrase('In Integrations you connect Google Search Console, Google Analytics 4, and your blog or shop, so your articles can be published straight to your website.')
  },
  {
    id: 'bell', menu: false, title: phrase('Your checklist'),
    text: phrase('The bell keeps a short list of what is still left to do. A red dot means something is waiting for you.')
  }
]

/**
 * What a step says to an account that does not hold the module its usual words are about: no full scan on Home
 * without SEO & GEO Scan, no articles to publish without AI Content. (The step of a locked tab is not shown at all:
 * a locked tab carries no `data-tour` mark, see layouts/app.vue.)
 */
const TOUR_TEXT_WITHOUT: { id: DashTourStepId; module: 'scan' | 'content'; text: string }[] = [
  { id: 'home', module: 'scan', text: phrase('Home is where you add your website and tell us where your business is. It shows your articles of the month and your visitors from Google.') },
  { id: 'content', module: 'scan', text: phrase('Content writes articles for your website. Read them, change what you like, then publish them.') },
  { id: 'apps', module: 'content', text: phrase('In Integrations you connect Google Search Console and Google Analytics 4, so your dashboard shows your real visitor numbers.') }
]
/** The tour's steps in the words for this account. An account that holds both modules gets DASH_TOUR_STEPS as they are. */
export const dashTourSteps = (held: HeldModules | null | undefined): typeof DASH_TOUR_STEPS =>
  DASH_TOUR_STEPS.map((s) => {
    const other = TOUR_TEXT_WITHOUT.find(t => t.id === s.id && held?.[t.module] === null)
    return other ? { ...s, text: other.text } : s
  })

export const dashGroups: { label: string; hubs: DashHub[] }[] = [
  {
    label: phrase('Overview'),
    hubs: [
      { id: 'home', label: phrase('Home'), to: '/app', icon: 'home', tone: 'bg-violet-100 text-violet-700', blurb: SEO_FEATURES_LIVE ? phrase('Your website\'s scores and today\'s progress') : phrase('Your brands and what to do next'), tour: 'home', modules: SEO_FEATURES_LIVE ? ['scan', 'content'] : undefined, sections: [] },
      // Open to every account, whatever modules it holds, and without a website (see `opensWithoutSite` in layouts/app.vue).
      { id: 'brands', label: phrase('Brands'), to: '/app/brands', icon: 'tag', tone: 'bg-violet-100 text-violet-700', beta: true, blurb: phrase('The businesses and product lines you post for'), sections: [] }
    ]
  },
  {
    label: phrase('Get found'),
    hubs: [
      {
        id: 'seo', label: phrase('Google Search'), to: '/app/seo', icon: 'search', tone: 'bg-emerald-100 text-emerald-700',
        blurb: phrase('Rankings, website health and backlinks'),
        tour: 'results',
        modules: ['scan'],
        sections: [
          { id: 'health', label: phrase('Website health') },
          { id: 'rankings', label: phrase('Rankings') },
          { id: 'chances', label: phrase('Best chances') },
          { id: 'keywords', label: phrase('Keyword ideas') },
          { id: 'gap', label: phrase('Competitor gap') },
          { id: 'backlinks', label: phrase('Backlinks') }
        ]
      },
      {
        id: 'ai', label: phrase('AI Visibility'), to: '/app/ai-visibility', icon: 'sparkle', tone: 'bg-fuchsia-100 text-fuchsia-700',
        blurb: phrase('How ChatGPT, Gemini and others talk about you'),
        tour: 'results',
        modules: ['scan'],
        sections: [
          { id: 'overview', label: phrase('Visibility') },
          { id: 'competitors', label: phrase('Share of voice') },
          { id: 'prompts', label: phrase('Questions we asked') },
          { id: 'perception', label: phrase('Perception') },
          { id: 'drivers', label: phrase('What AI reads') }
        ]
      },
      {
        id: 'traffic', label: phrase('Traffic & Rivals'), to: '/app/traffic', icon: 'chart', tone: 'bg-sky-100 text-sky-700',
        // The rival comparison is not built yet (its card on the page says "Coming soon"), so the blurb does not promise it.
        blurb: phrase('Where visitors come from, and what they search for'),
        modules: ['scan', 'content'],
        sections: [
          { id: 'sources', label: phrase('Traffic sources') },
          { id: 'keywords', label: phrase('Top search keywords') },
          { id: 'pages', label: phrase('Top pages') },
          { id: 'rivals', label: phrase('Rival watch') },
          { id: 'audience', label: phrase('Audience') }
        ]
      },
      {
        id: 'local', label: phrase('Local'), to: '/app/local', icon: 'pin', tone: 'bg-amber-100 text-amber-800',
        blurb: phrase('Google Business Profile, Maps numbers and reviews'),
        // Not clickable, with a "Coming soon" bubble like Social, until the feature is switched on.
        soon: !BUSINESS_PROFILE_LIVE,
        // The page has these parts only once the feature is switched on; until then it is one "coming soon" card.
        sections: BUSINESS_PROFILE_LIVE
          ? [
              { id: 'profile', label: phrase('Business profile') },
              { id: 'numbers', label: phrase('Last 28 days') },
              { id: 'searches', label: phrase('Search words') },
              { id: 'reviews', label: phrase('Reviews') }
            ]
          : []
      }
    ]
  },
  {
    label: SEO_FEATURES_LIVE ? phrase('Create & promote') : phrase('Create & post'),
    hubs: [
      // Open to every account, like Brands.
      { id: 'campaigns', label: phrase('Campaigns'), to: '/app/campaigns', icon: 'pen', tone: 'bg-rose-100 text-rose-700', beta: true, blurb: phrase('Posts for every market and network, from one idea'), sections: [] },
      { id: 'approvals', label: phrase('Approvals'), to: '/app/approvals', icon: 'check', tone: 'bg-amber-100 text-amber-800', beta: true, blurb: phrase('Posts that wait for your OK'), sections: [] },
      { id: 'calendar', label: phrase('Calendar'), to: '/app/calendar', icon: 'calendar', tone: 'bg-sky-100 text-sky-700', beta: true, blurb: phrase('What goes out on which day'), sections: [] },
      {
        id: 'content', label: phrase('Content'), to: '/app/content', icon: 'pen', tone: 'bg-rose-100 text-rose-700',
        blurb: phrase('Articles written and optimised for you'),
        // Most new customers stop at the scan: the bubble shows them there is more (see `tryMe` above).
        tryMe: true,
        tour: 'content',
        modules: ['content'],
        sections: [
          { id: 'brief', label: phrase('Brand DNA') },
          { id: 'keywords', label: phrase('Keywords') },
          { id: 'write', label: phrase('Write an article') },
          { id: 'calendar', label: phrase('Article calendar') },
          { id: 'articles', label: phrase('All articles') },
          { id: 'embed', label: phrase('Embed publishing') }
        ]
      },
      {
        id: 'social', label: phrase('Social'), to: '/app/social', icon: 'users', tone: 'bg-indigo-100 text-indigo-700',
        // Not clickable, with a "Coming soon" bubble, until the tab is switched on (see SOCIAL_TAB_LIVE).
        // Also while its old page is closed with the SEO parts, on a developer's computer too.
        soon: !socialTabReady() || seoPageClosed('/app/social'),
        // "Beta" from the moment it is switched on, in place of "Coming soon".
        beta: true,
        modules: ['social'],
        blurb: phrase('Turn your articles into posts for every network'),
        sections: [
          { id: 'planner', label: phrase('Post planner') },
          { id: 'accounts', label: phrase('Accounts') }
        ]
      },
      {
        id: 'ads', label: phrase('Ads'), to: '/app/ads', icon: 'megaphone', tone: 'bg-orange-100 text-orange-700', soon: true,
        blurb: phrase('Launch Google & Meta ads, spy on rivals'),
        // Not built yet: the page is one "coming soon" card, so it has no parts to jump to.
        sections: []
      },
      {
        id: 'pr', label: phrase('AI PR'), to: '/app/pr', icon: 'news', tone: 'bg-teal-100 text-teal-700',
        // Not clickable for customers, with a "Coming soon" bubble, until the tab is switched on (see AI_PR_LIVE).
        // The testing account in server/utils/earlyTabs.ts can still open it.
        soon: !AI_PR_LIVE,
        // "Beta" only once customers can open it (see .cursor/rules/beta-before-new.mdc).
        beta: true,
        blurb: phrase('Get featured on the pages AI assistants already cite'),
        sections: [
          { id: 'overview', label: phrase('Overview') },
          { id: 'opportunities', label: phrase('Opportunities') }
        ]
      }
    ]
  },
  {
    label: phrase('Manage'),
    hubs: [
      // Not built yet (docs/ROADMAP.md, step 8 and stage 2): shown greyed out, so people see where posting will be.
      // Each has a page that only says so, for an account the owner tries new tabs on (see useEarlyTabs).
      { id: 'channels', label: phrase('Channels'), to: '/app/channels', icon: 'link', tone: 'bg-indigo-100 text-indigo-700', soon: true, beta: true, blurb: phrase('Your social media accounts, ready to post to'), sections: [] },
      { id: 'autopilot', label: phrase('Autopilot'), to: '/app/autopilot', icon: 'bolt', tone: 'bg-orange-100 text-orange-700', soon: true, beta: true, blurb: phrase('The tasks you let run by themselves'), sections: [] },
      {
        id: 'reports', label: phrase('Reports'), to: '/app/reports', icon: 'report', tone: 'bg-lime-100 text-lime-800',
        blurb: phrase('Share progress with your team or clients'),
        modules: ['scan', 'content'],
        sections: [
          { id: 'mine', label: phrase('My reports') }
        ]
      },
      {
        id: 'apps', label: phrase('Integrations'), to: '/app/apps', icon: 'grid', tone: 'bg-zinc-200 text-zinc-700',
        blurb: phrase('Connect your store and favourite tools'),
        tour: 'apps',
        sections: [
          { id: 'blog', label: phrase('Your blog') },
          { id: 'connected', label: phrase('Data connections') }
        ]
      },
      {
        id: 'settings', label: phrase('Settings'), to: '/app/settings', icon: 'settings', tone: 'bg-slate-200 text-slate-700',
        blurb: SEO_FEATURES_LIVE ? phrase('Profile, team, seats and websites') : phrase('Profile, team and seats'),
        sections: [
          { id: 'profile', label: phrase('Profile') },
          { id: 'team', label: phrase('Team & seats') },
          ...(SEO_FEATURES_LIVE ? [{ id: 'websites', label: phrase('Websites') }] : []),
          { id: 'preferences', label: phrase('Preferences') },
          { id: 'security', label: phrase('Security') },
          { id: 'activity', label: phrase('Activity') }
        ]
      }
    ]
  }
]

export const dashHubs = dashGroups.flatMap(g => g.hubs)
/**
 * What the left menu and "Jump to a tool" show: everything above without the switched-off SEO tabs (see
 * shared/utils/seoFeatures.ts). Ads is a much later step, so it is left out as well: Channels and Autopilot come first.
 */
export const shownGroups = dashGroups
  .map(g => ({ ...g, hubs: g.hubs.filter(h => !seoPageClosed(h.to) && (SEO_FEATURES_LIVE || h.id !== 'ads')) }))
  .filter(g => g.hubs.length)
export const shownHubs = shownGroups.flatMap(g => g.hubs)
export const findHub = (id: string) => dashHubs.find(h => h.id === id)!

/**
 * For the page of a tab: the module to offer when this account cannot open the tab, or null when it can (see
 * tabLock in shared/utils/moduleTabs.ts). A locked page shows the lock card (DashModuleLocked) in place of
 * everything else, and asks the server for nothing.
 *
 * A tab that is not open yet (`soon`) is never locked: its page says "Coming soon" by itself, to everyone.
 *
 * On an account sold in separate plans the tab is also locked when the plan it belongs to does not work on the
 * website being looked at, or when this person has no seat in it (see usePlanCover). The answer is then the plan
 * the account holds, and the lock card works out which of the three it is by itself.
 */
export const useTabLock = (hubId: string) => {
  const { tabWhy } = usePlanCover()
  const earlyTabs = useEarlyTabs()
  const hub = findHub(hubId)
  return computed(() => hub.soon && !earlyTabs.value ? null : tabWhy(hub.modules)?.module ?? null)
}

export const compact = (v: number) => v >= 1000 ? `${(v / 1000).toFixed(v >= 10000 ? 0 : 1)}K` : String(v)
export const signed = (v: number, suffix = '') => `${v > 0 ? '+' : ''}${v}${suffix}`

export const monthLabels = (count = 12) => {
  const now = new Date()
  return Array.from({ length: count }, (_, i) =>
    new Date(now.getFullYear(), now.getMonth() - (count - 1 - i), 1).toLocaleString(uiTag(), { month: 'short' }))
}

/** In the browser there is one copy for the whole visit, see `rememberedSite`. */
let browserSiteCookie: CookieRef<string | null> | undefined

/**
 * The cookie that remembers which website the dashboard is showing, so a reload, or the trip to Google's sign-in
 * page and back, opens the same website again and the server renders it straight away.
 *
 * Nuxt stops saving a cookie once the component that asked for it is removed, so in the browser it is created
 * once, outside any component (the same way as the setup guide's cookie in useSetupGuide.ts).
 */
function rememberedSite(): CookieRef<string | null> {
  const read = () => useCookie<string | null>('sx_site', { maxAge: 60 * 60 * 24 * 365, sameSite: 'lax', path: '/' })
  if (import.meta.server) return read()
  return browserSiteCookie ??= effectScope(true).run(read)!
}

/**
 * The one website the dashboard is showing. Every dashboard page is about this website only: two websites can
 * have different customers, so their numbers are never shown side by side or added up.
 *
 * `selected` can only be changed through `choose` (the person picked another website) or `follow` (they opened
 * a report or an article that belongs to another website).
 */
export const useCurrentSite = () => {
  const { sites } = useAuth()
  const cookie = rememberedSite()
  const chosen = useState<string>('dashSite', () => cookie.value ?? '')
  /** Goes up each time another website is chosen. The layout starts the open page again when it changes. */
  const view = useState('dashSiteView', () => 0)
  const selected = computed(() => sites.value.some(s => s.domain === chosen.value) ? chosen.value : sites.value[0]?.domain ?? '')
  const router = useRouter()
  const nuxtApp = useNuxtApp()

  function remember(domain: string) {
    chosen.value = domain
    cookie.value = domain
  }

  /**
   * Shows another website. The open page starts again, so nothing loaded or typed for the last website stays on
   * screen. A report or an article belongs to one website, so those pages are left first; if the person chooses
   * to stay (an article with changes that are not saved), the website does not change.
   */
  async function choose(domain: string) {
    if (domain === selected.value) return
    const detail = /^\/app\/(report|content)\/[^/]/.exec(router.currentRoute.value.path)
    if (detail && await navigateTo(detail[1] === 'report' ? '/app' : '/app/content')) return
    // The page is empty for a moment while it starts again, so the thin bar at the top shows that it is loading.
    // The page ends the bar itself once it is drawn.
    nuxtApp.callHook('page:loading:start')
    remember(domain)
    view.value++
  }

  /**
   * For a page that shows one report or one article: the dashboard moves to the website it belongs to, so the
   * menu and the rest of the dashboard are about the same website as the page. The page itself stays open.
   */
  function follow(domain: string) {
    if (domain !== selected.value && sites.value.some(s => s.domain === domain)) remember(domain)
  }

  return { selected, view, choose, follow }
}
