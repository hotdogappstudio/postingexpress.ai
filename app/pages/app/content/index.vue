<script setup lang="ts">
definePageMeta({ layout: 'app', middleware: 'auth' })
useSeoMeta({ title: tx('Content — PostingExpress.ai'), robots: 'noindex' })

const { selected } = useCurrentSite()
const { can } = useCan()
const { account, sites, updateSite } = useAuth()
// An account that does not hold AI Content sees the lock card in place of the page, and nothing below is asked for.
const lock = useTabLock('content')
// Under the lock card the articles the website already has stay to open, read and copy (DashArticlesKept): for an
// account without AI Content, and on a website AI Content does not work on. A person with no seat in AI Content
// sees the lock card alone, as before.
const planCover = usePlanCover()
const kept = computed(() => !!lock.value && planCover.whyNot('content') !== 'seat')
const { latest } = useSiteScan({ off: !!lock.value })
const canEdit = computed(() => can('content.publish'))
// Autopilot belongs to each website. While it is paused, the hourly job leaves this website alone: nothing is
// planned, written or published by itself, so the page must not say that Autopilot will do it.
const site = computed(() => sites.value.find(s => s.domain === selected.value) ?? null)
const autopilotOn = computed(() => site.value?.autopilot !== false)

// ---------- Dates (the calendar works in the browser's own days) ----------
const pad = (n: number) => String(n).padStart(2, '0')
const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
const today = ymd(new Date())
const month = ref(today.slice(0, 7))
const monthLabel = computed(() => new Date(`${month.value}-01T00:00:00`).toLocaleDateString(uiTag(), { month: 'long', year: 'numeric' }))
function shiftMonth(by: number) {
  const [y, m] = month.value.split('-').map(Number) as [number, number]
  const d = new Date(y, m - 1 + by, 1)
  month.value = `${d.getFullYear()}-${pad(d.getMonth() + 1)}`
}
const isThisMonth = computed(() => month.value === today.slice(0, 7))

// ---------- The month ----------
const request = useRequestFetch()
const { data, status, error: loadError, refresh: refreshMonth } = useAsyncData(
  'article-month',
  () => selected.value && !lock.value ? request<ArticleMonth>('/api/articles', { query: { domain: selected.value, month: month.value } }) : Promise.resolve(null),
  { watch: [selected, month], default: () => null }
)
// The article index below the calendar lists the same articles, so it reloads together with the month.
const articleList = ref<{ refresh: () => Promise<void> } | null>(null)
async function refresh() {
  await refreshMonth()
  await articleList.value?.refresh()
}
const articles = computed(() => data.value?.articles ?? [])
const byDay = computed(() => Map.groupBy(articles.value, a => a.plannedFor))
const count = (...s: ArticleStatus[]) => articles.value.filter(a => s.includes(a.status)).length
const full = computed(() => !!data.value && data.value.used >= data.value.quota)
/** "+ 2 extra article credits, used after the plan": what the credits bought on top of the plan are spent on. */
const creditsNote = computed(() => {
  const count = data.value?.creditsLeft ?? 0
  if (full.value) return count === 1 ? tx('+ {count} extra article credit: the next article you add uses one', { count }) : tx('+ {count} extra article credits: the next article you add uses one', { count })
  return count === 1 ? tx('+ {count} extra article credit, used after the plan', { count }) : tx('+ {count} extra article credits, used after the plan', { count })
})
const creditOpen = ref(false)

const weeks = computed(() => {
  const [y, m] = month.value.split('-').map(Number) as [number, number]
  const first = new Date(y, m - 1, 1)
  const start = new Date(y, m - 1, 1 - ((first.getDay() + 6) % 7))
  const cells: { date: string; day: number; inMonth: boolean }[] = []
  for (let d = new Date(start); cells.length < 42; d.setDate(d.getDate() + 1)) {
    cells.push({ date: ymd(d), day: d.getDate(), inMonth: d.getMonth() === m - 1 })
  }
  const rows = Array.from({ length: 6 }, (_, i) => cells.slice(i * 7, i * 7 + 7))
  return rows.filter(r => r.some(c => c.inMonth))
})
const weekdays = [phrase('Mon'), phrase('Tue'), phrase('Wed'), phrase('Thu'), phrase('Fri'), phrase('Sat'), phrase('Sun')]

// Keep the calendar fresh while something is being written or published.
let timer: ReturnType<typeof setTimeout> | undefined
watch(articles, (list) => {
  clearTimeout(timer)
  if (list.some(a => a.status === 'writing' || a.status === 'publishing')) timer = setTimeout(() => refresh(), 5000)
})
onBeforeUnmount(() => clearTimeout(timer))

const openArticle = (id: string) => navigateTo(`/app/content/${id}`)

// ---------- Drag an article to another day ----------
// To any day from today on that has room (two articles a day), also in the next or previous month, and only while it isn't live or being worked on.
const MAX_PER_DAY = 2
const movable = (a: Article) => canEdit.value && ['planned', 'draft', 'failed'].includes(a.status)
const dragging = ref<Article | null>(null)
const overDay = ref('')
const moveError = ref('')
const canDrop = (c: { date: string; inMonth: boolean }) =>
  !!dragging.value && c.date >= today && c.date !== dragging.value.plannedFor && (byDay.value.get(c.date)?.length ?? 0) < MAX_PER_DAY
function onDragStart(e: DragEvent, a: Article) {
  dragging.value = a
  moveError.value = ''
  e.dataTransfer?.setData('text/plain', a.id)
  if (e.dataTransfer) e.dataTransfer.effectAllowed = 'move'
}
function onDragEnd() {
  dragging.value = null
  overDay.value = ''
}
function onDragOver(e: DragEvent, c: { date: string; inMonth: boolean }) {
  // Not calling preventDefault leaves the browser's "can't drop here" cursor on a full or past day.
  if (!canDrop(c)) return
  e.preventDefault()
  if (e.dataTransfer) e.dataTransfer.dropEffect = 'move'
  overDay.value = c.date
}
async function onDrop(c: { date: string; inMonth: boolean }) {
  const a = dragging.value
  const allowed = canDrop(c)
  onDragEnd()
  if (!a || !allowed || !data.value) return
  const from = a.plannedFor
  // Move it on screen straight away; put it back if the server says no.
  data.value = { ...data.value, articles: data.value.articles.map(x => (x.id === a.id ? { ...x, plannedFor: c.date } : x)) }
  try {
    await $fetch(`/api/articles/${a.id}/move`, { method: 'POST', body: { plannedFor: c.date } })
    // Moved into another month: it leaves this calendar page, and the monthly count changes.
    if (c.date.slice(0, 7) !== month.value) await refresh()
    else await articleList.value?.refresh()
  } catch (err) {
    moveError.value = apiErrorMessage(err)
    if (data.value) data.value = { ...data.value, articles: data.value.articles.map(x => (x.id === a.id ? { ...x, plannedFor: from } : x)) }
  }
}

// ---------- What the AI knows: the website's profile and the owner's goals ----------
const { data: setup, refresh: refreshSetup } = useAsyncData(
  'content-setup',
  () => selected.value && !lock.value ? request<ContentSetup>('/api/content-setup', { query: { domain: selected.value } }) : Promise.resolve(null),
  { watch: [selected], default: () => null }
)
const hasBrief = computed(() => !!setup.value?.brief)

// ---------- A website without SEO & GEO Scan: the content reading ----------
// Such a website has no full scan to write from: the server reads it for the writer instead, the first time this
// page (or Home) is opened for it (see server/services/content/reading.ts). `reading` says where that stands, and
// every part of the page follows it: grey while the website is being read, red when the reading failed, and the
// page as usual once it is there. It is null for every website that works from its full scans (every website of an
// account on a plan sold before the separate plans), and there nothing on this page changes.
const contentReading = useContentReading()
const reading = computed(() => contentReading.stateOf(data.value?.reading))
// While the website is being read the page looks again by itself, so the keywords, Brand DNA and the writer open
// up without a reload. `clock` moves with each look, for the wait below.
const clock = ref(Date.now())
/**
 * Brand DNA is written at the end of a first reading, a little after the reading counts as done. Until it is
 * there (or that time is over), Brand DNA waits for it instead of asking for one of its own.
 */
