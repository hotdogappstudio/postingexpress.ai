<script setup lang="ts">
useSeoMeta({
  title: tx('Your website analysis — PostingExpress.ai'),
  description: tx('Start your free trial to run your SEO and GEO analysis on the same 8 Google (SEO) and 8 AI (GEO) checks as every website.'),
  robots: 'noindex'
})

// The link in the reminder email, and the "Log in" link in the sign-up box, end in &member=1: their reader already has
// an account. Someone who is not logged in is sent to log in first and comes back here, not asked to sign up again.
definePageMeta({
  middleware: (to) => {
    const site = cleanDomain(typeof to.query.site === 'string' ? to.query.site : '')
    if (to.query.member && site && !useAuth().loggedIn.value) {
      return navigateTo({ path: '/login', query: { redirect: `/scan?site=${encodeURIComponent(site)}&member=1` } })
    }
  }
})

const route = useRoute()
const host = cleanDomain(typeof route.query.site === 'string' ? route.query.site : '')
const auth = useAuth()
// Each step a visitor reaches is counted (a count only), so the admin's Marketing page shows where people stop.
const steps = useSignupSteps(host)

const directSubscribe = ref(false)

type Step = 'account' | 'verify' | 'plan' | 'payment' | 'welcome'

/** The sign-up box. It opens when the visitor asks for it, on top of the result. */
const boxOpen = ref(false)
const step = ref<Step>('account')
let promoTimer: ReturnType<typeof setInterval> | undefined

// ---------- The free homepage check ----------
// The visitor's homepage is really read here, before any sign-up: its title, headings, photos, robots.txt and
// sitemap. Plain downloads on our server (see server/services/scan/quick.ts), and shared/utils/quickCheck.ts says
// what they mean for 10 of the 16 checks. Page speed is Google's free test; Google position is a separate paid
// DataForSEO lookup — both load after the rest is on screen. The other five need a scan of the whole website.
// When the website does not answer, `facts` stays empty and the page shows the check list without results.
//
// Each result is kept in the visitor's browser for 7 days (app/utils/scanKeep.ts). Coming back to this page, from
// another page of the website, a Google login, a reload or another day, shows what was found and asks for nothing
// again: the Google position is a paid lookup.
const checking = ref(true)
const facts = ref<QuickFacts | null>(null)
const speed = ref<QuickSpeed | null>(null)
const speedState = ref<'testing' | 'done' | 'failed'>('testing')
const ranks = ref<QuickRank[]>([])
const rankState = ref<'testing' | 'done' | 'failed'>('testing')
/** When the homepage was read, for a result that was kept. Null for one read on this visit. */
const readAt = ref<number | null>(null)
/** The day the homepage was read, when that was not today: the page then says the date instead of "just now". */
const readDate = computed(() => {
  if (!readAt.value) return ''
  const read = new Date(readAt.value)
  return read.toDateString() === new Date().toDateString() ? '' : read.toLocaleDateString(uiTag(), { month: 'short', day: 'numeric' })
})
/** Under the picture of the homepage: what has been read, and when. */
const shotNote = computed(() => {
  if (checking.value) return tx('Reading your homepage…')
  if (!facts.value) return tx('Your website did not answer, so nothing has been measured yet.')
  return readDate.value
    ? tx('Read from your homepage on {date}. Nothing else on your website has been scanned yet.', { date: readDate.value })
    : tx('Read from your homepage just now. Nothing else on your website has been scanned yet.')
})

async function runSpeed(home: string) {
  const kept = `sx_speed:${host}`
  const saved = keptScan<QuickSpeed>(kept)
  if (saved) {
    speed.value = saved.value
    speedState.value = 'done'
    return
  }
  try {
    const res = await $fetch<{ speed: QuickSpeed | null }>('/api/site/quick-speed', { query: { home }, timeout: 100_000 })
    speed.value = res.speed
    if (res.speed) keepScan(kept, res.speed)
  } catch {
    speed.value = null
  }
  speedState.value = speed.value ? 'done' : 'failed'
}

async function runRank(lang?: string | null) {
  // The 2 is the shape of what is kept: a list of up to three positions. The one keyword kept before is asked for again.
  const kept = `sx_rank2:${host}`
  const saved = keptScan<QuickRank[]>(kept)
  if (saved && Array.isArray(saved.value)) {
    ranks.value = saved.value
    rankState.value = 'done'
    return
  }
  try {
    const res = await $fetch<{ ranks: QuickRank[] }>('/api/site/quick-rank', {
      query: { domain: host, ...(lang ? { lang } : {}) },
      timeout: 60_000
    })
    ranks.value = res.ranks ?? []
    keepScan(kept, ranks.value)
    rankState.value = 'done'
  } catch {
    ranks.value = []
    rankState.value = 'failed'
  }
}

function afterFacts(f: QuickFacts) {
  runSpeed(f.home)
  runRank(f.langCode)
}

async function runCheck() {
  // The 2 is the shape of what is kept: a result kept by an older version of this page is read again.
  const kept = `sx_quick2:${host}`
  // Coming back within 7 days: the result found then is shown, not fetched again. A browser that keeps nothing
  // (private mode) reads the website again.
  const saved = keptScan<QuickFacts>(kept)
  if (saved?.value) {
    facts.value = saved.value
    readAt.value = saved.at
    checking.value = false
    afterFacts(facts.value)
    return
  }
  try {
    const res = await $fetch<{ facts: QuickFacts | null }>('/api/site/quick-check', { query: { domain: host } })
    facts.value = res.facts
    if (res.facts) keepScan(kept, res.facts)
  } catch {
    facts.value = null
  }
  checking.value = false
  // Not waited for: the results are on screen while speed and rank load.
  if (facts.value) afterFacts(facts.value)
}

// What the homepage showed, without page speed: the first things to fix are picked from these, so that list does
// not change under a reader when the speed score arrives.
const homeFindings = computed(() => (facts.value ? quickFindings(facts.value) : []))
const findings = computed(() => (speed.value ? [...homeFindings.value, speedFinding(speed.value)] : homeFindings.value))
const passed = computed(() => findings.value.filter(f => f.good).length)
const toFix = computed(() => findings.value.length - passed.value)
// The check list shown while the homepage is still being read.
const groups = computed(() => [{ title: tx('Google (SEO)'), items: seoCriteria }, { title: tx('AI (GEO)'), items: geoCriteria }]
  .map(g => ({ title: g.title, items: g.items.map(c => ({ id: c.id, name: tx(c.name) })) })))

/** True after they close the plan step without paying — the lead offer uses this. */
const deferredTrial = ref(false)
/** Came back from Google / Naver / … with ?social=1 — skip the email lead popup and keep Starter ready. */
const fromSocialReturn = ref(false)
const leadOpen = ref(false)
const inAppBrowser = ref(false)
const copiedLink = ref(false)
let leadIdleTimer: ReturnType<typeof setTimeout> | undefined
let leadAfterCloseTimer: ReturnType<typeof setTimeout> | undefined

// The website being checked is remembered for 7 days (a cookie): the trial bar on the other pages leads back to
// this check (see useTrialBar), and /app sends an account without a plan back here (app/middleware/auth.ts).
const trialBar = useTrialBar()
if (host) {
  trialBar.remember(host)
  if (import.meta.client) rememberScanHost(host)
}

const planTrialLabel = computed(() => fromSocialReturn.value
  ? tx('Continue — $0 today')
  : tx('Get free trial'))
// One free trial per account. A first-time account (still `free`) only sees the 7-day trial button.
// An account whose trial or plan has ended is charged today, so that step must not say $0.
const trialOnSignup = computed(() => auth.account.value?.access !== 'expired')

const topFixes = computed(() => (facts.value ? quickFixes(homeFindings.value) : []))

/** Opens the sign-up box where this person is: creating an account, or picking a plan when they are logged in. */
function openBox() {
  leadOpen.value = false
  directSubscribe.value = false
  step.value = auth.loggedIn.value ? 'plan' : 'account'
  boxOpen.value = true
}
function closeBox() {
  const fromPlan = step.value === 'plan'
  boxOpen.value = false
  if (fromPlan) {
    deferredTrial.value = true
    // People who just finished social login already have an account — do not ask for email again.
    if (!fromSocialReturn.value) queueLeadOffer(400)
  }
}

function queueLeadOffer(delayMs: number) {
  if (!import.meta.client || checking.value || boxOpen.value || fromSocialReturn.value) return
  if (auth.account.value && hasFullAccess(auth.account.value.access)) return
  try {
    if (sessionStorage.getItem(SCAN_LEAD_DISMISS_KEY)) return
    const saved = localStorage.getItem(SCAN_LEAD_STORAGE_KEY)
    if (saved) {
      const parsed = JSON.parse(saved) as { expiresAt?: string }
      if (parsed.expiresAt && new Date(parsed.expiresAt).getTime() > Date.now()) return
    }
  } catch { /* private mode */ }
  clearTimeout(leadAfterCloseTimer)
  leadAfterCloseTimer = setTimeout(() => {
    if (!boxOpen.value && !checking.value && !fromSocialReturn.value) leadOpen.value = true
  }, delayMs)
}

function onLeadContinue() {
  openBox()
}

async function onLeadClaimed(payload: { code: string; expiresAt: string }) {
  if (!promoCode.value) {
    try {
      promoCode.value = await $fetch<AppliedDiscount>('/api/billing/promo', { method: 'POST', body: { code: payload.code } })
    } catch { /* they can type it later */ }
  }
}

async function copyOpenInBrowser() {
  try {
    await navigator.clipboard.writeText(window.location.href)
    copiedLink.value = true
    setTimeout(() => { copiedLink.value = false }, 2500)
  } catch { /* ignore */ }
}

function onExitIntent(e: MouseEvent) {
  if (e.clientY > 8) return
  if (boxOpen.value || leadOpen.value || checking.value || deferredTrial.value) return
  queueLeadOffer(0)
}

function resetLeadIdle() {
  clearTimeout(leadIdleTimer)
  if (boxOpen.value || leadOpen.value || checking.value) return
  leadIdleTimer = setTimeout(() => queueLeadOffer(0), 45_000)
}

const shotSrc = ref('')
let shotTimer: ReturnType<typeof setTimeout> | undefined

function loadShot() {
  const img = new Image()
  img.onload = () => { shotSrc.value = img.src }
  img.onerror = () => loadFallbackShot()
  img.src = screenshotUrl(host)
}

function loadFallbackShot(attempt = 0) {
  const retry = () => { if (attempt < 8) shotTimer = setTimeout(() => loadFallbackShot(attempt + 1), 2000) }
  const img = new Image()
  img.onload = () => { if (img.naturalWidth >= 1000) shotSrc.value = img.src; else retry() }
  img.onerror = retry
  img.src = fallbackScreenshotUrl(host, attempt)
}

