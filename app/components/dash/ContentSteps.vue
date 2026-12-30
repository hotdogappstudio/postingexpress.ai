<script setup lang="ts">
/**
 * How the Content page works, at its top. Three things must be in place before Autopilot writes for a website, and
 * each has a tick, or a link to what is missing:
 *   1. the website has a full scan (topics and articles are written from it; a website without SEO & GEO Scan is
 *      read for the writer instead, see `reading`) and a connected blog (to publish on),
 *   2. the Brand DNA is saved (see BrandDna.vue),
 *   3. the account is on a paid plan: Autopilot does nothing on a trial (see runArticleAutopilot).
 * Under them, one line says what Autopilot does for this website right now. It follows the same rules as the hourly
 * job, so it never promises work the job will not do.
 *
 * Once everything is ticked the steps fold away and only that line stays, with a button to open them again. A person
 * can also fold or open them by hand; that choice is kept in their browser, for this website.
 */
const props = defineProps<{
  domain: string
  /** The website has a full scan with its written analysis (ArticleMonth.hasAnalysis). */
  scanned: boolean
  /** The platform of the connected blog, or null when none is connected. */
  blog: BlogPlatform | null
  /**
   * Cafe24 only (BlogConnection.needs): the blog is connected, but nothing can be published on it until the person
   * chooses the board for the articles ('board') or approves the connection again ('reconnect').
   */
  blogNeeds?: 'board' | 'reconnect' | null
  briefSaved: boolean
  /** The account is on a paid plan: not a trial, and not ended. */
  paid: boolean
  /**
   * Where the website's content reading stands (see useContentReading). Null for a website that works from its
   * full scans, which sees the steps as they always were. A website AI Content works on without SEO & GEO Scan
   * is read for the writer instead of scanned: step 1 says so, and asks for no scan.
   */
  reading?: ContentReadingState | null
  /** This person may write articles, and so may start the reading again after it failed. */
  canEdit?: boolean
}>()

const { account, sites, updateSite } = useAuth()
const { can } = useCan()
const site = computed(() => sites.value.find(s => s.domain === props.domain) ?? null)
// The Target audience is part of the bigger plans (see BrandDna.vue), so it is only named where the plan has it.
const audienceInPlan = computed(() => planIncludes(account.value?.plan ?? 'starter', 'personas'))

// A connected blog that cannot publish yet gets no tick and no promise: what is missing (in the words of the
// Integrations page) and what the link that leads there says.
const blogProblem = computed(() => !props.blog ? null
  : props.blogNeeds === 'reconnect' ? { text: tx('Cafe24 stopped accepting this connection.'), link: tx('Connect again') }
    : props.blogNeeds === 'board' ? { text: tx('The board your articles go in has not been chosen yet.'), link: tx('Choose the board') }
      : null)

const steps = computed(() => [
  {
    id: 'connect',
    done: props.scanned && !!props.blog && !blogProblem.value,
    title: tx('Connect your website and your blog'),
    body: props.reading
      ? tx('We read your website, and every topic and article is written from what we find. Connect your blog and articles are published there, by you or by themselves on their date. No blog to connect? Copy each article in.')
      : tx('A full scan reads your website, and every topic and article is written from what it finds. Connect your blog and articles are published there, by you or by themselves on their date. No blog to connect? Copy each article in.')
  },
  {
    id: 'brief',
    done: props.briefSaved,
    title: tx('Check and save your Brand DNA'),
    body: audienceInPlan.value
      ? tx('It holds your business type, brand voice, target audience, topics to avoid and key themes. Only the business type is needed. Saving it starts topic ideas, articles and Autopilot.')
      : tx('It holds your business type, brand voice, topics to avoid and key themes. Only the business type is needed. Saving it starts topic ideas, articles and Autopilot.')
  },
  {
    id: 'plan',
    done: props.paid,
    title: tx('A paid plan runs it every month'),
    // The monthly check-up is a scan: a website without SEO & GEO Scan has none, so it is not promised.
    body: props.reading
      ? tx('On a paid plan, Autopilot plans your topics and writes each article two days before its date. A free trial writes a few articles when you ask for them.')
      : tx('On a paid plan, Autopilot plans your topics, writes each article two days before its date and checks your website again once a month. A free trial writes a few articles when you ask for them.')
  }
])
const allDone = computed(() => steps.value.every(s => s.done))