const brandComing = computed(() => {
  const r = reading.value
  return r?.status === 'ready' && !!setup.value && !setup.value.profile && !!r.readAt && clock.value - new Date(r.readAt).getTime() < READING_BRAND_WAIT_MS
})
let readingTimer: ReturnType<typeof setTimeout> | undefined
function followReading() {
  clearTimeout(readingTimer)
  if (reading.value?.status !== 'reading' && !brandComing.value) return
  readingTimer = setTimeout(async () => {
    try {
      await Promise.all([refreshMonth(), refreshSetup(), refreshNuxtData('content-keywords')])
      // What the server says now is newer than the answer to "Try again".
      contentReading.forget()
    } catch { /* The next look tries again. */ }
    clock.value = Date.now()
    followReading()
  }, READING_LOOK_AGAIN_MS)
}
onMounted(() => watch([() => reading.value?.status, brandComing, selected], followReading, { immediate: true }))
onBeforeUnmount(() => clearTimeout(readingTimer))
// ---------- Free trial: a few articles (1 picture each), a few topic ideas ----------
const trial = computed(() => data.value?.trial ?? null)
/** On a paid plan: the only case in which Autopilot works (a trial can write too, but only when asked). */
const paid = computed(() => !!data.value?.canWrite && !data.value.trial)
const ideasLeft = computed(() => trial.value ? trial.value.ideasLeft : null)
const trialArticlesLeft = computed(() => trial.value ? Math.max(0, trial.value.articleLimit - trial.value.articlesUsed) : 0)
// With the free articles all used, "Write it now" becomes Subscribe; paying reloads the month so the writer opens up.
const trialOut = computed(() => !!trial.value && trialArticlesLeft.value === 0)
const sub = useSubscribeNow()

// ---------- What is left of the buttons that ask the AI ----------
// One count per account for each button, shared by every page, website and team member (see ACTION_LIMITS). The
// server refuses a press that is over it; here each button shows what is left and is switched off at zero.
const allowances = useAllowances()
// "Write it now" takes one of the articles the plan writes this month, whatever date the article gets. When the
// month is written out, an extra article credit pays for it instead.
const ideasOut = computed(() => allowances.usedUp('topic_ideas'))
const writesLeft = computed(() => trial.value ? null : allowances.left('article_write'))

// ---------- What pays for a new article on the chosen date ----------
// The server decides in two steps (see createArticle), and the page works out the same answer before anything is
// sent, so an extra article credit is never spent without a word:
//   1. The month of the chosen date. When it already has all the plan's articles (planned topics count too, which
//      is normal once Autopilot has planned the month), an extra credit pays for the article, or it is refused.
//      This goes for "Add to calendar" as well as "Write it now".
//   2. "Write it now" only: the articles written this month. When the plan's are all written, the same.
// The calendar's numbers are for the month on screen. For a date in another month, that month's numbers are read
// from the same route. (`writer` is the form, further down.)
const dateMonth = computed(() => writer.plannedFor.slice(0, 7))
type MonthUse = Pick<ArticleMonth, 'month' | 'used' | 'quota' | 'creditsLeft' | 'canBuyCredits' | 'canSpendCredits'>
const otherMonth = ref<(MonthUse & { domain: string }) | null>(null)
async function loadDateMonth() {
  const domain = selected.value
  const wanted = dateMonth.value
  if (!domain || lock.value || !/^\d{4}-\d{2}$/.test(wanted) || data.value?.month === wanted) return
  const got = await $fetch<ArticleMonth>('/api/articles', { query: { domain, month: wanted } })
  // An answer that arrives after the date or the website changed again is dropped.
  if (selected.value !== domain || dateMonth.value !== wanted) return
  otherMonth.value = { domain, month: wanted, used: got.used, quota: got.quota, creditsLeft: got.creditsLeft, canBuyCredits: got.canBuyCredits, canSpendCredits: got.canSpendCredits }
}
// Read again when the date moves to another month, and when the count of the month on screen changes (an article
// was added, moved or deleted, which may have changed the other month too). If it fails, pressing a button tries again.
onMounted(() => watch([selected, dateMonth, () => data.value?.month, () => data.value?.used], (now, before) => {
  // Turning the calendar's pages changes nothing in the month of the chosen date: what was read is kept.
  const other = otherMonth.value
  const have = !!other && other.domain === now[0] && other.month === now[1]
  if (have && now[2] !== before?.[2]) return
  loadDateMonth().catch(() => {})
}, { immediate: true }))
/** The numbers of the month the chosen date is in. Null while they are not known. */
const dateUse = computed<MonthUse | null>(() => {
  if (data.value?.month === dateMonth.value) return data.value
  const other = otherMonth.value
  return other && other.domain === selected.value && other.month === dateMonth.value ? other : null
})
// A trial has its own few articles and no monthly number, so no month is ever full for it.
const dateMonthFull = computed(() => !trial.value && !!dateUse.value && dateUse.value.used >= dateUse.value.quota)
/** Extra article credits that can be spent now. The calendar's number when it is there: it is read again after a credit is bought. */
const creditsLeft = computed(() => {
  const from = data.value ?? dateUse.value
  return from?.canSpendCredits ? from.creditsLeft : 0
})
const creditOrNone = computed<'credit' | 'none'>(() => creditsLeft.value > 0 ? 'credit' : 'none')
/** plan: the plan pays. credit: an extra article credit is spent, after a confirmation. none: the server would refuse, so the button is off. */
const addPays = computed<'plan' | 'credit' | 'none'>(() => dateMonthFull.value ? creditOrNone.value : 'plan')
const writeNowPays = computed<'plan' | 'credit' | 'none'>(() => dateMonthFull.value || writesLeft.value === 0 ? creditOrNone.value : 'plan')
/** "January 2027: your plan's articles are all taken." */
const dateMonthTaken = () => tx('{month}: your plan\'s articles are all taken.', { month: new Date(`${dateMonth.value}-01T00:00:00`).toLocaleDateString(uiTag(), { month: 'long', year: 'numeric' }) })
const addUsesCredit = () => creditsLeft.value === 1
  ? tx('Adding this article uses 1 of your {credits} extra article credit.', { credits: creditsLeft.value })
  : tx('Adding this article uses 1 of your {credits} extra article credits.', { credits: creditsLeft.value })