// ---------- Sign-up ----------
// Three steps: an account, a plan, the card. Nothing else is asked.
const signupSteps: Step[] = ['account', 'plan', 'payment']
// Waiting for the email to be confirmed is still part of step 1.
const stepNumber = computed(() => signupSteps.indexOf(step.value === 'verify' ? 'account' : step.value) + 1)
// Coming back here after logging in: straight to the plan step (see the note on `member` at the top).
const loginLink = { path: '/login', query: { redirect: `/scan?site=${encodeURIComponent(host)}&member=1` } }

const account = reactive({ email: '', password: '' })
const confirmPassword = ref('')
const showPassword = ref(false)
const accountError = ref('')
const busy = ref(false)

// Google refuses to log people in inside another app's browser (Instagram, Facebook, KakaoTalk…): the visitor taps
// Google, gets Google's error page, and leaves. So a Google login tapped there moves to the phone's own browser:
// this page opens again there with ?continue=google and goes straight on to Google (see onMounted).
// `googleNoteUrl` is that address; while it is set, the sign-up box explains what is happening.
const googleNoteUrl = ref('')
function continueInBrowserUrl() {
  const url = new URL(window.location.href)
  for (const key of ['social', 'verified', 'member']) url.searchParams.delete(key)
  url.searchParams.set(CONTINUE_LOGIN_PARAM, 'google')
  return url.href
}

async function createAccount(provider?: AuthProvider) {
  accountError.value = ''
  if (provider?.id === 'google' && isInAppBrowser()) {
    steps.reached('social')
    googleNoteUrl.value = continueInBrowserUrl()
    const link = externalBrowserLink(googleNoteUrl.value)
    if (link) window.location.href = link
    return
  }
  if (provider) {
    // Leaves for the provider and comes back to this page already logged in (?social=1 opens the plan step).
    rememberScanHost(host)
    trialBar.remember(host)
    const back = `/scan?site=${encodeURIComponent(host)}&social=1`
    steps.reached('social')
    busy.value = true
    const fail = startSocialLogin(provider, back)
    accountError.value = tx(fail ?? '')
    // Navigation away on success; only clear the spinner when the provider could not start.
    if (fail) busy.value = false
    return
  }
  const parsed = signupSchema.safeParse(account)
  if (!parsed.success) {
    accountError.value = tx(parsed.error.issues[0]!.message)
    return
  }
  if (account.password !== confirmPassword.value) {
    accountError.value = tx("The two passwords don't match. Please type the same password twice.")
    return
  }
  busy.value = true
  try {
    // Emails a link to confirm the address. It brings them back to this page, logged in, at the plan step.
    // "Resend email" calls this again: the same email and password send a fresh link.
    await auth.signup({ ...parsed.data, next: `/scan?site=${encodeURIComponent(host)}&verified=1` })
    steps.reached('email')
    step.value = 'verify'
    startResendCooldown()
  } catch (err) {
    accountError.value = apiErrorMessage(err)
  } finally {
    busy.value = false
  }
}

const resendCooldown = ref(0)
let resendTimer: ReturnType<typeof setInterval> | undefined

function startResendCooldown() {
  resendCooldown.value = 60
  clearInterval(resendTimer)
  resendTimer = setInterval(() => {
    resendCooldown.value--
    if (resendCooldown.value <= 0) clearInterval(resendTimer)
  }, 1000)
}

// The link in the email opens in a new tab and logs the person in there. When they come back to this tab, it carries on too.
async function checkConfirmed() {
  if (step.value !== 'verify') return
  await auth.refresh().catch(() => {})
  if (auth.loggedIn.value && step.value === 'verify') step.value = 'plan'
}

// Monthly or yearly. It opens on yearly, like the plan cards on the home page and /pricing, so the price a visitor
// read there is the price they find here. `price` is per month on either cycle; a yearly plan is charged 12 at once.
const cycle = ref<BillingCycle>(DEFAULT_BILLING_CYCLE)
const yearly = computed(() => cycle.value === 'yearly')
// Where the modules are sold (see useModuleSales), the plan step shows the module picker instead of the three plans,
// and what is started is a pick of modules, each with its own size. Everywhere else the box is as it was.
const moduleSales = useModuleSales()
const pick = ref<ModulePick>({ scan: POPULAR_SIZE, content: POPULAR_SIZE, social: false })
/** Something that can be bought is picked: SEO & GEO Scan, AI Content, or both. Always true for the three plans. */
const pickReady = computed(() => !moduleSales.value || pickProblem(pick.value) === null)
/** A scan is only promised to someone who picked SEO & GEO Scan. The three plans all have it. */
const scanPicked = computed(() => !moduleSales.value || !!pick.value.scan)
/** What is sent when the plan is started: the pick of modules, or one of the three plans. */
const planBody = computed(() => (moduleSales.value ? { modules: pick.value } : { plan: planId.value }))
// "Help me choose my plan" (PlanSurvey.vue): the plans the visitor's answers lead to are put in the picker. The survey this
// browser finished last, here or on the price cards, goes along when the plan is started, so the admin area can
// compare what was suggested with what was taken.
const surveyOpen = ref(false)
function useSuggestion(wanted: ModulePick) {
  pick.value = wanted
  surveyOpen.value = false
}
const surveyBody = () => (moduleSales.value ? { surveyId: planSurveyId() } : {})
// Shown left to right, smallest first. Growth is the one picked when the step opens.
const planCards: { id: PlanId, badge: string }[] = [
  { id: 'starter', badge: '' },
  { id: 'growth', badge: phrase('Most popular') },
  { id: 'agency', badge: '' }
]
const { localPrice, localPrices } = useUiLanguage()
const plans = computed(() => planCards.map(p => {
  const price = planMonthlyPrice(p.id, cycle.value)
  const local = localPrices(price)
  // The price that is charged, per month: "US$39". Never a bare $, which a reader takes for their own dollar.
  const usdText = formatUsd(price, uiTag())
  return {
    ...p, name: PLANS[p.id].name, usdText,
    // Local currency first on the card, one line for each (HK$ then NT$ in Traditional Chinese); USD stays under it
    // (and in the charge lines, which are still billed in USD). English has the US$ price alone.
    prices: local.length ? local : [usdText],
    usdUnder: local.length ? usdText : null,
    // The same estimate as one piece of text: for the card's spoken label, and again on the payment step, so the
    // price on the card is still there next to the dollar price. Null in English.
    local: localPrice(price)
  }
}))
/**
 * A plan price stays on one line of its card, as large as fits. Side by side on a PC a card is about 116px wide
 * inside: "₩131,000/mo" broke after its last 0, and "Rp 4.482.000" is longer still. How wide a price is depends on
 * the currency, the language's "/mo" and the font, so each price is measured on the page and made smaller until it
 * fits. A guess from its length was wrong for "￥7,900" and "₱5,056".
 */
const planPriceEls = new Set<HTMLElement>()
/** The size at which a card's prices fit it, or null when they fit at the size the page gives them. */
function fitPlanCard(card: HTMLElement, prices: HTMLElement[]): number | null {
  // Back to the size the page gives them, then down in half pixels while a price sticks out of the card. The prices
  // of one card go down together (Traditional Chinese has two, HK$ and NT$): measured one at a time, the one still
  // at its full size kept the card too wide, and the other was made as small as it goes for nothing.
  for (const el of prices) el.style.fontSize = ''
  const usual = parseFloat(getComputedStyle(prices[0]!).fontSize)
  let size = usual
  while (size > 11 && (prices.some(el => el.scrollWidth > el.clientWidth) || card.scrollWidth > card.clientWidth)) {
    size -= 0.5
    for (const el of prices) el.style.fontSize = `${size}px`
  }
  return size < usual ? size : null
}
let planPriceFitQueued = false
/** Measured once the box has been drawn: while a step is being put on the page its prices have no width yet. */
function fitPlanPrices() {
  if (planPriceFitQueued) return
  planPriceFitQueued = true
  nextTick(() => {
    planPriceFitQueued = false
    for (const el of planPriceEls) if (!el.isConnected) planPriceEls.delete(el)
    const cards = new Map<HTMLElement, HTMLElement[]>()
    for (const el of planPriceEls) {
      const card = el.closest('button')
      if (card) cards.set(card, [...(cards.get(card) ?? []), el])
    }
    const sizes = [...cards].map(([card, prices]) => fitPlanCard(card, prices)).filter((size): size is number => size !== null)
    // Every price is written at one size, the one the longest of them needs (a card may show two: HK$ and NT$).
    if (sizes.length) for (const el of planPriceEls) el.style.fontSize = `${Math.min(...sizes)}px`
  })
}
/** Each price as it is put on the page, and again when the box is drawn again (another language, monthly or yearly). */
function planPriceRef(el: unknown) {
  if (!(el instanceof HTMLElement)) return
  planPriceEls.add(el)
  fitPlanPrices()
}
const planId = ref<PlanId>('growth')
/** Plan-step primary after a social return: Starter first so the next click is payment, not plan shopping. */
function preferStarterForSocial () {
  planId.value = 'starter'
}
const plan = computed(() => {
  if (!moduleSales.value) return plans.value.find(p => p.id === planId.value)!
  // With modules there is one price to say: the total of what was picked, per month.
  const price = pickMonthlyPrice(pick.value, cycle.value)
  return { name: pickName(pick.value), usdText: formatUsd(price, uiTag()), local: localPrice(price) }
})
/** What one payment for what was picked is, in dollars: a month's price, or 12 of them when the year is paid at once. */
const chargePrice = computed(() => (moduleSales.value ? pickChargeAmount(pick.value, cycle.value) : chargeAmount(planId.value, cycle.value)))
// What the free trial gives depends on what was picked: scans come with SEO & GEO Scan, articles with AI Content.
const trialIncludes = computed(() => (scanPicked.value && (!moduleSales.value || pick.value.content)
  ? tx('The free trial includes 1 full scan, 1 quick refresh, and 3 AI articles. About 50% of each report section is readable. The full report opens with your first payment.')
  : scanPicked.value
    ? tx('The free trial includes 1 full scan and 1 quick refresh. About 50% of each report section is readable. The full report opens with your first payment.')
    : tx('The free trial includes 3 AI articles.')))
/** The same, beside the findings of the free check. */
const trialIncludesShort = computed(() => (scanPicked.value && (!moduleSales.value || pick.value.content)
  ? tx('Your trial includes 1 full scan, 1 quick refresh, and 3 AI articles. About 50% of the report is readable.')
  : scanPicked.value
    ? tx('Your trial includes 1 full scan and 1 quick refresh. About 50% of the report is readable.')
    : tx('Your trial includes 3 AI articles.')))