// ---------- What Autopilot does for this website right now ----------
type Action = 'turnOn' | 'change' | 'connect' | 'fixBlog' | null
const status = computed<{ tone: 'good' | 'plain' | 'warn'; text: string; action: Action }>(() => {
  const domain = props.domain
  if (!site.value?.autopilot) return { tone: 'plain', text: tx('Autopilot is paused for {domain}: nothing is planned, written or published by itself.', { domain }), action: 'turnOn' }
  if (!props.paid) return { tone: 'plain', text: tx('Autopilot is on for {domain}. It starts planning and writing when your paid plan starts.', { domain }), action: null }
  if (!props.scanned || !props.briefSaved) {
    return {
      tone: 'plain', action: null,
      text: props.reading
        ? tx('Autopilot is on for {domain}. It starts planning once we have read the website and your Brand DNA is saved.', { domain })
        : tx('Autopilot is on for {domain}. It starts planning once the website has a full scan and a saved Brand DNA.', { domain })
    }
  }
  if (!site.value.autoPublish) return { tone: 'good', text: tx('Autopilot is on for {domain}: it plans and writes your articles, and each one waits for you to press Publish.', { domain }), action: 'change' }
  if (!props.blog) return { tone: 'warn', text: tx('Autopilot plans and writes articles for {domain}, but cannot publish them: no blog is connected.', { domain }), action: 'connect' }
  // Two sentences one after the other: what Autopilot still does, then what is missing.
  if (blogProblem.value) return { tone: 'warn', text: `${tx('Autopilot plans and writes articles for {domain}, but cannot publish them yet.', { domain })} ${blogProblem.value.text}`, action: 'fixBlog' }
  return { tone: 'good', text: tx('Full Autopilot is on for {domain}: articles are planned, written and published on {platform} on their date.', { domain, platform: BLOG_PLATFORM_NAMES[props.blog] }), action: null }
})

const busy = ref(false)
const error = ref('')
async function turnOn() {
  if (!site.value || busy.value) return
  busy.value = true
  error.value = ''
  try {
    await updateSite(site.value.id, { autopilot: true })
  } catch (err) {
    error.value = apiErrorMessage(err)
  } finally {
    busy.value = false
  }
}

// ---------- Folded or open ----------
// Open until everything is ticked, unless the person chose otherwise. Their choice is read in the browser only,
// after the page is on screen, so the server's page and the browser's page start the same.
const choice = ref<boolean | null>(null)
const open = computed(() => choice.value ?? !allDone.value)
const storeKey = computed(() => `sx_content_steps:${props.domain}`)
const bodyId = `${useId()}-steps`
function readChoice() {
  try {
    const kept = localStorage.getItem(storeKey.value)
    choice.value = kept === 'open' ? true : kept === 'closed' ? false : null
  } catch { choice.value = null }
}
onMounted(() => watch(storeKey, readChoice, { immediate: true }))
function toggle() {
  const next = !open.value
  choice.value = next
  try {
    // A choice that is what the page would show anyway is not kept, so the steps still fold by themselves later.
    if (next === !allDone.value) localStorage.removeItem(storeKey.value)
    else localStorage.setItem(storeKey.value, next ? 'open' : 'closed')
  } catch { /* A browser that keeps nothing: the choice lasts until the page is left. */ }
}

const linkClass = 'inline-flex items-center gap-1 text-xs font-bold text-primary hover:underline'
const doneClass = 'flex items-center gap-1.5 text-xs font-bold text-emerald-700'
</script>