const writeNowHint = computed(() => {
  // Not known yet (the month of the chosen date is still being read): nothing is said rather than something wrong.
  if (!dateUse.value) return ''
  if (dateMonthFull.value) {
    if (creditOrNone.value === 'credit') return `${dateMonthTaken()} ${addUsesCredit()}`
    // The words the server would refuse with.
    // An account sold in separate plans is told which of them the articles come with: "AI Content Growth".
    const full = { name: heldPlanName(account.value, 'content'), quota: dateUse.value.quota }
    return dateUse.value.canBuyCredits
      ? tx('Your {name} plan includes {quota} articles a month, and that month is full. Delete an article that is not written yet, or pick a date in another month. Or buy an extra article credit to add this one.', full)
      : tx('Your {name} plan includes {quota} articles a month, and that month is full. Delete an article that is not written yet, or pick a date in another month.', full)
  }
  const limit = allowances.usage.value?.actions.article_write.limit
  // Each hint is two or three sentences one after the other; the last one says what "Add to calendar" does instead.
  const writesLater = autopilotOn.value
    ? tx('"Add to calendar" lets Autopilot write it two days before the date.')
    : tx('"Add to calendar" keeps the topic on your calendar. Autopilot is paused for this website, so it is written when you open it and press "Write it now".')
  const keepsTopic = tx('"Add to calendar" keeps the topic for a later month.')
  if (writesLeft.value === null || !limit) return `${tx('Each article counts towards this month\'s allowance.')} ${writesLater}`
  if (writeNowPays.value === 'plan') return `${tx('"Write it now" uses 1 of the {limit} articles your plan writes a month: {left} left this month.', { limit, left: writesLeft.value })} ${writesLater}`
  const credits = creditsLeft.value
  if (writeNowPays.value === 'credit') {
    const uses = credits === 1
      ? tx('"Write it now" uses 1 of your {credits} extra article credit.', { credits })
      : tx('"Write it now" uses 1 of your {credits} extra article credits.', { credits })
    return `${tx('Your plan\'s {limit} articles for this month are all written.', { limit })} ${uses} ${keepsTopic}`
  }
  return `${allowances.usedUpText('article_write')} ${keepsTopic}`
})
/** Asked before a press that spends an extra article credit, the same way the article page asks (see write in content/[id].vue). */
function creditQuestion(): string {
  if (dateMonthFull.value) return `${dateMonthTaken()} ${addUsesCredit()} ${tx('Go on?')}`
  const uses = creditsLeft.value === 1
    ? tx('Writing this one now uses 1 of your {credits} extra article credit.', { credits: creditsLeft.value })
    : tx('Writing this one now uses 1 of your {credits} extra article credits.', { credits: creditsLeft.value })
  return `${tx('Your plan\'s articles for this month are all written.')} ${uses} ${tx('Go on?')}`
}

// ---------- Keywords picked in the keyword section; the writer and the planner use them first ----------
const pickedKeywords = ref<string[]>([])
/**
 * "Add to calendar" in the keyword section put topics on the calendar, on the schedule chosen in its step. They can
 * start in a later month (this one is full or over), so the calendar goes to the month of the first of them.
 */
async function onKeywordsAdded(added: Article[]) {
  const first = added.map(a => a.plannedFor).sort()[0]
  if (first && first.slice(0, 7) !== month.value) {
    month.value = first.slice(0, 7)
    await articleList.value?.refresh()
  } else {
    await refresh()
  }
}

// ---------- Plan my month: this website's part of the plan's articles ----------
// The plan's articles are shared by all the account's websites. Each website keeps its own number and schedule, so
// one website cannot take the whole month. "Plan my month" opens the step that asks for them (DashArticleShareDialog),
// and the server then plans no more than this website's number (see shared/utils/articleShare.ts).
const share = computed(() => data.value?.share ?? null)
const manySites = computed(() => (account.value?.siteLimit ?? 1) > 1)
/**
 * Topics this website can still get this month: its own number less what it has, and never more than the plan has
 * free. The plan's own number (`effective + others`), as the server plans with: on a testing account `data.quota`
 * has no limit, but planning still stops at what the plan includes.
 */
const siteLeft = computed(() => {
  const s = share.value
  return data.value && s ? Math.max(0, Math.min(s.effective - s.taken, s.effective + s.others - data.value.used)) : 0
})
/** What Autopilot does once the Brand DNA is saved, with this website's number of articles when it has one. */
const startsPlanning = computed(() => {
  // Paused: saving the Brand DNA starts nothing by itself, so nothing is promised.
  if (!autopilotOn.value) return ''
  const count = siteLeft.value
  if (!count) return tx('Autopilot starts planning this website\'s articles as soon as you save it.')
  return count === 1
    ? tx('Autopilot starts planning this website\'s {count} article as soon as you save it.', { count })
    : tx('Autopilot starts planning this website\'s {count} articles as soon as you save it.', { count })
})
const shareNote = computed(() => {
  const s = share.value
  if (!s) return ''
  if (s.chosen !== null) return tx('You chose {count} a month for this website, {schedule}.', { count: s.effective, schedule: scheduleText(s.schedule, tx) })
  if (s.effective) return tx('No number chosen yet, so it gets an equal part of what your websites have not taken: {count} a month, {schedule}.', { count: s.effective, schedule: scheduleText(s.schedule, tx) })
  return tx('No number chosen yet, so nothing is set aside for this website.')
})
const shareOpen = ref(false)

// ---------- New articles: wait for approval, or publish on their date ----------
// The website's own choice (also in Settings, under Websites). Every website starts on "wait for my approval" (see
// addSite in sites.service.ts). An article is only published by itself when Autopilot is on for the website, this
// says "publish on their date" and a blog is connected (see runArticleAutopilot): the note names what is missing.
const publishBusy = ref(false)
const publishError = ref('')
async function setAutoPublish(e: Event) {
  const box = e.target as HTMLSelectElement
  const s = site.value
  if (!s || publishBusy.value) return
  publishBusy.value = true
  publishError.value = ''
  try {
    await updateSite(s.id, { autoPublish: box.value === 'auto' })
  } catch (err) {
    publishError.value = apiErrorMessage(err)
    // The box goes back to what is saved.
    box.value = s.autoPublish ? 'auto' : 'approve'
  } finally {
    publishBusy.value = false
  }
}
/**
 * Cafe24 only (BlogConnection.needs): the blog is connected, but nothing can be published on it until the board for
 * the articles is chosen, or the connection is approved again. What is missing, in the words of the Integrations
 * page, and what the link that leads there says. Null: nothing is missing.
 */
const blogProblem = computed(() => {
  const needs = data.value?.connection?.needs
  if (needs === 'reconnect') return { title: tx('Cafe24 stopped accepting this connection.'), text: tx('Articles cannot be published to your shop until you approve PostingExpress in Cafe24 again. Your board stays chosen.'), link: tx('Connect again') }
  if (needs === 'board') return { title: tx('The board your articles go in has not been chosen yet.'), text: tx('Articles cannot be published on Cafe24 until you choose it.'), link: tx('Choose the board') }
  return null
})
/**
 * Autopilot publishes a draft on its date and for this many days after it; an older draft waits for the person.
 * The same number as AUTOPILOT_PUBLISH_LATE_DAYS in server/services/articles.service.ts: keep them the same.
 */
const AUTO_PUBLISH_LATE_DAYS = 3
/** `link`: where the amber note sends the person, and what the link says. */
const publishNote = computed<{ text: string; warn: boolean; link?: { to: string; label: string } }>(() => {
  const blog = data.value?.connection?.platform
  if (!autopilotOn.value) return { text: tx('Autopilot is paused for this website, so nothing is published by itself, whatever is chosen here.'), warn: false }
  if (site.value?.autoPublish) {
    if (!blog) return { text: tx('Nothing can be published by itself yet: no blog is connected.'), warn: true, link: { to: '/app/apps', label: tx('Connect my blog') } }
    // Connected, but the blog cannot take an article yet: no promise that articles go out on their date.
    if (blogProblem.value) return { text: `${blogProblem.value.title} ${blogProblem.value.text}`, warn: true, link: { to: '/app/apps#blog', label: blogProblem.value.link } }
    // Two sentences one after the other: what happens on the date, then what happens to drafts whose date has passed.
    const onDate = tx('Autopilot publishes each article on {platform} on its date, with no approval needed.', { platform: BLOG_PLATFORM_NAMES[blog] })
    return { text: `${onDate} ${tx('Drafts whose date passed in the last {days} days are published too. Older drafts wait for you to press Publish.', { days: AUTO_PUBLISH_LATE_DAYS })}`, warn: false }
  }
  // Three sentences one after the other. The schedule is a choice, not a condition: with none, the days are spread evenly.
  const start = tx('A new website starts on "wait for my approval": Autopilot writes each article and you press Publish.')
  const full = blog ? tx('For full Autopilot, choose "publish on their date".') : tx('For full Autopilot, connect your blog and choose "publish on their date".')
  return { text: `${start} ${full} ${tx('"Change" sets the days; with no days chosen, articles are spread evenly over the month.')}`, warn: false }
})