/** The welcome of someone who did not pick SEO & GEO Scan: it promises no scan. */
const welcomeWithoutScan = computed(() => (trialActive.value
  ? tx("PostingExpress {plan} is active. You won't be charged until {date}, and you can cancel anytime before then. Your dashboard walks you through setup.", { plan: plan.value.name, date: nextChargeDate.value })
  : tx('PostingExpress {plan} is active. Your dashboard walks you through setup.', { plan: plan.value.name })))
/** The same as it is shown: "US$468". */
const chargeText = computed(() => formatUsd(chargePrice.value, uiTag()))

// The comparison opens on the prices picked here: yearly is what /pricing shows by itself.
const planDetailsUrl = computed(() => (yearly.value ? '/pricing' : '/pricing?billing=monthly'))
/**
 * Opens the plan comparison in its own window, so the sign-up box stays as it is behind it.
 * When the browser refuses the window, the link opens a new tab by itself.
 */
const openPlanDetails = (e: MouseEvent) => {
  if (e.ctrlKey || e.metaKey || e.shiftKey) return
  // The three plans sit side by side from 1024px wide.
  const width = Math.min(1200, window.screen.availWidth)
  const height = Math.min(900, window.screen.availHeight)
  const left = Math.max(0, Math.round((window.screen.availWidth - width) / 2))
  const top = Math.max(0, Math.round((window.screen.availHeight - height) / 2))
  const opened = window.open(planDetailsUrl.value, 'postingexpress-plan-details', `popup=yes,width=${width},height=${height},left=${left},top=${top}`)
  if (!opened) return
  e.preventDefault()
  opened.focus()
}

// What the plans do, in words only. Only the homepage has been read before sign-up, so these lines never name a
// business or show a figure about the visitor's website, and every line says only what the product really does.
const planPoints = computed(() => [
  { title: tx('See where competitors beat you and close the gap'), sub: tx('The competitors you name, and who AI recommends instead') },
  { title: tx('Fix website issues that block customers from finding you'), sub: tx('Missing pages, broken links, and more') },
  { title: tx('Capture quick wins with keyword opportunities tailored to your domain'), sub: tx('Chosen from real Google search data') },
  { title: tx('Track your Google rankings to stay ahead of changes'), sub: tx('Measured again in every full scan') }
])

// Back from the card to the plans. Someone who is logged in has no account step to go back to.
const canGoBack = computed(() => step.value === 'payment' || (step.value === 'plan' && !auth.loggedIn.value))
const back = () => {
  if (!canGoBack.value) return
  step.value = step.value === 'payment' ? 'plan' : 'account'
}

// ---------- Payment ----------
const nextChargeDate = ref('')
const card = reactive({ number: '', expiry: '', cvc: '', zip: '' })
const cardError = ref('')

const cardBrands = [
  { id: 'visa', name: 'Visa', svg: '<rect width="38" height="24" rx="3" fill="#fff"/><text x="19" y="16.5" text-anchor="middle" font-family="Arial,sans-serif" font-size="11" font-style="italic" font-weight="900" fill="#1A1F71">VISA</text>' },
  { id: 'mastercard', name: 'Mastercard', svg: '<rect width="38" height="24" rx="3" fill="#fff"/><circle cx="15" cy="12" r="7" fill="#EB001B"/><circle cx="23" cy="12" r="7" fill="#F79E1B"/><path d="M19 6.3a7 7 0 0 1 0 11.4 7 7 0 0 1 0-11.4Z" fill="#FF5F00"/>' },
  { id: 'amex', name: 'American Express', svg: '<rect width="38" height="24" rx="3" fill="#1F72CD"/><text x="19" y="15.5" text-anchor="middle" font-family="Arial,sans-serif" font-size="8.5" font-weight="900" fill="#fff">AMEX</text>' },
  { id: 'unionpay', name: 'UnionPay', svg: '<rect width="38" height="24" rx="3" fill="#fff"/><path d="M8 4h8l-3 16H5Z" fill="#E21836"/><path d="M15 4h8l-3 16h-8Z" fill="#00447C"/><path d="M22 4h9l-3 16h-9Z" fill="#007B84"/><text x="19" y="14.5" text-anchor="middle" font-family="Arial,sans-serif" font-size="5.2" font-weight="900" fill="#fff">UnionPay</text>' },
  { id: 'jcb', name: 'JCB', svg: '<rect width="38" height="24" rx="3" fill="#fff"/><rect x="7" y="4" width="8" height="16" rx="2.5" fill="#0E4C96"/><rect x="15.5" y="4" width="8" height="16" rx="2.5" fill="#E21836"/><rect x="24" y="4" width="8" height="16" rx="2.5" fill="#007B49"/><text font-family="Arial,sans-serif" font-size="7" font-weight="900" fill="#fff" text-anchor="middle" y="14.5"><tspan x="11">J</tspan><tspan x="19.5">C</tspan><tspan x="28">B</tspan></text>' }
]

const detectedBrand = computed(() => {
  const n = card.number.replace(/\s/g, '')
  if (/^4/.test(n)) return 'visa'
  if (/^(5[1-5]|2[2-7])/.test(n)) return 'mastercard'
  if (/^3[47]/.test(n)) return 'amex'
  if (/^62/.test(n)) return 'unionpay'
  if (/^35/.test(n)) return 'jcb'
  return ''
})
const trialActive = ref(false)

// The one promo code the customer applied on the payment step (see PromoCodeField). It is sent along when the plan
// is started, where the server checks it again. The prices on this step show what it takes off the first payment.
const promoCode = ref<AppliedDiscount | null>(null)
const firstChargeCents = computed(() => (promoCode.value ? discountedCents(chargePrice.value * 100, promoCode.value, cycle.value) : chargePrice.value * 100))
const centsText = (cents: number) => formatUsd(cents / 100, uiTag(), { cents: true })

function formatCard(e: Event) {
  const digits = (e.target as HTMLInputElement).value.replace(/\D/g, '').slice(0, 19)
  card.number = digits.replace(/(\d{4})(?=\d)/g, '$1 ')
}
function formatExpiry(e: Event) {
  const digits = (e.target as HTMLInputElement).value.replace(/\D/g, '').slice(0, 4)
  card.expiry = digits.length > 2 ? `${digits.slice(0, 2)} / ${digits.slice(2)}` : digits
}
function formatCvc(e: Event) {
  card.cvc = (e.target as HTMLInputElement).value.replace(/\D/g, '').slice(0, 4)
}

// The server confirms the trial or subscription before we show the welcome step. Nothing is scanned from here:
// the dashboard opens the setup steps, then the trial's full scan (about 50% readable,
// the rest blurred until they subscribe). A direct subscriber runs their full scan from the dashboard when ready.
async function activateTrial(body: StartTrialInput) {
  cardError.value = ''
  busy.value = true
  steps.reached('checkout')
  try {
    await auth.startTrial({ ...body, ...surveyBody(), subscribeNow: directSubscribe.value, domain: host, promoCode: promoCode.value?.code })
    trialActive.value = !directSubscribe.value
    deferredTrial.value = false
    leadOpen.value = false
    step.value = 'welcome'
  } catch (err) {
    cardError.value = apiErrorMessage(err)
  } finally {
    busy.value = false
  }
}

// With Stripe on, the card (or Apple Pay / Google Pay) is entered on Stripe's own secure page, never here. Stripe sends the
// customer back to /payment/success, which confirms the payment and opens the dashboard, where the full scan can be started.
const stripeOn = computed(() => auth.account.value?.billingProvider === 'stripe')
async function startCheckout() {
  cardError.value = ''
  busy.value = true
  steps.reached('checkout')
  try {
    const res = await $fetch<{ url: string }>('/api/billing/checkout', {
      method: 'POST', body: { ...planBody.value, ...surveyBody(), cycle: cycle.value, subscribeNow: directSubscribe.value, domain: host || undefined, promoCode: promoCode.value?.code, timeZone: browserTimeZone() }
    })
    await navigateTo(res.url, { external: true })
  } catch (err) {
    cardError.value = apiErrorMessage(err)
    busy.value = false
  }
}

function startWalletTrial(wallet: 'apple' | 'google') {
  activateTrial({ ...planBody.value, cycle: cycle.value, wallet })
}

function startTrial() {
  const parsed = cardSchema.safeParse(card)
  if (!parsed.success) {
    cardError.value = tx(parsed.error.issues[0]!.message)
    return
  }
  activateTrial({ ...planBody.value, cycle: cycle.value, card: { ...card } })
}

function viewReport() {
  navigateTo('/app')
}

function chooseSubscribeNow() {
  directSubscribe.value = true
  step.value = 'payment'
}

// ---------- Confidence panel (no invented customer quotes or unverified averages) ----------
const promos = [
  { kind: 'stat', icon: 'trend', title: phrase('Original research you can cite'), body: phrase('HTTP pilots on AI crawlers, llms.txt and schema — with named sample sizes and methods.') },
  { kind: 'stat', icon: 'sparkle', title: phrase('Get ready for AI answers'), body: phrase('We check crawler access and write answer-ready content aimed at Google AI Overviews, ChatGPT and Gemini.') },
  { kind: 'stat', icon: 'pen', title: phrase('Articles written while you sleep'), body: phrase('We write and publish SEO + GEO articles in your chosen language.') },
  { kind: 'stat', icon: 'shield', title: phrase('No contracts, cancel anytime'), body: phrase('Everything we publish stays on your website, even if you leave.') },
  { kind: 'stat', icon: 'star', title: phrase('Real reviews only'), body: phrase('Customer quotes on our site come from approved reviews — we do not invent testimonials.') }
] as const
const promoIndex = ref(0)
const promo = computed(() => promos[promoIndex.value]!)

const trialSteps = [
  { title: phrase('Today: Instant access'), body: phrase('Activate your trial and explore the platform free of charge.') },
  { title: phrase('Day 1–7: Experience PostingExpress'), body: phrase('See how you can boost your growth with PostingExpress.') },
  { title: phrase('Day 7: End of trial'), body: phrase('Your subscription will start and you will be charged its full cost.') }
]

watch(boxOpen, (open) => {
  if (import.meta.client) document.body.style.overflow = open ? 'hidden' : ''
})

// Which step of the box is on screen, for the count of where people stop.
const SHOWN: Partial<Record<Step, SignupStep>> = { account: 'signup', plan: 'plan', payment: 'payment', welcome: 'started' }
watch([boxOpen, step], ([open, now]) => {
  const reached = open ? SHOWN[now] : undefined
  if (reached) steps.reached(reached)
})