<template>
  <section id="how" class="scroll-mt-24 rounded-3xl border border-border bg-white p-5 shadow-soft sm:p-6">
    <template v-if="open">
      <header class="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div class="min-w-0">
          <h2 class="text-base font-extrabold tracking-tight">{{ tx('How Content works') }}</h2>
          <p class="mt-0.5 text-sm text-muted-foreground">{{ tx('Three things to set up. After that, Autopilot can plan, write and publish for you.') }}</p>
        </div>
        <button type="button" class="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border border-border bg-white px-3 text-xs font-bold hover:bg-muted" aria-expanded="true" :aria-controls="bodyId" @click="toggle">
          {{ tx('Hide the steps') }}<AppIcon name="chevron" class="h-3.5 w-3.5 rotate-180" />
        </button>
      </header>

      <ol :id="bodyId" class="grid gap-3 lg:grid-cols-3">
        <li v-for="(s, i) in steps" :key="s.id" class="flex flex-col rounded-2xl border p-4" :class="s.done ? 'border-emerald-200 bg-emerald-50/40' : 'border-border bg-cream/50'">
          <p class="flex items-start gap-2.5">
            <span class="grid h-6 w-6 shrink-0 place-items-center rounded-full text-xs font-extrabold" :class="s.done ? 'bg-emerald-500 text-white' : 'bg-secondary text-primary'">
              <AppIcon v-if="s.done" name="check" class="h-3.5 w-3.5" /><template v-else>{{ i + 1 }}</template>
            </span>
            <span class="text-sm font-extrabold leading-6">{{ s.title }}<span v-if="s.done" class="sr-only"> ({{ tx('Done') }})</span></span>
          </p>
          <p class="mt-2 flex-1 text-xs leading-relaxed text-muted-foreground">{{ s.body }}</p>

          <ul class="mt-3 space-y-1.5 border-t border-border/70 pt-3">
            <template v-if="s.id === 'connect'">
              <li v-if="scanned" :class="doneClass"><AppIcon name="check" class="h-3.5 w-3.5 shrink-0" />{{ reading ? tx('Website read') : tx('Full scan done') }}</li>
              <!-- Read for the writer instead of scanned: grey while we read it, red when the reading failed. -->
              <li v-else-if="reading"><DashContentReading :reading="reading" :can-edit="!!canEdit" /></li>
              <li v-else><NuxtLink to="/app" :class="linkClass"><AppIcon name="search" class="h-3.5 w-3.5 shrink-0" />{{ tx('Run a full scan') }}</NuxtLink></li>
              <li v-if="blogProblem" class="flex items-start gap-1.5 text-xs font-semibold text-amber-800"><AppIcon name="alert" class="mt-px h-3.5 w-3.5 shrink-0" /><span>{{ blogProblem.text }} <NuxtLink to="/app/apps#blog" class="font-bold underline">{{ blogProblem.link }}</NuxtLink></span></li>
              <li v-else-if="blog" :class="doneClass"><AppIcon name="check" class="h-3.5 w-3.5 shrink-0" />{{ tx('{platform} connected', { platform: BLOG_PLATFORM_NAMES[blog] }) }}</li>
              <li v-else><NuxtLink to="/app/apps" :class="linkClass"><AppIcon name="link" class="h-3.5 w-3.5 shrink-0" />{{ tx('Connect my blog') }}</NuxtLink></li>
            </template>
            <template v-else-if="s.id === 'brief'">
              <li v-if="briefSaved" :class="doneClass"><AppIcon name="check" class="h-3.5 w-3.5 shrink-0" />{{ tx('Brand DNA saved') }}</li>
              <li v-else><a href="#brief" :class="linkClass"><AppIcon name="pen" class="h-3.5 w-3.5 shrink-0" />{{ tx('Open Brand DNA') }}</a></li>
            </template>
            <template v-else>
              <li v-if="paid" :class="doneClass"><AppIcon name="check" class="h-3.5 w-3.5 shrink-0" />{{ tx('You are on the {plan} plan', { plan: heldPlanName(account, 'content') }) }}</li>
              <li v-else-if="can('billing.plan')"><NuxtLink to="/app/billing" :class="linkClass"><AppIcon name="card" class="h-3.5 w-3.5 shrink-0" />{{ tx('See plans') }}</NuxtLink></li>
              <li v-else class="text-xs text-muted-foreground">{{ tx('Ask the account owner to subscribe.') }}</li>
            </template>
          </ul>
        </li>
      </ol>
    </template>

    <div class="flex flex-wrap items-center justify-between gap-x-4 gap-y-2" :class="open && 'mt-4 border-t border-border/70 pt-4'">
      <p class="flex min-w-0 flex-1 basis-64 items-start gap-2 text-sm font-semibold" :class="status.tone === 'warn' ? 'text-amber-800' : status.tone === 'good' ? 'text-emerald-800' : 'text-foreground'" role="status">
        <span class="mt-1.5 h-2 w-2 shrink-0 rounded-full" :class="status.tone === 'warn' ? 'bg-amber-500' : status.tone === 'good' ? 'bg-emerald-500' : 'bg-zinc-400'" />
        <span class="[overflow-wrap:anywhere]">{{ status.text }}</span>
      </p>
      <div class="flex shrink-0 flex-wrap items-center gap-2">
        <template v-if="status.action === 'turnOn'">
          <button v-if="can('autopilot.toggle')" type="button" :disabled="busy" class="inline-flex h-8 items-center gap-1.5 rounded-full bg-primary px-3.5 text-xs font-bold text-white shadow-pop hover:brightness-110 disabled:opacity-60" @click="turnOn">
            <span v-if="busy" class="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white/40 border-t-white" />{{ tx('Turn Autopilot on') }}
          </button>
          <span v-else class="text-xs text-muted-foreground">{{ tx('Ask the account owner to change Autopilot') }}</span>
        </template>
        <a v-else-if="status.action === 'change'" href="#publishing" :class="linkClass">{{ tx('Change') }}</a>
        <NuxtLink v-else-if="status.action === 'connect'" to="/app/apps" :class="linkClass">{{ tx('Connect my blog') }}</NuxtLink>
        <NuxtLink v-else-if="status.action === 'fixBlog' && blogProblem" to="/app/apps#blog" :class="linkClass">{{ blogProblem.link }}</NuxtLink>
        <button v-if="!open" type="button" class="inline-flex h-8 items-center gap-1.5 rounded-full border border-border bg-white px-3 text-xs font-bold hover:bg-muted" aria-expanded="false" @click="toggle">
          {{ tx('How it works') }}<AppIcon name="chevron" class="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
    <p v-if="error" role="alert" class="mt-3 rounded-xl bg-rose-50 px-3.5 py-2.5 text-sm font-semibold text-rose-600">{{ error }}</p>
  </section>
</template>