const planMessage = ref('')
watch(selected, () => { planMessage.value = '' })
async function onShareSaved() {
  await refreshMonth()
  const s = share.value
  if (!s) { planMessage.value = ''; return }
  const said = { site: selected.value, count: s.effective, schedule: scheduleText(s.schedule, tx) }
  planMessage.value = s.effective === 1 ? tx('Saved. {site} gets {count} article a month, {schedule}.', said) : tx('Saved. {site} gets {count} articles a month, {schedule}.', said)
}
async function onPlanned(added: number) {
  if (added) pickedKeywords.value = []
  // The step plans the month that is running, so the calendar goes there to show the new topics.
  if (isThisMonth.value) await refresh()
  else {
    month.value = today.slice(0, 7)
    await articleList.value?.refresh()
  }
  planMessage.value = added
    ? `${added === 1 ? tx('Added {count} topic to your calendar.', { count: added }) : tx('Added {count} topics to your calendar.', { count: added })} ${autopilotOn.value ? tx('Autopilot writes each one about two days before its date.') : tx('Autopilot is paused for this website, so open each one and press "Write it now".')}`
    : tx('This website already has its articles for this month.')
}

// ---------- AI writer ----------
const tomorrow = (() => { const d = new Date(); d.setDate(d.getDate() + 1); return ymd(d) })()
const writer = reactive({ topic: '', language: 'English', tone: 'Friendly' as (typeof ARTICLE_TONES)[number], plannedFor: tomorrow })
// What each tone is called in the Tone box. The writer itself is always sent the English name.
const toneLabel: Record<(typeof ARTICLE_TONES)[number], string> = { Friendly: phrase('Friendly'), Professional: phrase('Professional'), Playful: phrase('Playful'), Luxury: phrase('Luxury') }
// A picked idea brings its keyword and reason along, as long as its topic is still the one in the box.
const picked = ref<TopicIdea | null>(null)
const writing = ref<'' | 'now' | 'later'>('')
const writerError = ref('')
async function addArticle(writeNow: boolean) {
  writerError.value = ''
  if (writer.topic.trim().length < 3) { writerError.value = tx('Tell us what the article should be about.'); return }
  // What pays is known before the request goes out (see "What pays for a new article on the chosen date").
  if (!trial.value) {
    if (!dateUse.value) {
      // The month of the chosen date has not been read yet: read it now, and send nothing if that does not work.
      try { await loadDateMonth() } catch (err) { writerError.value = apiErrorMessage(err); return }
    }
    const pays = writeNow ? writeNowPays.value : addPays.value
    // The server would refuse: the hint under the buttons says why, and the button is off from here on.
    if (pays === 'none') return
    if (pays === 'credit' && !window.confirm(creditQuestion())) return
  }
  writing.value = writeNow ? 'now' : 'later'
  try {
    const idea = picked.value?.topic === writer.topic.trim() ? picked.value : null
    // Keywords picked above come first; a picked idea adds its own keyword.
    const keywords = [...new Set([...pickedKeywords.value, ...(idea ? [idea.keyword] : [])])].slice(0, 8)
    const a = await $fetch<Article>('/api/articles', {
      method: 'POST',
      body: { domain: selected.value, ...writer, topic: writer.topic.trim(), writeNow, ...(keywords.length ? { keywords } : {}), ...(idea ? { reason: idea.reason } : {}) }
    })
    writer.topic = ''
    picked.value = null
    pickedKeywords.value = []
    if (idea) ideas.value = ideas.value.filter(i => i !== idea)
    month.value = a.plannedFor.slice(0, 7)
    await refresh()
    if (writeNow) await openArticle(a.id)
  } catch (err) {
    writerError.value = apiErrorMessage(err)
  } finally {
    writing.value = ''
    if (writeNow) allowances.refresh()
  }
}
function pickDay(date: string) {
  if (!canEdit.value || date < today) return
  writer.plannedFor = date
  document.getElementById('write')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
}

// Start with Brand DNA or the same default the owner sees there.
watch([selected, () => selectedArticleLanguage(setup.value)], ([, language]) => { writer.language = language }, { immediate: true })

// ---------- Edit a coming topic without opening the article ----------
const quick = reactive({ open: false, id: '', topic: '', keyword: '', plannedFor: '', busy: false, error: '' })
const editable = (a: Article) => canEdit.value && (a.status === 'planned' || a.status === 'failed')
function openQuick(a: Article) {
  Object.assign(quick, { open: true, id: a.id, topic: a.topic, keyword: a.keywords[0] ?? '', plannedFor: a.plannedFor, busy: false, error: '' })
}
async function saveQuick() {
  quick.error = ''
  quick.busy = true
  try {
    await $fetch(`/api/articles/${quick.id}/topic`, { method: 'PATCH', body: { topic: quick.topic, keyword: quick.keyword, plannedFor: quick.plannedFor } })
    quick.open = false
    await refresh()
  } catch (err) {
    quick.error = apiErrorMessage(err)
  } finally {
    quick.busy = false
  }
}
const onQuickKey = (e: KeyboardEvent) => { if (e.key === 'Escape') quick.open = false }
onMounted(() => window.addEventListener('keydown', onQuickKey))
onBeforeUnmount(() => window.removeEventListener('keydown', onQuickKey))

// ---------- Topic ideas: AI combines the website and the goals ----------
const ideas = ref<TopicIdea[]>([])
const suggesting = ref(false)
const ideasError = ref('')
watch(selected, () => { ideas.value = []; ideasError.value = '' })
async function suggest() {
  suggesting.value = true
  ideasError.value = ''
  try {
    ideas.value = (await $fetch<{ topics: TopicIdea[] }>('/api/articles/suggest', { method: 'POST', body: { domain: selected.value, keywords: pickedKeywords.value } })).topics
  } catch (err) {
    ideasError.value = apiErrorMessage(err)
  } finally {
    // A trial has a few idea requests; the count on screen follows the server.
    if (data.value?.trial) refreshMonth()
    allowances.refresh()
    suggesting.value = false
  }
}
function useIdea(idea: TopicIdea) {
  writer.topic = idea.topic
  const language = articleLanguageName(idea.language)
  if (languages.some(l => l.english === language)) writer.language = language
  picked.value = idea
  document.getElementById('write')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
}

const platformName: Record<BlogPlatform, string> = { wordpress: 'WordPress', shopify: 'Shopify', wix: 'Wix', shopline: 'SHOPLINE', cafe24: 'Cafe24' }
</script>