onMounted(() => {
  if (!host) {
    navigateTo(SEO_FEATURES_LIVE ? '/free-check' : '/start', { replace: true })
    return
  }
  // The pick made on the price cards of the home page or /pricing is the one this box opens with.
  if (moduleSales.value) {
    try {
      const saved = JSON.parse(localStorage.getItem('postingexpress-module-pick') ?? 'null')
      const wanted = saved ? cleanPick(saved) : null
      if (wanted && pickProblem(wanted) === null) pick.value = wanted
      if (saved?.cycle === 'monthly' || saved?.cycle === 'yearly') cycle.value = saved.cycle
    } catch { /* nothing kept, or it cannot be read: the box opens with its own pick */ }
  }
  loadShot()
  nextChargeDate.value = new Date(Date.now() + 7 * 864e5).toLocaleDateString(uiTag('en-US'), { month: 'short', day: 'numeric', year: 'numeric' })
  // Back from a Google or social login, from the link that confirms their email, or from logging in: this person
  // was already in the sign-up box, so it opens again at the plan step straight away. Nothing is replayed, and it
  // is the same visit to the free check, not a new one.
  // ?continue=google: they tapped Google inside an in-app browser and this page was opened again for them.
  const continueGoogle = route.query[CONTINUE_LOGIN_PARAM] === 'google'
  const cameBack = !!(route.query.social || route.query.verified || route.query.member || continueGoogle)
  if (route.query.social && auth.loggedIn.value) {
    fromSocialReturn.value = true
    preferStarterForSocial()
  }
  if (!cameBack) steps.reached('opened')
  if (cameBack && auth.loggedIn.value) openBox()
  // From the trial bar on another page (?start=1): "Start your 7-day free trial" was pressed there, so the box opens
  // here. The mark is then taken out of the address, so a reload or the Back button later does not open the box
  // again. (Only the address bar changes: the page is not loaded or counted a second time.)
  if (route.query[START_TRIAL_PARAM]) {
    if (!boxOpen.value) openBox()
    const address = new URL(window.location.href)
    address.searchParams.delete(START_TRIAL_PARAM)
    window.history.replaceState(window.history.state, '', address)
  }
  if (continueGoogle && !auth.loggedIn.value) {
    const google = authProviders.find(p => p.id === 'google')
    if (isInAppBrowser()) {
      // Still inside the app (the phone's browser could not be opened): the box says how to open it by hand.
      googleNoteUrl.value = continueInBrowserUrl()
      openBox()
    } else if (google) {
      // In the phone's own browser now. The steps up to here were counted before the move.
      steps.carried(['opened', 'signup', 'social'])
      openBox()
      void createAccount(google)
      // Leaving for Google (`busy` is set at once): the homepage is read when they come back, not twice.
      if (busy.value) return
    }
  }
  runCheck()
  promoTimer = setInterval(() => { promoIndex.value = (promoIndex.value + 1) % promos.length }, 4000)
  window.addEventListener('focus', checkConfirmed)
  // A turned phone, a resized window, or the language's own font arriving changes how wide a plan price is.
  window.addEventListener('resize', fitPlanPrices)
  document.fonts?.addEventListener('loadingdone', fitPlanPrices)
  inAppBrowser.value = isInAppBrowser()
  document.addEventListener('mouseout', onExitIntent)
  document.addEventListener('pointerdown', resetLeadIdle)
  document.addEventListener('keydown', resetLeadIdle)
  resetLeadIdle()
  // Returning from the offer email with ?promo=SCAN10: apply the code when they reach payment.
  const promoQ = typeof route.query.promo === 'string' ? normalizeCode(route.query.promo) : ''
  if (promoQ) {
    $fetch<AppliedDiscount>('/api/billing/promo', { method: 'POST', body: { code: promoQ } })
      .then((d) => { promoCode.value = d })
      .catch(() => { /* invalid or expired — they can type it */ })
  }
})
onBeforeUnmount(() => {
  window.removeEventListener('focus', checkConfirmed)
  window.removeEventListener('resize', fitPlanPrices)
  document.fonts?.removeEventListener('loadingdone', fitPlanPrices)
  document.removeEventListener('mouseout', onExitIntent)
  document.removeEventListener('pointerdown', resetLeadIdle)
  document.removeEventListener('keydown', resetLeadIdle)
  clearTimeout(shotTimer)
  clearTimeout(leadIdleTimer)
  clearTimeout(leadAfterCloseTimer)
  clearInterval(promoTimer)
  clearInterval(resendTimer)
  document.body.style.overflow = ''
})
</script>

<template>
  <main v-if="host" class="dots min-h-[80vh] px-4 py-12 sm:py-16" :class="!checking && !boxOpen ? 'pb-28 sm:pb-24' : ''">
    <div v-if="inAppBrowser" class="mx-auto mb-4 max-w-5xl rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950">
      <p class="font-bold">{{ tx('Open this page in your browser') }}</p>
      <p class="mt-1 text-amber-900/90">{{ tx('Facebook and Instagram\'s in-app browser can block sign-in and payment. Tap the menu and choose Open in browser (Chrome or Safari), or copy the link below.') }}</p>
      <button type="button" class="mt-2 text-sm font-bold text-primary underline" @click="copyOpenInBrowser">{{ copiedLink ? tx('Link copied') : tx('Copy page link') }}</button>
    </div>

    <!-- ================= The free homepage check ================= -->
    <div class="mx-auto max-w-5xl transition duration-500" :class="boxOpen ? (facts ? 'pointer-events-none select-none opacity-60' : 'pointer-events-none select-none blur-md') : ''" :aria-hidden="boxOpen">
      <div class="text-center" aria-live="polite">
        <template v-if="checking">
          <span class="inline-flex items-center gap-2 rounded-full bg-secondary px-3 py-1 text-xs font-bold text-primary">
            <span class="h-2 w-2 animate-ping rounded-full bg-primary" />{{ tx('Reading your homepage…') }}
          </span>
          <h1 class="mt-4 text-xl font-extrabold leading-snug tracking-tight [overflow-wrap:anywhere] sm:text-3xl sm:leading-tight lg:text-4xl"><TextParts :text="tx('Checking the homepage of {site}')"><template #site><span class="text-primary">{{ host }}</span></template></TextParts></h1>
          <p class="mt-2 text-muted-foreground">{{ tx('We rate every website on the same 8 Google (SEO) and 8 AI (GEO) checks.') }}</p>
          <div class="mx-auto mt-6 h-2.5 max-w-xl overflow-hidden rounded-full bg-white shadow-inner" aria-hidden="true">
            <div class="reading-bar h-full w-1/3 rounded-full bg-gradient-to-r from-primary to-violet-400" />
          </div>
        </template>
        <template v-else-if="facts">
          <h1 class="text-xl font-extrabold leading-snug tracking-tight [overflow-wrap:anywhere] sm:text-3xl sm:leading-tight lg:text-4xl"><TextParts :text="tx('Your report preview for {site}')"><template #site><span class="text-primary">{{ host }}</span></template></TextParts></h1>
          <p class="mx-auto mt-2 max-w-2xl text-muted-foreground">{{ tx('What we measured on your homepage is below. The rest of the report is blurred until you start the free trial.') }}</p>
          <p class="mx-auto mt-4 text-sm font-semibold text-emerald-800 sm:text-base">{{ tx('$0 today · cancel anytime') }}</p>
        </template>
        <template v-else>
          <h1 class="text-xl font-extrabold leading-snug tracking-tight [overflow-wrap:anywhere] sm:text-3xl sm:leading-tight lg:text-4xl"><TextParts :text="tx('We could not read {site} just now')"><template #site><span class="text-primary">{{ host }}</span></template></TextParts></h1>
          <p class="mx-auto mt-2 max-w-2xl text-muted-foreground">{{ tx('Your website did not answer our quick check in time, so there is nothing to show yet. Check the address, or start your free trial to scan your whole website.') }}</p>
          <p class="mx-auto mt-4 text-sm font-semibold text-emerald-800 sm:text-base">{{ tx('$0 today · cancel anytime') }}</p>
        </template>
      </div>

      <div class="mt-8 grid grid-cols-1 items-start gap-5" :class="checking ? 'lg:grid-cols-[1.15fr_1fr]' : 'lg:grid-cols-[1fr_1.5fr]'">
        <!-- Desktop keeps the homepage preview sticky on the left. On a phone it steps aside once the result is in. -->
        <div class="space-y-5 lg:sticky lg:top-24" :class="checking ? '' : 'order-1 max-lg:hidden'">
        <!-- The visitor's homepage. On a phone it steps aside for the results once they are in. -->
        <div class="overflow-hidden rounded-3xl border border-border bg-white shadow-soft" :class="checking ? '' : 'hidden lg:block'">
          <div class="flex items-center gap-2 border-b border-border bg-zinc-50 px-4 py-2.5">
            <span class="h-2.5 w-2.5 rounded-full bg-rose-300" /><span class="h-2.5 w-2.5 rounded-full bg-amber-300" /><span class="h-2.5 w-2.5 rounded-full bg-emerald-300" />
            <div class="ml-2 flex min-w-0 flex-1 items-center gap-1.5 rounded-full bg-white px-3 py-1 text-xs text-muted-foreground ring-1 ring-border">
              <img :src="`https://www.google.com/s2/favicons?domain=${host}&sz=32`" alt="" class="h-3.5 w-3.5 shrink-0 rounded-sm" />
              <span class="truncate">https://{{ host }}</span>
            </div>
          </div>
          <div class="relative h-64 overflow-hidden sm:h-80">
            <div class="space-y-3 p-5 opacity-70">
              <div class="h-5 w-1/3 rounded bg-zinc-200" />
              <div class="h-28 rounded-xl bg-gradient-to-br from-violet-100 to-amber-100" />
              <div class="grid grid-cols-3 gap-3">
                <div class="h-16 rounded-lg bg-zinc-100" /><div class="h-16 rounded-lg bg-zinc-100" /><div class="h-16 rounded-lg bg-zinc-100" />
              </div>
              <div class="h-3 w-5/6 rounded bg-zinc-100" />
              <div class="h-3 w-2/3 rounded bg-zinc-100" />
              <p v-if="!shotSrc" class="pt-2 text-center text-xs font-semibold text-muted-foreground [overflow-wrap:anywhere]">{{ tx('Loading a preview of {site}…', { site: host }) }}</p>
            </div>
            <Transition name="fade">
              <img v-if="shotSrc" :src="shotSrc" :alt="tx('Homepage of {site}', { site: host })" class="site-shot absolute inset-0 h-full w-full object-cover object-top" />
            </Transition>
            <div class="pointer-events-none absolute inset-0 bg-primary/[0.04]" />
            <div v-if="checking" class="scan-line pointer-events-none absolute inset-x-0 h-20" />
          </div>
          <div class="border-t border-border bg-zinc-50 px-4 py-3 text-xs text-muted-foreground">
            {{ shotNote }}
          </div>
        </div>
        <p v-if="!checking" class="hidden text-center lg:block">
          <NuxtLinkLocale :to="SEO_FEATURES_LIVE ? '/free-check' : '/start'" class="text-xs text-muted-foreground underline-offset-2 hover:text-foreground hover:underline">{{ tx('Check another website') }}</NuxtLinkLocale>
        </p>
        </div>

        <!-- The report preview: real homepage facts, then blurred leftover report blocks and an AI article taste. -->
        <div class="min-w-0 space-y-5" :class="checking ? '' : 'order-2'">
        <!-- After the check, the result is two parts: a sample of the report, then a sample AI article. -->
        <section v-if="facts" class="rounded-[2rem] border border-primary/20 bg-primary/[0.04] p-3 sm:p-4">
          <div class="mb-4 rounded-2xl bg-[#D8CBFF] px-4 py-3">
            <p class="text-[1.2rem] font-extrabold leading-tight tracking-tight text-[#3B2A86] sm:text-[1.5rem]">{{ tx('1. Report') }}</p>
            <p class="mt-1 text-[0.7rem] font-semibold leading-snug text-[#5A48A8] sm:text-[0.8rem]">{{ tx('We\'ve selected a few to show you.') }}</p>
          </div>
          <div class="space-y-5">
            <QuickTop :facts="facts" :findings="homeFindings" :speed="speed" :speed-state="speedState" :ranks="ranks" :rank-state="rankState" :read-date="readDate" @start-trial="openBox" />
            <QuickLockedPreview @start-trial="openBox" />
          </div>
        </section>

        <!-- While the homepage is still being read, show what the analysis will cover. After that the result is a report preview. -->
        <div v-if="!facts" class="rounded-3xl border border-border bg-white p-5 shadow-soft sm:p-6">
          <div class="mb-5 flex items-start justify-between gap-3 border-b border-border pb-4">
            <div>
              <h2 class="flex items-center gap-2 text-lg font-extrabold"><AppIcon name="list" class="h-5 w-5 text-primary" />{{ tx('Check List') }}</h2>
              <p class="mt-0.5 text-xs text-muted-foreground">{{ tx('What your analysis will cover. Your scores for each item appear in your report.') }}</p>
            </div>
            <span class="shrink-0 rounded-full bg-secondary px-2.5 py-1 text-xs font-bold text-primary">{{ tx('16 checks') }}</span>
          </div>
          <div class="grid grid-cols-1 gap-x-6 gap-y-5 sm:grid-cols-2">
            <div v-for="group in groups" :key="group.title">
              <p class="text-xs font-extrabold uppercase tracking-wide text-muted-foreground">{{ group.title }}</p>
              <ul class="mt-2.5 space-y-2">
                <li v-for="c in group.items" :key="c.id" class="flex items-center gap-2 text-[13px]">
                  <span class="grid h-4 w-4 shrink-0 place-items-center rounded-full bg-primary/15"><span class="h-1.5 w-1.5 rounded-full bg-primary" /></span>
                  <span class="truncate">{{ c.name }}</span>
                </li>
              </ul>
            </div>
          </div>
          <div class="mt-5 flex items-center gap-2 rounded-2xl bg-cream/70 px-3 py-2.5 text-xs text-muted-foreground">
            <AppIcon name="shield" class="h-4 w-4 shrink-0 text-primary" />
            {{ tx('Every website is rated on the same 16 checks, so your scores are fair to compare.') }}
          </div>
        </div>

        <section v-if="facts" class="rounded-[2rem] border border-primary/20 bg-primary/[0.04] p-3 sm:p-4">
          <p class="mb-4 rounded-2xl bg-[#D8CBFF] px-4 py-3 text-[1.2rem] font-extrabold leading-tight tracking-tight text-[#3B2A86] sm:text-[1.5rem]">{{ tx('2. Your AI article sample.') }}</p>
          <QuickArticlePreview :facts="facts" @start-trial="openBox" />
        </section>
        <QuickDetails v-if="facts" :facts="facts" :read-date="readDate" @start-trial="openBox" />
        <!-- After the last box of the result: the two pages that explain the product, for a visitor who is not sure yet. -->
        <QuickExplore v-if="!checking" />
        <p v-if="!checking" class="text-center lg:hidden">
          <NuxtLinkLocale :to="SEO_FEATURES_LIVE ? '/free-check' : '/start'" class="text-xs text-muted-foreground underline-offset-2 hover:text-foreground hover:underline">{{ tx('Check another website') }}</NuxtLinkLocale>
        </p>
        </div>
      </div>
    </div>

    <!-- The trial bar, the same one the other pages show (TrialBar.vue). Here it opens the sign-up box in place. -->
    <TrialBar v-if="!checking && !boxOpen && !leadOpen" @start="openBox" />

    <ScanLeadOffer v-model:open="leadOpen" :domain="host" @continue="onLeadContinue" @claimed="onLeadClaimed" />

    <!-- ================= Sign-up popup ================= -->
    <Transition name="fade">
      <div v-if="boxOpen" class="fixed inset-0 z-[70] overflow-y-auto bg-zinc-900/25 p-3 sm:p-6" role="dialog" aria-modal="true" aria-labelledby="signup-title">
        <div class="mx-auto grid min-h-full max-w-5xl place-items-center">
          <div class="grid w-full grid-cols-1 overflow-hidden rounded-3xl bg-white shadow-2xl lg:grid-cols-[1.1fr_1fr]">
            <!-- Left: steps -->
            <div class="relative p-6 sm:p-10">
              <!-- Back to the results. Not on the last screen: the trial has started by then. -->
              <button v-if="step !== 'welcome'" type="button" class="absolute right-3 top-3 grid h-9 w-9 place-items-center rounded-full text-muted-foreground transition hover:bg-muted hover:text-foreground sm:right-4 sm:top-4" :aria-label="tx('Close')" @click="closeBox"><AppIcon name="x" class="h-4 w-4" /></button>
              <div v-if="stepNumber > 0" class="mb-6 pr-10">
                <div class="flex items-center justify-between text-xs font-bold text-muted-foreground">
                  <span>{{ tx('Step {step} of {total}', { step: stepNumber, total: signupSteps.length }) }}</span>
                  <button v-if="canGoBack" type="button" class="hover:text-foreground" @click="back">{{ tx('← Back') }}</button>
                </div>
                <div class="mt-2 grid grid-cols-3 gap-1.5">
                  <span v-for="n in signupSteps.length" :key="n" class="h-1.5 rounded-full transition" :class="n <= stepNumber ? 'bg-primary' : 'bg-zinc-200'" />
                </div>
              </div>

              <Transition name="slide" mode="out-in">
                <!-- Step 1: account -->
                <div v-if="step === 'account'" key="account">
                  <h2 id="signup-title" class="text-2xl font-extrabold tracking-tight sm:text-3xl">{{ tx('Create your account to start your free trial') }}</h2>
                  <p class="mt-2 text-sm text-muted-foreground [overflow-wrap:anywhere]">{{ tx('Create your account and pick a plan, then you can run your full scan of {site}. You pay $0 today.', { site: host }) }}</p>

                  <InAppGoogleNote v-if="googleNoteUrl" :url="googleNoteUrl" class="mt-5" />
                  <div class="mt-6 grid grid-cols-2 gap-3">
                    <button v-for="(p, i) in authProviders" :key="p.name" type="button" :disabled="busy" class="flex h-11 items-center justify-center gap-2 rounded-full border border-border bg-white text-sm font-bold transition hover:bg-muted disabled:opacity-60" :class="i === authProviders.length - 1 && authProviders.length % 2 === 1 && 'col-span-2'" :aria-label="tx('Sign up with {provider}', { provider: p.name })" @click="createAccount(p)">
                      <span v-if="busy" class="h-4 w-4 animate-spin rounded-full border-2 border-border border-t-primary" />
                      <svg v-else viewBox="0 0 24 24" class="h-4 w-4 shrink-0" v-html="p.logo" />
                      {{ p.name }}
                    </button>
                  </div>
                  <div class="my-5 flex items-center gap-3 text-xs font-semibold text-muted-foreground">
                    <span class="h-px flex-1 bg-border" />{{ tx('or sign up with email') }}<span class="h-px flex-1 bg-border" />
                  </div>
                  <form class="space-y-3" novalidate @submit.prevent="createAccount()">
                    <div class="flex h-11 items-center gap-2 rounded-xl border border-border bg-cream/50 px-3.5 focus-within:border-primary">
                      <AppIcon name="mail" class="h-4 w-4 shrink-0 text-muted-foreground" />
                      <input v-model="account.email" type="email" autocomplete="email" placeholder="you@example.com" :aria-label="tx('Email')" class="h-full w-full bg-transparent text-sm outline-none" />
                    </div>
                    <div class="flex h-11 items-center gap-2 rounded-xl border border-border bg-cream/50 px-3.5 focus-within:border-primary">
                      <AppIcon name="lock" class="h-4 w-4 shrink-0 text-muted-foreground" />
                      <input v-model="account.password" :type="showPassword ? 'text' : 'password'" autocomplete="new-password" :placeholder="tx('Create a password')" :aria-label="tx('Password')" class="h-full w-full bg-transparent text-sm outline-none" />
                      <button type="button" class="shrink-0 text-muted-foreground hover:text-foreground" :aria-label="showPassword ? tx('Hide password') : tx('Show password')" @click="showPassword = !showPassword">
                        <AppIcon :name="showPassword ? 'eyeOff' : 'eye'" class="h-4 w-4" />
                      </button>
                    </div>
                    <div class="flex h-11 items-center gap-2 rounded-xl border border-border bg-cream/50 px-3.5 focus-within:border-primary">
                      <AppIcon name="lock" class="h-4 w-4 shrink-0 text-muted-foreground" />
                      <input v-model="confirmPassword" :type="showPassword ? 'text' : 'password'" autocomplete="new-password" :placeholder="tx('Confirm your password')" :aria-label="tx('Confirm password')" class="h-full w-full bg-transparent text-sm outline-none" />
                    </div>
                    <p class="text-xs text-muted-foreground">{{ tx('At least 8 characters, with at least one letter and one number.') }}</p>
                    <p v-if="accountError" class="rounded-xl bg-rose-50 px-3.5 py-2.5 text-sm font-medium text-rose-600">{{ accountError }}</p>
                    <button type="submit" :disabled="busy" class="inline-flex h-11 w-full items-center justify-center gap-2 rounded-full bg-primary text-sm font-bold text-white shadow-pop transition hover:brightness-110 disabled:opacity-80">
                      <span v-if="busy" class="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />
                      {{ tx('Create account') }}
                    </button>
                  </form>
                  <p class="mt-4 text-xs leading-relaxed text-muted-foreground">
                    <PageText :text="tx('By signing up you agree to our [Terms of Service](/terms) and [Privacy Policy](/privacy).')" link="underline" />
                    {{ tx('If you continue with Google, LINE, Facebook or Naver, PostingExpress.ai may receive your name and email address from that service to create and sign in to your account, and to send you account and report emails.') }}
                    {{ tx('Already have an account?') }} <NuxtLink :to="loginLink" class="font-bold text-primary hover:underline">{{ tx('Log in') }}</NuxtLink>
                  </p>
                </div>

                <!-- Step 1, second half: confirm the email -->
                <div v-else-if="step === 'verify'" key="verify" class="py-6 text-center">
                  <span class="mx-auto grid h-14 w-14 place-items-center rounded-full bg-emerald-100 text-emerald-700"><AppIcon name="mail" class="h-7 w-7" /></span>
                  <h2 id="signup-title" class="mt-4 text-2xl font-extrabold tracking-tight sm:text-3xl">{{ tx('Check your email') }}</h2>
                  <p class="mx-auto mt-2 max-w-sm text-sm text-muted-foreground">
                    <TextParts :text="tx('We sent a link to {email}. Open it, choose your password, and carry on with your free trial. The link works for 1 hour.')"><template #email><strong class="break-all text-foreground">{{ account.email.trim() }}</strong></template></TextParts>
                  </p>
                  <p class="mt-4 rounded-xl bg-cream/70 px-4 py-3 text-xs text-muted-foreground">{{ tx("Can't find it? Check your spam or promotions folder.") }}</p>
                  <p v-if="accountError" class="mt-4 rounded-xl bg-rose-50 px-3.5 py-2.5 text-sm font-medium text-rose-600">{{ accountError }}</p>
                  <button type="button" :disabled="busy || resendCooldown > 0" class="mt-5 text-sm font-bold text-primary hover:underline disabled:cursor-not-allowed disabled:text-muted-foreground disabled:no-underline" @click="createAccount()">
                    {{ busy ? tx('Sending…') : resendCooldown > 0 ? tx('Resend email in {seconds}s', { seconds: resendCooldown }) : tx('Resend email') }}
                  </button>
                  <button type="button" class="mt-2 block w-full text-sm font-semibold text-muted-foreground hover:text-foreground" @click="accountError = ''; step = 'account'">{{ tx('Use a different email') }}</button>
                </div>

                <!-- Step 2: the plan. The price today and the button come before the details, so they are on a phone's first screen. -->
                <div v-else-if="step === 'plan'" key="plan">
                  <template v-if="trialOnSignup">
                    <h2 id="signup-title" class="text-2xl font-extrabold tracking-tight sm:text-3xl">{{ tx('Pick your plan. You pay $0 today.') }}</h2>
                    <p class="mt-2 text-sm text-muted-foreground [overflow-wrap:anywhere]">{{ scanPicked ? tx('Every plan is free for 7 days. Your full scan of {site} can start right after.', { site: host }) : tx('Everything you pick is free for 7 days.') }}</p>
                    <div class="mt-4 text-center">
                      <p class="text-base font-bold text-emerald-800">{{ tx('You pay $0 today') }}</p>
                      <p class="mt-0.5 text-sm text-muted-foreground">{{ tx('Cancel anytime before it ends. No charge.') }}</p>
                    </div>
                  </template>
                  <template v-else>
                    <h2 id="signup-title" class="text-2xl font-extrabold tracking-tight sm:text-3xl">{{ tx('Sorry, you have used up your free trial.') }}</h2>
                    <p class="mt-2 text-sm text-muted-foreground [overflow-wrap:anywhere]">{{ tx('Subscribe now to start your plan. Your card is charged today.') }}</p>
                  </template>
                  <div class="mt-4 inline-flex rounded-full bg-muted p-1 text-xs font-bold" role="group" :aria-label="tx('Billing')">
                    <button type="button" class="rounded-full px-3.5 py-1.5 transition" :class="!yearly ? 'bg-white text-primary shadow-sm' : 'text-muted-foreground'" :aria-pressed="!yearly" @click="cycle = 'monthly'">{{ tx('Monthly') }}</button>
                    <button type="button" class="rounded-full px-3.5 py-1.5 transition" :class="yearly ? 'bg-white text-primary shadow-sm' : 'text-muted-foreground'" :aria-pressed="yearly" @click="cycle = 'yearly'">{{ tx('Yearly') }} <span class="ml-1 text-emerald-600">{{ tx('Save 20%') }}</span></button>
                  </div>
                  <!-- Three side by side; on a phone they stack, each with its price on the right. -->
                  <!-- The plan survey, for a visitor who is not sure what to pick: its suggestion lands in the picker below. -->
                  <div v-if="moduleSales" class="mt-3">
                    <button type="button" class="inline-flex min-h-10 items-center gap-2 rounded-full border border-primary/40 bg-secondary px-4 py-1.5 text-sm font-bold text-primary transition hover:border-primary disabled:opacity-50" :disabled="busy" @click="surveyOpen = true">
                      {{ tx('Help me choose my plan') }}
                    </button>
                    <PlanSurvey :open="surveyOpen" :cycle="cycle" place="signup" @close="surveyOpen = false" @use="useSuggestion" />
                  </div>
                  <ModulePicker v-if="moduleSales" v-model="pick" :cycle="cycle" :disabled="busy" :popular="POPULAR_SIZE" class="mt-3" />
                  <div v-else class="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-3 sm:gap-3">
                    <button v-for="p in plans" :key="p.id" type="button" role="radio" :aria-checked="planId === p.id" :aria-label="tx('{plan} plan, {price} a month', { plan: p.name, price: p.local ?? p.usdText })" class="relative flex items-center justify-between gap-2 rounded-2xl border-2 px-3 py-2.5 text-left transition sm:block sm:p-3" :class="planId === p.id ? 'border-primary bg-secondary' : 'border-border hover:border-primary/40'" @click="planId = p.id">
                      <span v-if="p.badge" class="absolute -top-2.5 right-3 rounded-full bg-primary px-2 py-0.5 text-[10px] font-extrabold text-white">{{ tx(p.badge) }}</span>
                      <span class="flex items-center gap-1.5">
                        <span class="grid h-4 w-4 shrink-0 place-items-center rounded-full border-2" :class="planId === p.id ? 'border-primary' : 'border-zinc-300'"><span v-if="planId === p.id" class="h-2 w-2 rounded-full bg-primary" /></span>
                        <span class="text-sm font-extrabold">{{ p.name }}</span>
                      </span>
                      <span class="block text-right sm:text-left">
                        <!-- One line for each price, all the same size: two in Traditional Chinese (HK$, then NT$). -->
                        <span v-for="(price, i) in p.prices" :key="price" :ref="planPriceRef" class="block whitespace-nowrap text-xl font-extrabold text-foreground sm:text-2xl" :class="i === 0 ? 'sm:mt-2' : ''">{{ price }}<span class="text-[min(0.875rem,0.85em)] font-semibold text-muted-foreground">{{ tx('/mo') }}</span></span>
                        <span v-if="p.usdUnder" class="block text-[11px] font-normal text-muted-foreground">{{ p.usdUnder }}</span>
                        <span v-if="yearly" class="block text-[11px] font-semibold text-muted-foreground">{{ tx('billed yearly') }}</span>
                      </span>
                    </button>
                  </div>
                  <!-- Only where the cards show a price in the visitor's own money: the dollar price is the one charged. -->
                  <p v-if="plan.local" class="mt-2 text-center text-[11px] text-muted-foreground">{{ tx('Charged in US dollars. The price in your currency is an estimate.') }}</p>

                  <p v-if="pickReady" class="mt-4 text-center text-sm font-bold">{{ trialOnSignup ? (yearly ? tx('7 days free, then {price}/mo, billed yearly ({total} a year)', { price: plan.usdText, total: chargeText }) : tx('7 days free, then {price}/mo', { price: plan.usdText })) : (yearly ? tx('{price} /mo, billed yearly', { price: plan.usdText }) : tx('{price} /mo', { price: plan.usdText })) }}</p>
                  <div class="mt-3 grid grid-cols-1 gap-2">
                    <button v-if="trialOnSignup" type="button" :disabled="!pickReady" class="inline-flex h-12 items-center justify-center rounded-full bg-primary px-4 text-sm font-bold text-white shadow-pop transition hover:brightness-110 disabled:opacity-60" @click="directSubscribe = false; step = 'payment'">
                      {{ planTrialLabel }}
                    </button>
                    <button v-else type="button" :disabled="!pickReady" class="inline-flex h-12 items-center justify-center rounded-full bg-primary px-4 text-sm font-bold text-white shadow-pop transition hover:brightness-110 disabled:opacity-60" @click="chooseSubscribeNow">{{ tx('Subscribe now') }}</button>
                  </div>
                  <button type="button" class="mt-4 w-full text-center text-xs text-muted-foreground hover:text-foreground" @click="closeBox">{{ tx('Remind me later') }}</button>
                  <p v-if="trialOnSignup && pickReady" class="mt-2 text-center text-xs text-muted-foreground">{{ trialIncludes }}</p>

                  <ul v-if="!moduleSales" class="mt-5 space-y-3 border-t border-border pt-5">
                    <li v-for="pt in planPoints" :key="pt.title" class="flex gap-2.5">
                      <AppIcon name="check" class="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                      <span>
                        <span class="block text-sm font-bold">{{ pt.title }}</span>
                        <span class="block text-xs text-muted-foreground">{{ pt.sub }}</span>
                      </span>
                    </li>
                    <li class="pl-6 text-sm font-semibold text-muted-foreground">{{ tx('and more') }}</li>
                  </ul>
                  <p class="mt-3">
                    <a :href="planDetailsUrl" target="_blank" rel="noopener" class="inline-flex items-center gap-1 text-sm font-bold text-primary underline underline-offset-2 hover:brightness-110" @click="openPlanDetails">{{ tx('See plan details') }}<AppIcon name="external" class="h-3.5 w-3.5" /><span class="sr-only">{{ ' ' + tx('(opens in a new window)') }}</span></a>
                  </p>
                  <p v-if="trialOnSignup" class="mt-4 text-center text-xs leading-relaxed text-muted-foreground">
                    <TextParts :text="yearly ? tx('You may cancel the 7-day free trial at any time as well as your yearly subscription in accordance with our {policy}.') : tx('You may cancel the 7-day free trial at any time as well as your monthly subscription in accordance with our {policy}.')"><template #policy><NuxtLinkLocale to="/cancellation-policy" target="_blank" class="text-primary underline">{{ tx('Cancellation Policy') }}</NuxtLinkLocale></template></TextParts>
                  </p>
                  <p v-else class="mt-4 text-center text-xs leading-relaxed text-muted-foreground">{{ tx('Renews automatically. Cancel anytime from this page.') }}</p>
                </div>

                <!-- Step 3: the card. What is paid today comes first: a free trial takes nothing. -->
                <div v-else-if="step === 'payment'" key="payment">
                  <h2 id="signup-title" class="text-2xl font-extrabold tracking-tight sm:text-3xl">{{ directSubscribe ? tx('Subscribing to') : tx('Start your 7-day free trial') }}</h2>
                  <div class="mt-4 flex items-baseline justify-between gap-3 border-b border-dashed border-border pb-3">
                    <p class="font-bold text-primary">{{ directSubscribe ? tx('PostingExpress {plan} subscription', { plan: plan.name }) : tx('PostingExpress {plan} 7-day free trial', { plan: plan.name }) }}</p>
                    <p class="shrink-0 text-right font-semibold">
                      {{ yearly ? tx('{price} /mo, billed yearly', { price: plan.usdText }) : tx('{price} /mo', { price: plan.usdText }) }}
                      <!-- The price the plan card showed, so this step does not look like a different price. -->
                      <span v-if="plan.local" class="block text-xs font-normal text-muted-foreground">{{ tx('about {price} a month', { price: plan.local }) }}</span>
                    </p>
                  </div>
                  <div class="mt-4 flex items-center justify-between gap-3 rounded-2xl px-4 py-3" :class="directSubscribe ? 'bg-muted/60' : 'bg-emerald-50'">
                    <p class="text-sm font-bold" :class="directSubscribe ? '' : 'text-emerald-800'">{{ tx("Today's charge") }}</p>
                    <p class="text-2xl font-extrabold" :class="directSubscribe ? '' : 'text-emerald-700'">{{ centsText(directSubscribe ? firstChargeCents : 0) }}</p>
                  </div>
                  <p v-if="!directSubscribe" class="mt-2 text-sm text-muted-foreground">{{ tx('Your card is not charged until {date}. Cancel before then and you pay nothing.', { date: nextChargeDate }) }}</p>
                  <dl class="mt-3 space-y-1.5 text-sm">
                    <div class="flex justify-between"><dt class="flex items-center gap-1 text-muted-foreground">{{ tx('Next charge') }} <span class="cursor-help text-xs" :title="tx('Charged when your 7-day trial ends, unless you cancel before then.')">ⓘ</span></dt><dd class="font-semibold"><template v-if="promoCode"><s class="mr-1.5 font-normal text-muted-foreground">{{ chargeText }}</s><span class="sr-only">{{ tx('now') + ' ' }}</span>{{ centsText(firstChargeCents) }}</template><template v-else>{{ chargeText }}</template></dd></div>
                    <div class="flex justify-between"><dt class="text-muted-foreground">{{ tx('Next charge date') }}</dt><dd class="font-semibold">{{ directSubscribe ? (yearly ? tx('Today, then yearly') : tx('Today, then monthly')) : nextChargeDate }}</dd></div>
                    <div class="flex justify-between"><dt class="text-muted-foreground">{{ tx('Billing') }}</dt><dd class="font-semibold">{{ yearly ? tx('Every 1 year') : tx('Every 1 month') }}</dd></div>
                  </dl>
                  <PromoCodeField v-model="promoCode" :disabled="busy" class="mt-4" />

                  <div v-if="stripeOn" class="mt-5 space-y-4">
                    <p v-if="cardError" class="rounded-xl bg-rose-50 px-3.5 py-2.5 text-sm font-medium text-rose-600">{{ cardError }}</p>
                    <button type="button" :disabled="busy" class="inline-flex h-12 w-full items-center justify-center gap-2 rounded-full bg-primary px-6 text-sm font-bold text-white shadow-pop transition hover:brightness-110 disabled:opacity-70" @click="startCheckout">
                      <span v-if="busy" class="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />
                      <AppIcon v-else name="lock" class="h-4 w-4" />
                      {{ directSubscribe ? tx('Continue to pay') : tx('Continue to start trial') }}
                    </button>
                    <p class="flex items-start gap-1.5 text-sm text-muted-foreground"><AppIcon name="lock" class="mt-0.5 h-4 w-4 shrink-0" />{{ tx("You'll enter your card, Apple Pay or Google Pay on Stripe's secure page. We never see or store your card number.") }}</p>
                    <div class="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
                      <ul class="flex flex-wrap items-center gap-1.5" :aria-label="tx('Cards we accept')">
                        <li v-for="b in cardBrands" :key="b.id" :title="b.name">
                          <svg viewBox="0 0 38 24" class="h-6 w-[38px] rounded-[4px] ring-1 ring-border" role="img" :aria-label="b.name" v-html="b.svg" />
                        </li>
                      </ul>
                      <p class="flex items-center gap-1 text-[11px] font-semibold text-muted-foreground"><AppIcon name="lock" class="h-3 w-3" /><TextParts :text="tx('Secured by {stripe}')"><template #stripe><span class="font-extrabold text-[#635BFF]">stripe</span></template></TextParts></p>
                    </div>
                  </div>

                  <div v-if="!stripeOn" class="mt-5 grid grid-cols-2 gap-2">
                    <button type="button" :disabled="busy" class="flex h-11 items-center justify-center gap-1 rounded-xl bg-black text-white transition hover:bg-zinc-800 disabled:opacity-70" :aria-label="tx('Pay with Apple Pay')" @click="startWalletTrial('apple')">
                      <svg viewBox="0 0 24 24" class="h-[18px] w-[18px]" fill="currentColor" aria-hidden="true"><path d="M16.37 12.6c-.02-2.3 1.88-3.41 1.97-3.46-1.07-1.57-2.74-1.78-3.33-1.8-1.42-.14-2.77.83-3.49.83-.72 0-1.83-.81-3.01-.79-1.55.02-2.98.9-3.78 2.29-1.61 2.8-.41 6.94 1.16 9.21.77 1.11 1.68 2.36 2.88 2.31 1.16-.05 1.6-.75 3-.75s1.79.75 3.01.72c1.25-.02 2.03-1.13 2.79-2.25.88-1.29 1.24-2.54 1.26-2.6-.03-.01-2.42-.93-2.46-3.71ZM14.08 5.83c.64-.78 1.07-1.85.95-2.93-.92.04-2.03.61-2.69 1.39-.59.68-1.11 1.78-.97 2.83 1.03.08 2.07-.52 2.71-1.29Z"/></svg>
                      <span class="text-[17px] font-semibold tracking-tight">Pay</span>
                    </button>
                    <button type="button" :disabled="busy" class="flex h-11 items-center justify-center gap-1 rounded-xl border border-zinc-300 bg-white transition hover:bg-zinc-50 disabled:opacity-70" :aria-label="tx('Pay with Google Pay')" @click="startWalletTrial('google')">
                      <svg viewBox="0 0 24 24" class="h-[18px] w-[18px]" aria-hidden="true" v-html="authProviders[0]!.logo" />
                      <span class="text-[17px] font-medium tracking-tight text-zinc-700">Pay</span>
                    </button>
                  </div>
                  <div v-if="!stripeOn" class="my-4 flex items-center gap-3 text-xs font-semibold text-muted-foreground">
                    <span class="h-px flex-1 bg-border" />{{ tx('or pay with card') }}<span class="h-px flex-1 bg-border" />
                  </div>

                  <form v-if="!stripeOn" class="space-y-3" novalidate @submit.prevent="startTrial">
                    <div class="flex h-11 items-center gap-2 rounded-xl border border-border px-3.5 focus-within:border-primary">
                      <AppIcon name="card" class="h-4 w-4 shrink-0 text-muted-foreground" />
                      <input :value="card.number" inputmode="numeric" autocomplete="cc-number" :placeholder="tx('Card number')" :aria-label="tx('Card number')" class="h-full w-full bg-transparent text-sm outline-none" @input="formatCard" />
                    </div>
                    <div class="grid grid-cols-2 gap-3">
                      <input :value="card.expiry" inputmode="numeric" autocomplete="cc-exp" :placeholder="tx('MM / YY')" :aria-label="tx('Expiry date')" class="h-11 rounded-xl border border-border px-3.5 text-sm outline-none focus:border-primary" @input="formatExpiry" />
                      <input :value="card.cvc" inputmode="numeric" autocomplete="cc-csc" placeholder="CVC/CVV" :aria-label="tx('Security code')" class="h-11 rounded-xl border border-border px-3.5 text-sm outline-none focus:border-primary" @input="formatCvc" />
                    </div>
                    <input v-model="card.zip" autocomplete="postal-code" :placeholder="tx('ZIP code')" :aria-label="tx('ZIP code')" class="h-11 w-full rounded-xl border border-border px-3.5 text-sm outline-none focus:border-primary" />
                    <div class="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
                      <ul class="flex flex-wrap items-center gap-1.5" :aria-label="tx('Cards we accept')">
                        <li v-for="b in cardBrands" :key="b.id" :title="b.name" class="transition" :class="detectedBrand && detectedBrand !== b.id ? 'opacity-30 grayscale' : ''">
                          <svg viewBox="0 0 38 24" class="h-6 w-[38px] rounded-[4px] ring-1 ring-border" role="img" :aria-label="b.name" v-html="b.svg" />
                        </li>
                      </ul>
                      <span class="flex items-center gap-1 text-[11px] font-semibold text-muted-foreground"><AppIcon name="lock" class="h-3 w-3" /><TextParts :text="tx('Secured by {stripe}')"><template #stripe><span class="font-extrabold text-[#635BFF]">stripe</span></template></TextParts></span>
                    </div>
                    <p v-if="cardError" class="rounded-xl bg-rose-50 px-3.5 py-2.5 text-sm font-medium text-rose-600">{{ cardError }}</p>
                    <button type="submit" :disabled="busy" class="inline-flex h-12 w-full items-center justify-center gap-2 rounded-full bg-primary px-6 text-sm font-bold text-white shadow-pop transition hover:brightness-110 disabled:opacity-70">
                      <span v-if="busy" class="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />
                      {{ directSubscribe ? tx('Subscribe now') : tx('Try it now') }}
                    </button>
                  </form>

                  <p class="mt-5 text-xs leading-relaxed text-muted-foreground"><TextParts :text="tx('All prices are in US dollars and include {tax}.')"><template #tax><NuxtLinkLocale to="/terms#billing" target="_blank" class="underline">{{ tx('tax') }}</NuxtLinkLocale></template></TextParts></p>
                  <p class="mt-2 text-xs leading-relaxed text-muted-foreground">
                    <TextParts :text="tx('Your personal data will be processed in accordance with our {privacy}.')"><template #privacy><NuxtLinkLocale to="/privacy" target="_blank" class="underline">{{ tx('Privacy Policy') }}</NuxtLinkLocale></template></TextParts> <TextParts :text="tx('Our {terms} apply.')"><template #terms><NuxtLinkLocale to="/terms" target="_blank" class="underline">{{ tx('Terms of Service') }}</NuxtLinkLocale></template></TextParts>
                  </p>
                  <button type="button" class="mt-6 text-sm font-semibold text-primary underline" @click="back">{{ tx('Back') }}</button>
                </div>

                <!-- Welcome -->
                <div v-else key="welcome" class="py-6 text-center">
                  <span class="mx-auto grid h-16 w-16 place-items-center rounded-full bg-emerald-100 text-emerald-600"><AppIcon name="check" class="h-8 w-8" /></span>
                  <h2 class="mt-5 text-2xl font-extrabold tracking-tight sm:text-3xl">{{ trialActive ? tx('Your free trial has started!') : tx('You\'re subscribed!') }}</h2>
                  <p v-if="!scanPicked" class="mx-auto mt-2 max-w-sm text-sm text-muted-foreground [overflow-wrap:anywhere]">{{ welcomeWithoutScan }}</p>
                  <p v-else-if="trialActive" class="mx-auto mt-2 max-w-sm text-sm text-muted-foreground [overflow-wrap:anywhere]">{{ tx("PostingExpress {plan} is active. You won't be charged until {date}, and you can cancel anytime before then. Your dashboard walks you through setup, then you can run your full scan of {site}. About 50% of each section is readable until your first payment.", { plan: plan.name, date: nextChargeDate, site: host }) }}</p>
                  <p v-else class="mx-auto mt-2 max-w-sm text-sm text-muted-foreground [overflow-wrap:anywhere]">{{ tx('PostingExpress {plan} is active. Next, run your full scan of {site} from your dashboard to get the complete report.', { plan: plan.name, site: host }) }}</p>
                  <div class="mt-7 grid grid-cols-1 gap-2" :class="scanPicked ? 'sm:grid-cols-2' : ''">
                    <NuxtLink to="/app" class="inline-flex h-11 items-center justify-center gap-1.5 rounded-full bg-primary text-sm font-bold text-white shadow-pop">{{ tx('Go to my dashboard') }} <AppIcon name="arrow" class="h-4 w-4" /></NuxtLink>
                    <button v-if="scanPicked" type="button" class="inline-flex h-11 items-center justify-center rounded-full border border-border text-sm font-bold hover:bg-muted" @click="viewReport">{{ tx('Run my full scan') }}</button>
                  </div>
                </div>
              </Transition>
            </div>

            <!-- Right: trial timeline on the payment step, rotating confidence boosters otherwise -->
            <div class="relative overflow-hidden bg-gradient-to-br from-violet-100 via-secondary to-amber-50 p-6 sm:p-10">
              <div v-if="(step === 'payment' && !directSubscribe) || (step === 'welcome' && trialActive)" class="relative flex h-full flex-col justify-center">
                <h3 class="text-xl font-extrabold tracking-tight sm:text-2xl">{{ tx('How your free trial works') }}</h3>
                <ol class="mt-6">
                  <li v-for="(t, i) in trialSteps" :key="t.title" class="relative flex gap-3 pb-6 last:pb-0">
                    <span v-if="i === 0" class="trial-flow absolute left-[4px] top-4 h-[calc(100%-0.5rem)] w-1 overflow-hidden rounded-full bg-primary/25">
                      <span class="trial-flow-wave absolute inset-x-0 h-10 rounded-full" />
                      <span class="trial-flow-wave trial-flow-wave--late absolute inset-x-0 h-10 rounded-full" />
                    </span>
                    <span v-else-if="i < trialSteps.length - 1" class="absolute left-[5px] top-4 h-[calc(100%-0.5rem)] w-0.5 rounded-full bg-zinc-300" />
                    <span class="relative mt-1 grid h-3 w-3 shrink-0 place-items-center rounded-full" :class="i === 0 ? 'bg-primary ring-4 ring-primary/20' : i === 1 ? 'bg-primary/40' : 'bg-zinc-300'">
                      <span v-if="i === 1" class="trial-waiting absolute inset-0 rounded-full bg-primary/40" />
                    </span>
                    <span>
                      <span class="block text-sm font-extrabold">{{ tx(t.title) }}</span>
                      <span class="mt-0.5 block text-sm text-muted-foreground">{{ tx(t.body) }}</span>
                    </span>
                  </li>
                </ol>
                <p class="mt-6 border-t border-zinc-300/70 pt-4 text-sm text-muted-foreground">
                  {{ tx('You can cancel the trial or your subscription anytime.') }}
                  <NuxtLinkLocale to="/cancellation-policy" target="_blank" class="font-semibold text-primary underline">{{ tx('Cancellation Policy') }}</NuxtLinkLocale>
                </p>
              </div>

              <!-- Free-check findings beside the form so they buy "more of this", not a blank teaser -->
              <div v-else-if="facts" class="relative flex h-full min-h-[18rem] flex-col justify-center lg:min-h-[30rem]">
                <p class="text-xs font-bold uppercase tracking-wide text-primary">{{ tx('From your free homepage check') }}</p>
                <p class="mt-2 text-lg font-extrabold tracking-tight">{{ tx('{good} passed · {fix} to fix', { good: passed, fix: toFix }) }}</p>
                <p class="mt-1 text-sm text-muted-foreground">{{ trialIncludesShort }}</p>
                <ol v-if="topFixes.length" class="mt-5 space-y-3 rounded-3xl bg-white/90 p-5 shadow-soft">
                  <li v-for="(fix, i) in topFixes" :key="fix.id" class="flex gap-3">
                    <span class="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-amber-100 text-xs font-extrabold text-amber-800">{{ i + 1 }}</span>
                    <span class="min-w-0">
                      <span class="block text-sm font-bold">{{ tx(fix.title) }}</span>
                      <span class="mt-0.5 block text-xs leading-snug text-muted-foreground">{{ tx(fix.why) }}</span>
                    </span>
                  </li>
                </ol>
                <p v-else class="mt-5 rounded-3xl bg-white/90 p-5 text-sm text-muted-foreground shadow-soft">{{ tx('Your homepage already looks solid on the free checks. The trial scans your whole website.') }}</p>
              </div>

              <div v-else class="relative flex h-full min-h-[18rem] flex-col justify-center lg:min-h-[30rem]">
                <Transition name="pop" mode="out-in">
                  <div :key="promoIndex" class="rounded-3xl bg-white p-6 shadow-pop">
                    <span class="grid h-11 w-11 place-items-center rounded-2xl bg-primary text-white"><AppIcon :name="promo.icon" class="h-5 w-5" /></span>
                    <p class="mt-4 text-xl font-extrabold tracking-tight">{{ tx(promo.title) }}</p>
                    <p class="mt-2 text-sm leading-relaxed text-muted-foreground">{{ tx(promo.body) }}</p>
                  </div>
                </Transition>
                <div class="mt-5 flex justify-center gap-1.5">
                  <button v-for="(p, i) in promos" :key="i" type="button" class="h-1.5 rounded-full transition-all" :class="i === promoIndex ? 'w-5 bg-primary' : 'w-1.5 bg-zinc-300'" :aria-label="tx('Show message {number}', { number: i + 1 })" @click="promoIndex = i" />
                </div>
                <p class="mt-5 text-center text-xs font-semibold text-muted-foreground">
                  <NuxtLinkLocale to="/research" class="hover:text-primary hover:underline">{{ tx('Browse our research') }}</NuxtLinkLocale>
                  ·
                  <NuxtLinkLocale to="/customer-stories" class="hover:text-primary hover:underline">{{ tx('Customer reviews') }}</NuxtLinkLocale>
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </Transition>
  </main>