<template>
  <div v-if="lock">
    <DashModuleLocked v-if="lock" :module="lock" hub="content" />
    <DashArticlesKept v-if="kept && selected" class="mt-6" :domain="selected" />
  </div>
  <div v-else>
    <DashPageHeader hub="content" :description="tx('Articles written in your voice and your customers\' language, ready for Google and AI, then posted to your blog.')">
      <template #actions>
        <a href="#calendar" class="inline-flex h-10 items-center gap-1.5 rounded-full border border-border bg-white px-4 text-sm font-bold hover:bg-muted"><AppIcon name="calendar" class="h-4 w-4" />{{ tx('Calendar') }}</a>
      </template>
    </DashPageHeader>

    <DashContentSteps v-if="data && setup" class="mb-6" :domain="selected" :scanned="data.hasAnalysis" :blog="data.connection?.platform ?? null" :blog-needs="data.connection?.needs ?? null" :brief-saved="hasBrief" :paid="paid" :reading="reading" :can-edit="canEdit" />

    <!-- A website that is read for the writer (`reading`) has its pages once the reading is there, and its Brand DNA a little after. -->
    <DashBrandDna v-if="setup" v-model="setup" class="mb-6" :domain="selected" :can-edit="canEdit" :scanned="reading ? reading.status === 'ready' && !brandComing : !!latest" :reading="reading" />

    <DashContentKeywords v-model="pickedKeywords" class="mb-6" :domain="selected" :can-edit="canEdit" :can-write="data?.canWrite !== false && !trial" :reading="reading" @added="onKeywordsAdded" @change-number="shareOpen = true" />

    <DashCard id="write" class="mb-6" :title="tx('Write an article')" :subtitle="trial ? tx('Type a topic, or pick one of the ideas. Your free trial includes {articles} articles, each with {pictures} picture.', { articles: trial.articleLimit, pictures: trial.imageLimit }) : autopilotOn ? tx('Type a topic, or pick one of the ideas. Autopilot also plans the month for you from your Brand DNA and keywords.') : tx('Type a topic, or pick one of the ideas. Autopilot is paused for this website, so nothing is planned by itself.')">
      <p v-if="trial" class="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-violet-200 bg-secondary px-4 py-3 text-sm">
        <PageText v-if="!trialOut" tag="span" bold="" :text="tx('**Try the writer free.** Your trial includes **{articles} AI articles**, each with **{pictures} AI picture**. Edit them, copy them, or publish them to your connected blog. Paying adds monthly articles and more pictures.', { articles: trial.articleLimit, pictures: trial.imageLimit })" />
        <span v-else><PageText bold="" :text="tx('**You\'ve used all {count} trial articles.** They\'re on your calendar below: edit them, copy them or publish them. Subscribe to get articles written for you every month.', { count: trial.articleLimit })" /><template v-if="!sub.allowed.value">{{ ' ' }}{{ tx('Ask the account owner to subscribe.') }}</template></span>
        <NuxtLink v-if="can('billing.plan')" to="/app/billing" class="shrink-0 font-bold text-primary underline">{{ tx('See plans') }}</NuxtLink>
      </p>
      <div>
        <div class="grid gap-5 lg:grid-cols-5">
          <form class="space-y-3 lg:col-span-3" novalidate @submit.prevent="addArticle(true)">
            <label class="block">
              <span class="text-xs font-bold">{{ tx('Topic') }}</span>
              <textarea v-model="writer.topic" rows="2" maxlength="300" :placeholder="tx('e.g. How to choose the right size of baby stroller')" :disabled="!canEdit" class="mt-1 w-full resize-none rounded-xl border border-border bg-white p-3 text-sm outline-none focus:border-primary" />
            </label>
            <p v-if="pickedKeywords.length" class="flex flex-wrap items-center gap-1.5 text-xs"><b>{{ tx('Keywords for this article:') }}</b><span v-for="k in pickedKeywords" :key="k" class="rounded-full bg-secondary px-2.5 py-1 font-bold text-primary">{{ k }}</span></p>
            <p v-if="picked && picked.topic === writer.topic.trim()" class="flex items-start gap-1.5 text-xs text-muted-foreground"><AppIcon name="sparkle" class="mt-px h-3.5 w-3.5 shrink-0 text-primary" />{{ picked.reason }}</p>
            <div class="grid gap-3 sm:grid-cols-3">
              <label class="block">
                <span class="text-xs font-bold">{{ tx('Language') }}</span>
                <select v-model="writer.language" :disabled="!canEdit" class="mt-1 h-10 w-full rounded-xl border border-border bg-white px-3 text-sm outline-none">
                  <option v-for="l in languages" :key="l.code" :value="l.english">{{ l.native }}</option>
                </select>
              </label>
              <label class="block">
                <span class="text-xs font-bold">{{ tx('Tone') }}</span>
                <select v-model="writer.tone" :disabled="!canEdit" class="mt-1 h-10 w-full rounded-xl border border-border bg-white px-3 text-sm outline-none">
                  <option v-for="t in ARTICLE_TONES" :key="t" :value="t">{{ tx(toneLabel[t]) }}</option>
                </select>
              </label>
              <label class="block">
                <span class="text-xs font-bold">{{ tx('Date on the calendar') }}</span>
                <input v-model="writer.plannedFor" type="date" :min="today" :disabled="!canEdit" class="mt-1 h-10 w-full rounded-xl border border-border bg-white px-3 text-sm outline-none focus:border-primary">
              </label>
            </div>
            <p v-if="writerError || sub.error.value" role="alert" class="rounded-xl bg-rose-50 px-3.5 py-2.5 text-sm font-semibold text-rose-600">{{ writerError || sub.error.value }}</p>
            <div v-if="canEdit" class="flex flex-wrap gap-2">
              <button v-if="trialOut && sub.allowed.value" type="button" :disabled="sub.busy.value" class="inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-full bg-primary px-5 text-sm font-bold text-white shadow-pop hover:brightness-110 disabled:opacity-60" @click="sub.subscribe(refresh)">
                <span v-if="sub.busy.value" class="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" /><AppIcon v-else name="card" class="h-4 w-4" />
                {{ sub.busy.value ? tx('Subscribing…') : tx('Subscribe to write more') }}
              </button>
              <button v-else type="submit" :disabled="!!writing || data?.canWrite === false || writeNowPays === 'none'" class="inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-full bg-primary px-5 text-sm font-bold text-white shadow-pop hover:brightness-110 disabled:opacity-60">
                <span v-if="writing === 'now'" class="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" /><AppIcon v-else name="sparkle" class="h-4 w-4" />
                {{ tx('Write it now') }}
              </button>
              <button v-if="!trial" type="button" :disabled="!!writing || data?.canWrite === false || addPays === 'none'" class="inline-flex h-10 items-center justify-center gap-2 rounded-full border border-border bg-white px-5 text-sm font-bold hover:bg-muted disabled:opacity-60" @click="addArticle(false)">
                <span v-if="writing === 'later'" class="h-4 w-4 animate-spin rounded-full border-2 border-zinc-300 border-t-zinc-700" /><AppIcon v-else name="calendar" class="h-4 w-4" />
                {{ tx('Add to calendar') }}
              </button>
            </div>
            <p v-else class="text-sm font-semibold text-muted-foreground">{{ tx('Ask the account owner to let you write articles.') }}</p>
            <p v-if="trial && !trialOut" class="text-xs text-muted-foreground">{{ tx('It takes a few minutes to write. Your free trial writes {limit} articles and you have {left} left, so choose topics you\'d really publish.', { limit: trial.articleLimit, left: trialArticlesLeft }) }}</p>
            <p v-else-if="!trial" class="text-xs" :class="writeNowPays === 'plan' ? 'text-muted-foreground' : 'font-semibold text-amber-800'">{{ writeNowHint }}</p>
          </form>

          <div id="topics" class="scroll-mt-24 lg:col-span-2">
            <div class="flex items-center justify-between gap-2">
              <p class="text-xs font-bold">{{ tx('Topic ideas') }}</p>
              <button v-if="canEdit && ideas.length && ideasLeft !== 0" type="button" :disabled="suggesting || ideasOut" :title="ideasOut ? allowances.usedUpText('topic_ideas') : allowances.leftText('topic_ideas')" class="inline-flex h-7 items-center gap-1.5 rounded-full border border-border bg-white px-2.5 text-[11px] font-bold hover:bg-muted disabled:opacity-60" @click="suggest">
                <AppIcon name="refresh" class="h-3 w-3" :class="suggesting && 'animate-spin'" />{{ tx('More ideas') }}
              </button>
            </div>
            <p v-if="canEdit && ideas.length && !trial && allowances.leftText('topic_ideas')" class="mt-1 text-right text-[11px] text-muted-foreground">{{ tx('"Suggest topics": {left}', { left: allowances.leftText('topic_ideas') }) }}</p>
            <p v-if="ideasError" role="alert" class="mt-2 rounded-xl bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-600">{{ ideasError }}</p>
            <ul v-if="ideas.length" class="mt-2 max-h-80 space-y-2 overflow-y-auto pr-1">
              <li v-for="t in ideas" :key="t.topic">
                <button type="button" :disabled="!canEdit" class="w-full rounded-xl border p-2.5 text-left transition hover:border-primary/50 hover:bg-secondary/40" :class="picked?.topic === t.topic && writer.topic.trim() === t.topic ? 'border-primary bg-secondary/40' : 'border-border'" @click="useIdea(t)">
                  <p class="text-sm font-bold">{{ t.topic }}</p>
                  <p class="mt-0.5 text-xs text-muted-foreground">{{ t.reason }}</p>
                  <p class="mt-1 text-[11px] font-semibold text-muted-foreground">{{ tx(articleLanguageName(t.language)) }} · {{ tx('targets "{keyword}"', { keyword: t.keyword }) }}</p>
                </button>
              </li>
            </ul>
            <div v-else class="mt-2 rounded-xl bg-muted/40 px-4 py-5 text-center text-sm text-muted-foreground">
              <template v-if="!hasBrief">{{ tx('Save your Brand DNA above and we\'ll suggest topics that fit it.') }}</template>
              <template v-else-if="ideasLeft === 0">{{ tx('You\'ve used the topic ideas in your free trial. Type your own topic, or subscribe for more ideas.') }}</template>
              <template v-else-if="ideasOut">{{ allowances.usedUpText('topic_ideas') }} {{ tx('You can still type your own topic.') }}</template>
              <template v-else-if="canEdit && data?.canWrite !== false">
                <p>{{ tx('Six ideas based on what you sell and your goals.') }}<template v-if="ideasLeft !== null">{{ ' ' }}{{ ideasLeft === 1 ? tx('Your trial includes {count} more request.', { count: ideasLeft }) : tx('Your trial includes {count} more requests.', { count: ideasLeft }) }}</template><template v-else-if="allowances.leftText('topic_ideas')">{{ tx('{left}.', { left: allowances.leftText('topic_ideas') }) }}</template></p>
                <button type="button" :disabled="suggesting" class="mt-3 inline-flex h-9 items-center gap-1.5 rounded-full bg-primary px-4 text-xs font-bold text-white shadow-pop hover:brightness-110 disabled:opacity-60" @click="suggest">
                  <span v-if="suggesting" class="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white/40 border-t-white" /><AppIcon v-else name="sparkle" class="h-3.5 w-3.5" />
                  {{ suggesting ? tx('Thinking…') : tx('Suggest topics') }}
                </button>
              </template>
              <template v-else>{{ data?.reason || tx('Topic ideas are part of paid plans.') }}</template>
            </div>
          </div>
        </div>
      </div>
    </DashCard>

    <DashCard id="calendar" :title="tx('Article calendar')" :subtitle="tx('What Autopilot plans, writes and publishes for {site}. Press an article to read and edit it.', { site: selected })">
      <template #action>
        <div class="flex items-center gap-1">
          <button type="button" class="grid h-9 w-9 place-items-center rounded-full border border-border bg-white hover:bg-muted" :aria-label="tx('Previous month')" @click="shiftMonth(-1)"><AppIcon name="chevron" class="h-4 w-4 rotate-90" /></button>
          <p class="w-36 text-center text-sm font-extrabold">{{ monthLabel }}</p>
          <button type="button" class="grid h-9 w-9 place-items-center rounded-full border border-border bg-white hover:bg-muted" :aria-label="tx('Next month')" @click="shiftMonth(1)"><AppIcon name="chevron" class="h-4 w-4 -rotate-90" /></button>
        </div>
      </template>

      <p v-if="loadError" role="alert" class="rounded-xl bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-600">{{ apiErrorMessage(loadError) }}</p>

      <template v-else-if="data">
        <div class="grid gap-3" :class="share ? 'sm:grid-cols-2 xl:grid-cols-4' : 'lg:grid-cols-3'">
          <div v-if="trial" class="rounded-2xl border border-border bg-cream/50 p-4">
            <p class="text-xs font-bold text-muted-foreground">{{ tx('Free trial articles') }}</p>
            <p class="mt-1 text-2xl font-extrabold">{{ trial.articlesUsed }}<span class="text-base text-muted-foreground"> / {{ trial.articleLimit }}</span></p>
            <div class="mt-2 h-2 overflow-hidden rounded-full bg-muted"><div class="h-full rounded-full bg-primary transition-all" :style="{ width: `${Math.min(100, trial.articlesUsed / Math.max(1, trial.articleLimit) * 100)}%` }" /></div>
            <p class="mt-1.5 text-xs text-muted-foreground">{{ tx('Your trial includes {articles} articles, each with {pictures} picture. A plan writes articles for you every month.', { articles: trial.articleLimit, pictures: trial.imageLimit }) }}</p>
            <NuxtLink v-if="can('billing.plan')" to="/app/billing" class="mt-2 inline-flex items-center gap-1 text-xs font-bold text-primary hover:underline">{{ tx('See plans') }}</NuxtLink>
          </div>
          <div v-else class="rounded-2xl border border-border bg-cream/50 p-4">
            <p class="text-xs font-bold text-muted-foreground">{{ tx('Articles this month') }}</p>
            <p class="mt-1 text-2xl font-extrabold">{{ data.used }}<span class="text-base text-muted-foreground"> / {{ data.quota }}</span></p>
            <div class="mt-2 h-2 overflow-hidden rounded-full bg-muted"><div class="h-full rounded-full bg-primary transition-all" :style="{ width: `${Math.min(100, data.used / Math.max(1, data.quota) * 100)}%` }" /></div>
            <p class="mt-1.5 text-xs text-muted-foreground">{{ tx('Your {plan} plan includes {quota} a month, shared by all your websites.', { plan: heldPlanName(account, 'content'), quota: data.quota }) }}</p>
            <p v-if="data.creditsLeft" class="mt-1.5 text-xs font-semibold text-primary">{{ creditsNote }}</p>
            <button v-if="data.canBuyCredits && can('billing.credits')" type="button" class="mt-2 inline-flex items-center gap-1 text-xs font-bold text-primary hover:underline" @click="creditOpen = true">
              <AppIcon name="plus" class="h-3.5 w-3.5" />{{ tx('Buy extra articles') }}
            </button>
            <DashCreditDialog :open="creditOpen" kind="article" @close="creditOpen = false" @bought="refresh" />
          </div>
          <div v-if="share" class="rounded-2xl border border-border bg-cream/50 p-4">
            <p class="text-xs font-bold text-muted-foreground">{{ tx('Assigned to this website') }}</p>
            <p class="mt-1 text-2xl font-extrabold">{{ share.taken }}<span class="text-base text-muted-foreground"> / {{ share.effective }}</span></p>
            <div class="mt-2 h-2 overflow-hidden rounded-full bg-muted"><div class="h-full rounded-full bg-primary transition-all" :style="{ width: `${Math.min(100, share.taken / Math.max(1, share.effective) * 100)}%` }" /></div>
            <p class="mt-1.5 text-xs text-muted-foreground">{{ shareNote }}</p>
            <TextParts v-if="manySites" tag="p" class="mt-1.5 text-xs font-semibold" :text="tx('{count} left for your other websites {detail}', { count: share.others })">
              <template #detail><span class="font-normal text-muted-foreground">{{ tx('({assigned} assigned to them, {free} not assigned)', { assigned: share.assignedToOthers, free: share.unassigned }) }}</span></template>
            </TextParts>
            <button v-if="canEdit" type="button" class="mt-2 inline-flex items-center gap-1 text-xs font-bold text-primary hover:underline" @click="shareOpen = true">
              <AppIcon name="pen" class="h-3.5 w-3.5" />{{ tx('Change') }}
            </button>
            <!-- Whether a written article waits for Publish or goes live on its date: this website's own choice. -->
            <div v-if="site" id="publishing" class="mt-3 scroll-mt-24 border-t border-border/70 pt-3">
              <label class="flex flex-wrap items-center gap-x-2 gap-y-1.5 text-xs font-bold text-muted-foreground">
                {{ tx('New articles') }}
                <select class="h-8 max-w-full rounded-full border border-border bg-white px-2.5 text-xs font-bold text-foreground outline-none focus:border-primary disabled:opacity-60" :value="site.autoPublish ? 'auto' : 'approve'" :disabled="!can('autopilot.toggle') || publishBusy" @change="setAutoPublish">
                  <!-- `selected` is for the page as the server sends it: a box only follows `value` once the browser has taken over. -->
                  <option value="approve" :selected="!site.autoPublish">{{ tx('wait for my approval') }}</option>
                  <option value="auto" :selected="site.autoPublish">{{ tx('publish on their date') }}</option>
                </select>
              </label>
              <p class="mt-1.5 text-xs" :class="publishNote.warn ? 'font-semibold text-amber-800' : 'text-muted-foreground'">
                {{ publishNote.text }}
                <NuxtLink v-if="publishNote.link" :to="publishNote.link.to" class="font-bold underline">{{ publishNote.link.label }}</NuxtLink>
              </p>
              <p v-if="publishError" role="alert" class="mt-1.5 text-xs font-semibold text-rose-600">{{ publishError }}</p>
            </div>
          </div>
          <div class="rounded-2xl border border-border bg-cream/50 p-4">
            <p class="text-xs font-bold text-muted-foreground">{{ tx('On this calendar') }}</p>
            <ul class="mt-2 space-y-1 text-sm">
              <li class="flex items-center justify-between"><span class="flex items-center gap-2"><span class="h-2 w-2 rounded-full bg-emerald-500" />{{ tx('Published') }}</span><b>{{ count('published') }}</b></li>
              <li class="flex items-center justify-between"><span class="flex items-center gap-2"><span class="h-2 w-2 rounded-full bg-amber-500" />{{ tx('Ready to read') }}</span><b>{{ count('draft', 'writing', 'publishing') }}</b></li>
              <li class="flex items-center justify-between"><span class="flex items-center gap-2"><span class="h-2 w-2 rounded-full bg-sky-500" />{{ tx('Planned') }}</span><b>{{ count('planned') }}</b></li>
              <li v-if="count('failed')" class="flex items-center justify-between text-rose-700"><span class="flex items-center gap-2"><span class="h-2 w-2 rounded-full bg-rose-500" />{{ tx('Needs attention') }}</span><b>{{ count('failed') }}</b></li>
            </ul>
          </div>
          <div class="rounded-2xl border border-border bg-cream/50 p-4">
            <p class="text-xs font-bold text-muted-foreground">{{ tx('Your blog') }}</p>
            <!-- Connected, but nothing can be published on it yet (Cafe24 only): no green tick, and what is missing instead. -->
            <template v-if="data.connection && blogProblem">
              <p class="mt-1 flex items-start gap-1.5 text-sm font-bold text-amber-800"><AppIcon name="alert" class="mt-0.5 h-4 w-4 shrink-0" />{{ blogProblem.title }}</p>
              <p class="mt-0.5 text-xs font-semibold text-amber-800">{{ blogProblem.text }}</p>
              <p class="truncate text-xs text-muted-foreground">{{ data.connection.siteUrl }}</p>
            </template>
            <template v-else-if="data.connection">
              <p class="mt-1 flex items-center gap-1.5 text-sm font-bold"><AppIcon name="check" class="h-4 w-4 text-emerald-600" />{{ tx('{platform} connected', { platform: platformName[data.connection.platform] }) }}</p>
              <p class="truncate text-xs text-muted-foreground">{{ data.connection.siteUrl }}</p>
            </template>
            <template v-else>
              <p class="mt-1 text-sm font-bold">{{ tx('Not connected yet') }}</p>
              <p class="text-xs text-muted-foreground">{{ tx('Articles wait here until you connect your blog, or copy them in yourself.') }}</p>
            </template>
            <NuxtLink v-if="data.connection && blogProblem" to="/app/apps#blog" class="mt-2 inline-flex text-xs font-bold text-amber-800 underline">{{ blogProblem.link }}</NuxtLink>
            <NuxtLink v-else to="/app/apps" class="mt-2 inline-flex text-xs font-bold text-primary hover:underline">{{ data.connection ? tx('Manage') : tx('Connect my blog') }}</NuxtLink>
          </div>
        </div>

        <div v-if="!data.canWrite" class="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <p class="flex items-start gap-2"><AppIcon name="lock" class="mt-0.5 h-4 w-4 shrink-0" />{{ data.reason }}</p>
          <NuxtLink v-if="can('billing.plan')" to="/app/billing" class="shrink-0 font-bold underline">{{ tx('Plan & billing') }}</NuxtLink>
        </div>
        <!-- Without SEO & GEO Scan the website is read for the writer instead of scanned: where that reading stands. -->
        <DashContentReading v-else-if="reading && reading.status !== 'ready'" class="mt-4" :reading="reading" :can-edit="canEdit" />
        <div v-else-if="!data.hasAnalysis && !reading" class="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <p class="flex items-start gap-2"><AppIcon name="search" class="mt-0.5 h-4 w-4 shrink-0" />{{ tx('Run a full scan of {site} first.', { site: selected }) }} {{ tx('We write from what the scan finds on your website.') }}</p>
          <NuxtLink to="/app" class="shrink-0 font-bold underline">{{ tx('Go to Home') }}</NuxtLink>
        </div>
        <div v-else-if="trial && !hasBrief" class="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-primary/30 bg-secondary/60 px-4 py-3 text-sm">
          <p class="flex items-start gap-2"><AppIcon name="pen" class="mt-0.5 h-4 w-4 shrink-0 text-primary" />{{ tx('Confirm your Brand DNA above first, so your trial articles are about what you really sell.') }}</p>
          <a href="#brief" class="shrink-0 font-bold text-primary underline">{{ tx('Open Brand DNA') }}</a>
        </div>
        <!-- A trial has no monthly plan to fill, so none of the planning banners below apply. -->
        <template v-else-if="trial" />
        <div v-else-if="!hasBrief && isThisMonth && !full" class="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-primary/30 bg-secondary/60 px-4 py-3 text-sm">
          <p class="flex items-start gap-2"><AppIcon name="pen" class="mt-0.5 h-4 w-4 shrink-0 text-primary" />{{ tx('Confirm your Brand DNA above.') }} {{ startsPlanning }}</p>
          <a href="#brief" class="shrink-0 font-bold text-primary underline">{{ tx('Open Brand DNA') }}</a>
        </div>
        <div v-else-if="canEdit && isThisMonth && !full && share" class="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-secondary/60 px-4 py-3 text-sm">
          <p v-if="siteLeft">{{ siteLeft === 1 ? tx('{count} article left for this website this month.', { count: siteLeft }) : tx('{count} articles left for this website this month.', { count: siteLeft }) }} {{ autopilotOn ? tx('Autopilot plans them for you, or plan them now and see the topics.') : tx('Autopilot is paused for this website, so press "Plan my month" to plan them.') }}</p>
          <p v-else-if="!share.effective">{{ tx('No articles are set aside for this website. Choose how many it gets a month.') }}</p>
          <p v-else-if="share.taken < share.effective">{{ tx('Your plan\'s articles for this month are all taken, so nothing new can be planned for this website until next month.') }}</p>
          <p v-else>{{ tx('This website has all {count} of its articles for this month. Give it a bigger number to plan more here.', { count: share.effective }) }}</p>
          <div class="flex shrink-0 flex-col items-end gap-1">
            <!-- Opens the step that asks how many articles this website gets and on which days, then plans them. -->
            <button type="button" class="inline-flex h-9 items-center gap-1.5 rounded-full bg-primary px-4 text-xs font-bold text-white shadow-pop hover:brightness-110" @click="shareOpen = true">
              <AppIcon :name="siteLeft ? 'sparkle' : 'pen'" class="h-3.5 w-3.5" />
              {{ siteLeft ? tx('Plan my month') : tx('Change the number') }}
            </button>
            <template v-if="siteLeft">
              <p v-if="allowances.usedUp('plan_month')" class="max-w-xs text-right text-[11px] font-semibold text-amber-800">{{ allowances.usedUpText('plan_month') }}<template v-if="autopilotOn">{{ ' ' }}{{ tx('Autopilot still plans them for you.') }}</template></p>
              <p v-else-if="allowances.leftText('plan_month')" class="text-[11px] text-muted-foreground">{{ allowances.leftText('plan_month') }}</p>
            </template>
          </div>
        </div>
        <p v-if="planMessage" role="status" class="mt-3 rounded-xl bg-emerald-50 px-4 py-2.5 text-sm font-semibold text-emerald-700">{{ planMessage }}</p>
      </template>

      <p v-if="moveError" role="alert" class="mt-3 rounded-xl bg-rose-50 px-4 py-2.5 text-sm font-semibold text-rose-600">{{ moveError }}</p>
      <p v-if="canEdit && articles.some(movable)" class="mt-3 text-xs text-muted-foreground">{{ tx('Tip: drag an article to another day (up to two a day) to move it, or press the pencil to edit a coming topic. Published articles stay where they are.') }}</p>
      <div class="mt-3 overflow-x-auto">
        <div class="min-w-[44rem]">
          <div class="grid grid-cols-7 gap-1.5 pb-1.5">
            <p v-for="w in weekdays" :key="w" class="px-1 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">{{ tx(w) }}</p>
          </div>
          <div class="grid grid-cols-7 gap-1.5" :class="status === 'pending' && 'opacity-60'">
            <template v-for="(week, wi) in weeks" :key="wi">
              <div
                v-for="c in week"
                :key="c.date"
                class="group flex min-h-24 flex-col rounded-xl border p-1.5 transition"
                :class="[
                  c.inMonth ? 'border-border bg-white' : 'border-transparent bg-muted/40',
                  c.date === today && 'ring-2 ring-primary/40',
                  dragging && canDrop(c) && (overDay === c.date ? 'border-primary bg-secondary' : 'border-dashed border-primary/50'),
                  dragging && !canDrop(c) && 'opacity-50'
                ]"
                @dragover="onDragOver($event, c)"
                @dragleave="overDay === c.date && (overDay = '')"
                @drop.prevent="onDrop(c)"
              >
                <div class="flex items-center justify-between px-0.5">
                  <span class="text-xs font-bold" :class="c.date === today ? 'grid h-5 w-5 place-items-center rounded-full bg-primary text-white' : c.inMonth ? '' : 'text-muted-foreground/60'">{{ c.day }}</span>
                  <button
                    v-if="canEdit && data?.canWrite && c.inMonth && c.date >= today"
                    type="button"
                    class="grid h-5 w-5 place-items-center rounded-full text-muted-foreground opacity-0 transition hover:bg-secondary hover:text-primary focus:opacity-100 group-hover:opacity-100"
                    :aria-label="tx('Add an article on {date}', { date: c.date })"
                    @click="pickDay(c.date)"
                  ><AppIcon name="plus" class="h-3.5 w-3.5" /></button>
                </div>
                <div
                  v-for="a in byDay.get(c.date) ?? []"
                  :key="a.id"
                  class="mt-1 flex items-center gap-0.5 rounded-lg text-[11px] font-bold transition"
                  :class="[articleStatusTone[a.status], movable(a) && 'cursor-grab active:cursor-grabbing', dragging?.id === a.id && 'opacity-40']"
                  :draggable="movable(a)"
                  @dragstart="onDragStart($event, a)"
                  @dragend="onDragEnd"
                >
                  <button
                    type="button"
                    class="min-w-0 flex-1 truncate rounded-lg px-1.5 py-1 text-left hover:brightness-95"
                    :title="movable(a) ? tx('{title} (drag to another day to move it)', { title: a.title || a.topic }) : a.title || a.topic"
                    @click="openArticle(a.id)"
                  >
                    <span v-if="a.status === 'writing' || a.status === 'publishing'" class="mr-1 inline-block h-2 w-2 animate-pulse rounded-full bg-current align-middle" />{{ a.title || a.topic }}
                  </button>
                  <button v-if="editable(a)" type="button" class="grid h-5 w-5 shrink-0 place-items-center rounded-md opacity-70 hover:bg-white/60 hover:opacity-100" :aria-label="tx('Edit topic: {topic}', { topic: a.topic })" :title="tx('Edit topic')" @click.stop="openQuick(a)"><AppIcon name="pen" class="h-3 w-3" /></button>
                </div>
              </div>
            </template>
          </div>
        </div>
      </div>
      <p v-if="data && !articles.length && data.canWrite && data.hasAnalysis" class="mt-3 text-center text-sm text-muted-foreground">{{ tx('Nothing on the calendar for {month} yet.', { month: monthLabel }) }}</p>
    </DashCard>

    <DashArticleIndex ref="articleList" class="mt-6" :domain="selected" :can-edit="canEdit" :connected="!!data?.connection && !blogProblem" @changed="refreshMonth()" />

    <DashEmbedCard class="mt-6" :domain="selected" :can-edit="canEdit" />

    <DashArticleShareDialog :open="shareOpen" :domain="selected" :keywords="pickedKeywords" :can-plan="hasBrief && !!data?.hasAnalysis" :read-for-writer="!!reading" @close="shareOpen = false" @saved="onShareSaved" @planned="onPlanned" />

    <Transition name="fade">
      <div v-if="quick.open" class="fixed inset-0 z-[60] grid place-items-center bg-zinc-900/30 p-4" role="dialog" aria-modal="true" aria-labelledby="quick-title" @click.self="quick.open = false">
        <form class="w-full max-w-md rounded-3xl bg-white p-6 shadow-pop" novalidate @submit.prevent="saveQuick">
          <h2 id="quick-title" class="text-base font-extrabold">{{ tx('Edit coming topic') }}</h2>
          <label class="mt-4 block text-xs font-bold">{{ tx('Topic') }}
            <textarea v-model="quick.topic" rows="3" maxlength="300" class="mt-1 w-full resize-none rounded-xl border border-border bg-white p-3 text-sm font-normal outline-none focus:border-primary" />
          </label>
          <label class="mt-3 block text-xs font-bold">{{ tx('Main keyword') }}
            <input v-model="quick.keyword" type="text" maxlength="120" class="mt-1 h-10 w-full rounded-xl border border-border bg-white px-3 text-sm font-normal outline-none focus:border-primary">
          </label>
          <label class="mt-3 block text-xs font-bold">{{ tx('Date') }}
            <input v-model="quick.plannedFor" type="date" :min="today" class="mt-1 h-10 w-full rounded-xl border border-border bg-white px-3 text-sm font-normal outline-none focus:border-primary">
          </label>
          <p v-if="quick.error" role="alert" class="mt-3 rounded-xl bg-rose-50 px-3.5 py-2.5 text-sm font-semibold text-rose-600">{{ quick.error }}</p>
          <div class="mt-5 flex items-center gap-2">
            <button type="submit" :disabled="quick.busy" class="inline-flex h-10 items-center gap-2 rounded-full bg-primary px-5 text-sm font-bold text-white shadow-pop hover:brightness-110 disabled:opacity-60"><span v-if="quick.busy" class="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />{{ tx('Save') }}</button>
            <button type="button" class="inline-flex h-10 items-center rounded-full px-4 text-sm font-bold text-muted-foreground hover:bg-muted" @click="quick.open = false">{{ tx('Cancel') }}</button>
            <button type="button" class="ml-auto inline-flex h-10 items-center rounded-full px-4 text-sm font-bold text-primary hover:bg-secondary" @click="quick.open = false; openArticle(quick.id)">{{ tx('Open article') }}</button>
          </div>
        </form>
      </div>
    </Transition>
  </div>
</template>