</template>

<style scoped>
.scan-line {
  top: -4rem;
  background: linear-gradient(to bottom, transparent, hsl(var(--primary) / 0.18) 70%, hsl(var(--primary) / 0.7));
  animation: scan 1.8s ease-in-out infinite;
}
@keyframes scan {
  to { top: 100%; }
}

/* The bar while the homepage is read: it moves, with no made-up percentage. */
.reading-bar { animation: reading 1.3s ease-in-out infinite; }
@keyframes reading {
  from { transform: translateX(-100%); }
  to { transform: translateX(300%); }
}

.site-shot { animation: read 13s ease-in-out forwards; }
@keyframes read {
  to { object-position: 50% 100%; }
}

.tag-enter-active { transition: all 0.4s cubic-bezier(0.34, 1.56, 0.64, 1); }
.tag-enter-from { opacity: 0; transform: translateY(6px) scale(0.9); }

.feed-enter-active { transition: all 0.3s ease; }
.feed-enter-from { opacity: 0; transform: translateY(-6px); }
.feed-leave-active { display: none; }

.fade-enter-active, .fade-leave-active { transition: opacity 0.35s ease; }
.fade-enter-from, .fade-leave-to { opacity: 0; }

.slide-enter-active, .slide-leave-active { transition: all 0.25s ease; }
.slide-enter-from { opacity: 0; transform: translateX(16px); }
.slide-leave-to { opacity: 0; transform: translateX(-16px); }

.pop-enter-active { transition: all 0.45s cubic-bezier(0.34, 1.56, 0.64, 1); }
.pop-leave-active { transition: all 0.2s ease; }
.pop-enter-from { opacity: 0; transform: translateY(14px) scale(0.94); }
.pop-leave-to { opacity: 0; transform: scale(0.97); }

.float-a { animation: bob 4s ease-in-out infinite; }
.float-b { animation: bob 4s ease-in-out 2s infinite; }
@keyframes bob {
  50% { transform: translateY(-8px); }
}

.trial-flow {
  background-image: repeating-linear-gradient(to bottom, hsl(var(--primary) / 0.55) 0 6px, hsl(var(--primary) / 0.25) 6px 12px);
  background-size: 100% 24px;
  animation: trickle 1.4s linear infinite;
}
@keyframes trickle {
  to { background-position: 0 24px; }
}
.trial-flow-wave {
  top: -2.5rem;
  background: linear-gradient(to bottom, transparent, hsl(var(--primary)) 60%, #fff 95%, transparent);
  box-shadow: 0 0 10px hsl(var(--primary));
  animation: surge 3.6s cubic-bezier(0.45, 0, 0.25, 1) infinite;
}
.trial-flow-wave--late { animation-delay: 1.8s; }
@keyframes surge {
  0% { top: -2.5rem; opacity: 0; }
  15% { opacity: 1; }
  80% { opacity: 1; }
  100% { top: calc(100% - 1.25rem); opacity: 0; }
}
.trial-waiting { animation: waiting 1.8s ease-out infinite; }
@keyframes waiting {
  0%, 70% { transform: scale(1); opacity: 0; }
  80% { opacity: 0.4; }
  100% { transform: scale(1.8); opacity: 0; }
}

@media (prefers-reduced-motion: reduce) {
  .scan-line, .float-a, .float-b, .trial-flow, .trial-flow-wave, .trial-waiting, .site-shot, .reading-bar { animation: none; }
  .reading-bar { width: 100%; opacity: 0.5; }
  .trial-flow { background: hsl(var(--primary)); }
  .trial-flow-wave { display: none; }
}
</style>
