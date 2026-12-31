<script setup lang="ts">
definePageMeta({ layout: 'app', middleware: 'auth' })
useSeoMeta({ title: tx('Social — PostingExpress.ai'), robots: 'noindex' })

// The Social tab: an article becomes one post per network. Every post can be copied and posted by hand; for the
// networks the website is connected to (see "Accounts") we post it ourselves, now or at a time the person chooses.
// Nothing on this page is a sample: it shows only this website's own posts and accounts.
const { selected } = useCurrentSite()
const { can } = useCan()
const route = useRoute()
const allowances = useAllowances()

// The tab is open for this account, but Social Publish is not one of its modules: the lock card is shown in place
// of the page, and the posts and accounts are not asked for.
const lock = useTabLock('social')
const { data, status, error, refresh } = useFetch<SocialState>('/api/social', { query: { domain: selected }, watch: lock.value ? false : [selected], immediate: !lock.value })
/** The tab is not switched on for this account yet (see SOCIAL_TAB_LIVE): the page says what is coming. */
const off = computed(() => {
  const e = error.value as { statusCode?: number; data?: { data?: { code?: string } } } | null
  return !!e && (e.data?.data?.code === 'social-off' || (e.statusCode === 404 && !socialTabReady()))
})
const loadError = computed(() => error.value && !off.value ? apiErrorMessage(error.value) : '')

/** The whole route in five steps, at the top of the page. The buttons are named as they are written on the page. */
const STEPS = [
  phrase('**Connect your accounts.** In [Accounts](#accounts) below, connect each social network you want us to post to.'),
  phrase('**Have an article ready.** Every post is written from an article. If you have none yet, write one on the [Content tab](/app/content).'),
  phrase('**Start a new post.** Press **New post** at the top of this page and choose the article.'),
  phrase('**Choose the networks.** Tick every network you want a post for.'),
  phrase('**Write, check and send.** Press **Write posts** and we write one post for each network. Read each post, then press **Post now** to send it, or **Schedule it** to send it later.')
]
const posts = computed(() => data.value?.posts ?? [])
const actionError = ref('')

// ---------- Coming back from a network's own screen ----------
const TRIP_NAMES: Record<string, string> = { meta: 'Facebook', threads: 'Threads', linkedin: 'LinkedIn', x: 'X' }
const RESULTS: Record<string, { tone: 'ok' | 'warn'; text: string }> = {
  connected: { tone: 'ok', text: phrase('{network} is connected. We can now post there for you.') },
  page: { tone: 'ok', text: phrase('Almost done. Choose the Facebook Page your posts go to.') },
  'no-page': { tone: 'warn', text: phrase('We found no Facebook Page on that account. Create a Page on Facebook first, or log in to Facebook with the account that manages your Page.') },
  denied: { tone: 'warn', text: phrase('You chose not to connect {network}, so nothing changed.') },
  failed: { tone: 'warn', text: phrase('{network} did not finish connecting. Please try again.') },
  'not-configured': { tone: 'warn', text: phrase('Posting to {network} is not available yet.') },
  'not-available': { tone: 'warn', text: phrase('Posting to {network} is not available yet.') }
}
const tripName = TRIP_NAMES[String(route.query.connect ?? '')]
const result = tripName ? RESULTS[String(route.query.result ?? '')] : undefined
const notice = ref(result && tripName ? { tone: result.tone, text: tx(result.text, { network: tripName }) } : null)
/** Where connecting stopped (e.g. "keys-401"), for the person to pass on to us. Only ever a short code of ours. */
const noticeCode = route.query.result === 'failed' && /^[a-z0-9_-]{1,60}$/.test(String(route.query.at ?? '')) ? String(route.query.at) : ''
// Instagram has no screen of its own: its "Connect" is Facebook's trip, and the answer we come back with only says
// that Facebook is connected. So this browser tab notes that Instagram was the one asked for, and when the person
// comes back and no Instagram account came with the Page, the notice says so instead of leaving them to guess.
const ASKED_KEY = 'sx_social_asked'
const NO_INSTAGRAM = phrase('Facebook is connected, but we found no professional Instagram account linked to that Page. Link one in Instagram\'s settings, then connect again.')
/** Called by a "Connect" link, just before the browser leaves for the network's screen. */
function noteAsked(id: PublishNetworkId) {
  try {
    if (id === 'instagram') sessionStorage.setItem(ASKED_KEY, JSON.stringify({ network: id, domain: selected.value, at: Date.now() }))
    else sessionStorage.removeItem(ASKED_KEY)
  } catch { /* the browser keeps nothing: the usual notice is shown */ }
}
const backFromMeta = route.query.connect === 'meta' && route.query.result === 'connected'
onMounted(() => {
  let asked: { network?: string; domain?: string; at?: number } | null = null
  try {
    asked = JSON.parse(sessionStorage.getItem(ASKED_KEY) ?? 'null')
    sessionStorage.removeItem(ASKED_KEY)
  } catch { /* nothing noted */ }
  // A trip lasts ten minutes at most (the server's own cookie): a note older than fifteen is from one that was given up.
  if (!backFromMeta || asked?.network !== 'instagram' || asked.domain !== selected.value || !(Date.now() - Number(asked.at) < 15 * 60_000)) return
  const stop = watch(data, (d) => {
    if (!d) return
    if (!d.networks.find(s => s.id === 'instagram')?.account) notice.value = { tone: 'warn', text: tx(NO_INSTAGRAM) }
    nextTick(() => stop())
  }, { immediate: true })
})
// Clean the address so a refresh does not repeat the message.
onMounted(() => { if (route.query.connect || route.query.article) navigateTo({ path: route.path, query: {}, hash: route.hash }, { replace: true }) })

// ---------- A new set of posts from an article ----------
const mayPost = computed(() => can('social.post'))
const articles = computed(() => data.value?.articles ?? [])
const composing = ref(false)
const articleId = ref('')
const picked = ref<SocialNetworkId[]>([])
const writing = ref(false)
const composeError = ref('')
const chosenArticle = computed(() => articles.value.find(a => a.id === articleId.value) ?? null)
/**
 * The articles no post has been written from yet. "New post" offers these first; when there is none, it says so and
 * points to the Content tab, instead of opening on an article that was posted already.
 */
const hasPosts = computed(() => new Set(posts.value.map(p => p.articleId)))
const fresh = computed(() => articles.value.filter(a => !hasPosts.value.has(a.id)))
/** The person wants posts for an article that has its posts already (another network, or new wording). */
const again = ref(false)
const articleLabel = (a: SocialArticle) => hasPosts.value.has(a.id) ? tx('{title} (already has posts)', { title: a.title }) : a.published ? a.title : tx('{title} (not published yet)', { title: a.title })
const outOfSets = computed(() => allowances.usedUp('social_posts'))

const states = computed(() => data.value?.networks ?? [])
const stateOf = (id: SocialNetworkId) => states.value.find(s => s.id === id)
/** We can send a post to this network ourselves: the website is connected to it and nothing is left to do there. */
const sendable = (id: SocialNetworkId) => { const s = stateOf(id); return !!s && s.open && !!s.account && !s.account.needs }
const ours = computed(() => SOCIAL_NETWORKS.filter(n => sendable(n.id)))
const byHand = computed(() => SOCIAL_NETWORKS.filter(n => !sendable(n.id)))

const LAST_PICK = 'sx_social_networks'
// The person's own hashtags (a brand name, a city), typed into one box. They go first in every post of the set,
// before the ones the AI chooses (see socialPostsFrom). Remembered in this browser for each website, like the networks.
const LAST_TAGS = 'sx_social_hashtags'
const ownTags = ref('')
const ownList = computed(() => ownHashtags(ownTags.value))
function openComposer(article = '') {
  composeError.value = ''
  // An article asked for by name (the article page's button) is written for, whether it has posts or not.
  const asked = articles.value.some(a => a.id === article)
  again.value = asked
  articleId.value = asked ? article : fresh.value[0]?.id || articleId.value || articles.value[0]?.id || ''
  if (!picked.value.length) {
    // The networks ticked last time; the first time, the connected ones, or the three most used.
    let last: SocialNetworkId[] = []
    try { last = (JSON.parse(localStorage.getItem(LAST_PICK) ?? '[]') as unknown[]).filter(isSocialNetworkId) } catch { /* nothing remembered */ }
    picked.value = last.length ? last : ours.value.length ? ours.value.map(n => n.id) : ['facebook', 'instagram', 'threads']
  }
  if (!ownTags.value) {
    try { ownTags.value = localStorage.getItem(`${LAST_TAGS}:${selected.value}`) ?? '' } catch { /* nothing remembered */ }
  }
  composing.value = true
  nextTick(() => document.getElementById('planner')?.scrollIntoView({ behavior: 'smooth', block: 'start' }))
}
// The article page's "Turn into social posts" arrives here with ?article=<id>.
const wanted = String(route.query.article ?? '')
onMounted(() => {
  if (!wanted) return
  const stop = watch(data, (d) => {
    if (!d) return
    if (mayPost.value) openComposer(wanted)
    nextTick(() => stop())
  }, { immediate: true })
})

async function write() {
  if (!articleId.value || !picked.value.length) return
  writing.value = true
  composeError.value = ''
  try {
    await $fetch<SocialPost[]>('/api/social/posts', { method: 'POST', body: { articleId: articleId.value, networks: picked.value, hashtags: ownList.value } })
    try {
      localStorage.setItem(LAST_PICK, JSON.stringify(picked.value))
      localStorage.setItem(`${LAST_TAGS}:${selected.value}`, ownList.value.map(t => `#${t}`).join(' '))
    } catch { /* private window */ }
    composing.value = false
    again.value = false
    show.value = 'todo'
    await refresh()
  } catch (err) {
    composeError.value = apiErrorMessage(err)
  } finally {
    writing.value = false
    allowances.refresh()
  }
}

// ---------- The list ----------
type Show = 'todo' | 'scheduled' | 'posted'
const show = ref<Show>('todo')
const GROUPS: { id: Show; label: string; has: SocialPostStatus[] }[] = [
  { id: 'todo', label: phrase('To post'), has: ['draft', 'failed', 'publishing'] },
  { id: 'scheduled', label: phrase('Scheduled'), has: ['scheduled'] },
  { id: 'posted', label: phrase('Posted'), has: ['posted'] }
]
const groups = computed(() => GROUPS.map(g => ({ ...g, posts: posts.value.filter(p => g.has.includes(p.status)) })))
const shown = computed(() => groups.value.find(g => g.id === show.value)?.posts ?? [])
const EMPTY: Record<Show, string> = {
  todo: phrase('Nothing waiting to be posted.'),
  scheduled: phrase('Nothing is scheduled.'),
  posted: phrase('Nothing has been posted yet.')
}
function onUpdate(post: SocialPost) {
  if (data.value) data.value = { ...data.value, posts: data.value.posts.map(p => p.id === post.id ? post : p) }
}
function onRemove(id: string) {
  if (data.value) data.value = { ...data.value, posts: data.value.posts.filter(p => p.id !== id) }
}

// ---------- Accounts ----------
const mayConnect = computed(() => can('integrations.connect'))
const TRIPS: Partial<Record<PublishNetworkId, string>> = { facebook: 'meta', instagram: 'meta', threads: 'threads', linkedin: 'linkedin', x: 'x' }
const HINTS: Record<PublishNetworkId, string> = {
  facebook: phrase('Posts go to a Facebook Page you manage.'),
  instagram: phrase('Connects together with Facebook. Needs an Instagram business or creator account linked to your Facebook Page, and every post needs a picture.'),
  threads: phrase('Posts go to your Threads profile.'),
  linkedin: phrase('Posts go to your own LinkedIn profile.'),
  google_business: phrase('Posts show as updates on your Business Profile, on Google Search and Maps.'),
  telegram: phrase('Posts go to your Telegram channel.'),
  x: phrase('Posts go to your X profile. Each one counts towards your monthly posts to X.')
}
type RowState = 'soon' | 'reconnect' | 'page' | 'connected' | 'unset' | 'ready'
/**
 * The record of each network: the posts we sent to it ourselves, in the order they went out. A post the person
 * ticked off with "I posted it" did not go through the account, so it is left out.
 * Taken from the posts this page has (the website's latest ones, see LIST_LIMIT in posts.service.ts).
 */
const postedOn = computed(() => {
  const by: Partial<Record<SocialNetworkId, SocialPost[]>> = {}
  for (const p of posts.value) if (p.status === 'posted' && !p.byHand) (by[p.network] ??= []).push(p)
  for (const list of Object.values(by)) list.sort((a, b) => Date.parse(a.postedAt ?? a.updatedAt) - Date.parse(b.postedAt ?? b.updatedAt))
  return by
})
/** What a post was about: its article, or its own first line once the article is gone. */
const topicOf = (p: SocialPost) => p.articleTitle || (p.text.split('\n')[0] ?? '').slice(0, 80)
const postedWhen = (p: SocialPost) => new Date(p.postedAt ?? p.updatedAt).toLocaleString(uiTag(), { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
const rows = computed(() => states.value.map((s) => {
  const state: RowState = !s.open ? 'soon' : s.account?.needs === 'reconnect' ? 'reconnect' : s.account?.needs === 'page' ? 'page' : s.account ? 'connected' : !s.configured ? 'unset' : 'ready'
  const trip = TRIPS[s.id]
  // A post carries no note of the account it went to. So the record under an account holds only what was sent since
  // that account was connected ("since {date}"): anything earlier may have gone to another Page or profile.
  const from = s.account ? Date.parse(s.account.connectedAt) : NaN
  return {
    id: s.id, net: socialNetwork(s.id), account: s.account, state,
    posted: (postedOn.value[s.id] ?? []).filter(p => Date.parse(p.postedAt ?? '') >= from),
    // A network of the first release says "Beta" once it can be connected (see SOCIAL_NETWORK_BETA).
    beta: state !== 'soon' && SOCIAL_NETWORK_BETA.includes(s.id),
    start: trip ? `/api/social/${trip}/start?${new URLSearchParams({ domain: selected.value })}` : ''
  }
}))
const connectedCount = computed(() => rows.value.filter(r => r.state === 'connected').length)
const since = (iso: string) => new Date(iso).toLocaleDateString(uiTag(), { day: 'numeric', month: 'short', year: 'numeric' })

const busy = ref('')
async function act(key: string, run: () => Promise<unknown>) {
  busy.value = key
  actionError.value = ''
  try {
    await run()
    await refresh()
    return true
  } catch (err) {
    actionError.value = apiErrorMessage(err)
    return false
  } finally {
    busy.value = ''
  }
}

// Telegram has no screen of its own to approve on: the person makes our bot an administrator of their channel.
const telegramOpen = ref(false)
const channel = ref('')
async function connectTelegram() {
  if (await act('telegram', () => $fetch('/api/social/telegram', { method: 'POST', body: { domain: selected.value, channel: channel.value } }))) {
    telegramOpen.value = false
    channel.value = ''
  }
}
// Google Business Profile is connected on the Local tab already; here it is only switched on for posts.
const connectGoogle = () => act('google_business', () => $fetch('/api/social/google-business', { method: 'POST', body: { domain: selected.value } }))

// A Facebook account that manages several Pages: the person says which one.
const pages = ref<MetaPageChoice[] | null>(null)
/** Why the list of Pages could not be read. Shown in the box itself: the top of the page is usually off screen. */
const pagesError = ref('')
/** The server says only connecting Facebook again helps (the approval ran out or was taken back). */
const pagesReconnect = ref(false)
const needsPage = computed(() => rows.value.some(r => r.id === 'facebook' && r.state === 'page'))
async function loadPages() {
  pages.value = null
  pagesError.value = ''
  pagesReconnect.value = false
  if (!needsPage.value || !import.meta.client) return
  try {
    pages.value = (await $fetch<{ pages: MetaPageChoice[] }>('/api/social/pages', { query: { domain: selected.value } })).pages
  } catch (err) {
    pagesError.value = apiErrorMessage(err)
    pagesReconnect.value = (err as { statusCode?: number } | null)?.statusCode === 409
  }
}
watch(needsPage, () => loadPages(), { immediate: true })
const choosePage = (pageId: string) => act(`page-${pageId}`, () => $fetch('/api/social/page', { method: 'POST', body: { domain: selected.value, pageId } }))

const confirmOff = ref<PublishNetworkId | ''>('')
async function disconnect(network: PublishNetworkId) {
  await act(`off-${network}`, () => $fetch('/api/social/disconnect', { method: 'POST', body: { domain: selected.value, network } }))
  confirmOff.value = ''
}

// ---------- Autopilot ----------
const autopilot = computed(() => !!data.value?.autopilot)
const setAutopilot = (on: boolean) => act('autopilot', () => $fetch('/api/social/autopilot', { method: 'PUT', body: { domain: selected.value, on } }))

// Another website has its own posts and accounts: drop anything half-done for the last one.
watch(selected, () => {
  composing.value = false
  again.value = false
  telegramOpen.value = false
  confirmOff.value = ''
  actionError.value = ''
  notice.value = null
  articleId.value = ''
  ownTags.value = ''
})

const chip = 'inline-flex cursor-pointer select-none items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-bold transition-colors'
const small = 'inline-flex h-9 items-center gap-1.5 rounded-full border border-border bg-white px-4 text-xs font-bold hover:bg-muted disabled:cursor-not-allowed disabled:opacity-50'
const solid = 'inline-flex h-9 items-center gap-1.5 rounded-full bg-primary px-4 text-xs font-bold text-white hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50'
</script>

<template>
  <DashModuleLocked v-if="lock" :module="lock" hub="social" />
  <div v-else>
    <DashPageHeader hub="social" :description="tx('Turn each article into a post for every social network. Post them yourself, or connect a network and we post for you.')">
      <template v-if="data && mayPost" #actions>
        <button type="button" class="inline-flex h-10 items-center gap-1.5 rounded-full bg-primary px-4 text-sm font-bold text-white shadow-pop hover:brightness-110" @click="openComposer()"><AppIcon name="plus" class="h-4 w-4" />{{ tx('New post') }}</button>
      </template>
    </DashPageHeader>

    <p v-if="notice" role="status" class="mb-4 rounded-xl px-4 py-3 text-sm font-semibold" :class="notice.tone === 'ok' ? 'bg-emerald-50 text-emerald-800' : 'bg-amber-50 text-amber-900'">{{ notice.text }}<span v-if="noticeCode" class="mt-1 block text-xs font-medium">{{ tx('If it keeps happening, tell us this code: {code}', { code: noticeCode }) }}</span></p>
    <p v-if="actionError" role="alert" class="mb-4 rounded-xl bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-600">{{ actionError }}</p>

    <!-- Not switched on for this account yet -->
    <DashCard v-if="off" :title="tx('Coming soon: your articles as social posts')" :subtitle="tx('We are finishing the connections to the social networks. Once they are ready, this tab opens for {site}.', { site: selected })">
      <ul class="space-y-2 text-sm">
        <li class="flex items-start gap-2"><AppIcon name="check" class="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" /><PageText tag="span" bold="" :text="tx('**One article, a post for every network**, each written the way that network is read.')" /></li>
        <li class="flex items-start gap-2"><AppIcon name="check" class="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" /><PageText tag="span" bold="" :text="tx('**Posted for you** on Facebook, Instagram, Threads, LinkedIn, X, Telegram and Google Business Profile, now or at the time you choose.')" /></li>
        <li class="flex items-start gap-2"><AppIcon name="check" class="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" /><PageText tag="span" bold="" :text="tx('**Ready to paste** for TikTok, Naver, KakaoTalk, LINE, Xiaohongshu, WhatsApp and Pinterest.')" /></li>
      </ul>
    </DashCard>

    <DashCard v-else-if="loadError">
      <p role="alert" class="text-sm font-semibold text-rose-600">{{ loadError }}</p>
      <button type="button" :class="[small, 'mt-3']" @click="refresh()"><AppIcon name="refresh" class="h-3.5 w-3.5" />{{ tx('Try again') }}</button>
    </DashCard>

    <DashCard v-else-if="!data">
      <p class="flex items-center gap-2.5 text-sm text-muted-foreground"><span class="h-4 w-4 animate-spin rounded-full border-2 border-primary/30 border-t-primary" />{{ tx('Loading…') }}</p>
    </DashCard>

    <template v-else>
      <DashCard class="mb-6" dense collapsible :title="tx('How it works')">
        <ol class="space-y-2 text-sm text-muted-foreground">
          <li v-for="(s, i) in STEPS" :key="s" class="flex items-start gap-2.5">
            <span class="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-secondary text-[11px] font-extrabold text-primary" aria-hidden="true">{{ i + 1 }}</span>
            <PageText tag="span" :text="tx(s)" />
          </li>
        </ol>
      </DashCard>

      <DashCard id="planner" :title="tx('Post planner')" :subtitle="tx('The posts written from your articles for {site}.', { site: selected })">
        <!-- A new set of posts -->
        <div v-if="composing" class="mb-5 rounded-2xl border border-primary/30 bg-secondary/40 p-4">
          <h3 class="text-sm font-extrabold">{{ tx('Turn an article into social posts') }}</h3>
          <template v-if="articles.length && (fresh.length || again)">
            <label class="mt-3 block text-xs font-bold">{{ tx('Article') }}
              <select v-model="articleId" class="mt-1 block h-10 w-full rounded-xl border border-border bg-white px-3 text-sm font-medium">
                <option v-for="a in articles" :key="a.id" :value="a.id">{{ articleLabel(a) }}</option>
              </select>
            </label>
            <!-- Posts link to the article only when we know its web address. An article the person marked as published themselves has none. -->
            <p v-if="chosenArticle && !chosenArticle.hasLink" class="mt-1.5 text-xs text-amber-800">{{ chosenArticle.published ? tx('We do not know this article\'s web address, so its posts link to your home page.') : tx('This article is not published yet, so its posts link to your home page. Publish it first to link to the article.') }}</p>

            <fieldset v-if="ours.length" class="mt-4">
              <legend class="text-xs font-bold">{{ tx('Connected: we can post these for you') }}</legend>
              <div class="mt-2 flex flex-wrap gap-2">
                <label v-for="n in ours" :key="n.id" :class="[chip, picked.includes(n.id) ? 'border-primary bg-primary/10 text-primary' : 'border-border bg-white hover:bg-muted']">
                  <input v-model="picked" type="checkbox" :value="n.id" class="sr-only">
                  <span class="grid h-4 w-4 place-items-center rounded-full text-[7px] font-extrabold text-white" :style="{ background: n.color }" aria-hidden="true">{{ n.short }}</span>{{ n.name }}
                </label>
              </div>
            </fieldset>
            <fieldset class="mt-4">
              <legend class="text-xs font-bold">{{ ours.length ? tx('You copy and post these yourself') : tx('Networks to write for') }}</legend>
              <div class="mt-2 flex flex-wrap gap-2">
                <label v-for="n in byHand" :key="n.id" :class="[chip, picked.includes(n.id) ? 'border-primary bg-primary/10 text-primary' : 'border-border bg-white hover:bg-muted']">
                  <input v-model="picked" type="checkbox" :value="n.id" class="sr-only">
                  <span class="grid h-4 w-4 place-items-center rounded-full text-[7px] font-extrabold text-white" :style="{ background: n.color }" aria-hidden="true">{{ n.short }}</span>{{ n.name }}
                </label>
              </div>
            </fieldset>

            <label class="mt-4 block text-xs font-bold">{{ tx('Your own hashtags (optional)') }}
              <input v-model="ownTags" type="text" maxlength="600" autocapitalize="off" autocorrect="off" spellcheck="false" :placeholder="tx('For example: #yourshop #yourcity')" class="mt-1 block h-10 w-full rounded-xl border border-border bg-white px-3 text-sm font-medium">
            </label>
            <!-- The hashtags as they will be written, so a space in the wrong place shows before the posts are made -->
            <div v-if="ownList.length" class="mt-2 flex flex-wrap gap-1.5">
              <span v-for="t in ownList" :key="t" class="rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-bold text-primary [overflow-wrap:anywhere]">#{{ t }}</span>
            </div>
            <p class="mt-1.5 text-xs text-muted-foreground">{{ tx('Up to {max}, with a space between them. They go first in every post, followed by the ones we choose. Where a network takes fewer hashtags than that, yours are kept first.', { max: MAX_OWN_HASHTAGS }) }}</p>

            <p v-if="composeError" role="alert" class="mt-3 rounded-xl bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-600">{{ composeError }}</p>
            <div class="mt-4 flex flex-wrap items-center gap-2">
              <button type="button" :class="solid" :disabled="writing || outOfSets || !articleId || !picked.length" @click="write">
                <span v-if="writing" class="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white/40 border-t-white" /><AppIcon v-else name="sparkle" class="h-3.5 w-3.5" />
                {{ writing ? tx('Writing the posts…') : picked.length === 1 ? tx('Write {count} post', { count: picked.length }) : tx('Write {count} posts', { count: picked.length }) }}
              </button>
              <button type="button" :class="small" :disabled="writing" @click="composing = false">{{ tx('Cancel') }}</button>
              <span class="text-xs text-muted-foreground">{{ outOfSets ? allowances.usedUpText('social_posts') : allowances.leftText('social_posts') }}</span>
            </div>
            <p class="mt-2 text-xs text-muted-foreground">{{ tx('One article with all its networks counts once. Writing again for the same article replaces its posts that have not gone out.') }}</p>
          </template>
          <!-- Every article has its posts: nothing new to post about until there is a new article -->
          <template v-else-if="articles.length">
            <p class="mt-2 text-sm text-muted-foreground">{{ tx('Every article for {site} already has its social posts. Pick a keyword and write a new article, then turn it into posts here.', { site: selected }) }}</p>
            <div class="mt-3 flex flex-wrap gap-2">
              <NuxtLink to="/app/content#keywords" :class="solid">{{ tx('Pick a keyword') }}</NuxtLink>
              <NuxtLink to="/app/content#write" :class="small">{{ tx('Write an article') }}</NuxtLink>
              <button type="button" :class="small" @click="again = true">{{ tx('Post an earlier article again') }}</button>
              <button type="button" :class="small" @click="composing = false">{{ tx('Cancel') }}</button>
            </div>
          </template>
          <template v-else>
            <p class="mt-2 text-sm text-muted-foreground">{{ tx('Social posts are made from an article\'s text, and {site} has no written article yet.', { site: selected }) }}</p>
            <div class="mt-3 flex gap-2">
              <NuxtLink to="/app/content#write" :class="solid">{{ tx('Write an article') }}</NuxtLink>
              <button type="button" :class="small" @click="composing = false">{{ tx('Cancel') }}</button>
            </div>
          </template>
        </div>

        <!-- Nothing written yet -->
        <div v-if="!posts.length && !composing" class="rounded-2xl border border-dashed border-border p-6 text-center">
          <p class="text-sm font-bold">{{ tx('No social posts yet') }}</p>
          <p class="mx-auto mt-1 max-w-md text-sm text-muted-foreground">{{ tx('Choose an article and the networks you use. We write a post for each one, in the length and style that network is read in.') }}</p>
          <button v-if="mayPost" type="button" :class="[solid, 'mt-4']" @click="openComposer()"><AppIcon name="plus" class="h-3.5 w-3.5" />{{ tx('New post') }}</button>
        </div>

        <template v-if="posts.length">
          <div class="mb-4 flex flex-wrap gap-2" role="tablist" :aria-label="tx('Which posts to show')">
            <button v-for="g in groups" :key="g.id" type="button" role="tab" :aria-selected="show === g.id" class="inline-flex h-8 items-center gap-1.5 rounded-full px-3.5 text-xs font-bold" :class="show === g.id ? 'bg-foreground text-background' : 'bg-muted text-muted-foreground hover:text-foreground'" @click="show = g.id">
              {{ tx(g.label) }}<span class="rounded-full bg-white/20 px-1.5 text-[10px]" :class="show === g.id ? '' : 'bg-white'">{{ g.posts.length }}</span>
            </button>
          </div>
          <p v-if="!shown.length" class="rounded-2xl bg-muted/40 p-5 text-center text-sm text-muted-foreground">{{ tx(EMPTY[show]) }}</p>
          <div v-else class="grid gap-4 xl:grid-cols-2">
            <DashSocialPostCard v-for="p in shown" :key="p.id" :post="p" :sendable="sendable(p.network)" @update="onUpdate" @remove="onRemove" @reload="refresh()" />
          </div>
        </template>
      </DashCard>

      <DashCard id="accounts" class="mt-6" :title="tx('Accounts')" :subtitle="tx('Connect a network and we post there for you. Without a connection you can still copy every post and post it yourself.')">
        <ul class="divide-y divide-border">
          <li v-for="r in rows" :key="r.id" class="py-3.5 first:pt-0 last:pb-0">
            <div class="flex flex-wrap items-center gap-3">
              <span class="grid h-9 w-9 shrink-0 place-items-center rounded-xl text-xs font-extrabold text-white" :style="{ background: r.net.color }" aria-hidden="true">{{ r.net.short }}</span>
              <div class="min-w-0 flex-1">
                <p class="flex flex-wrap items-center gap-2 text-sm font-bold">{{ r.net.name }}
                  <!-- A network of the first release, once it can be connected (SOCIAL_NETWORK_BETA). -->
                  <span v-if="r.beta" class="rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-700">{{ tx('Beta') }}</span>
                  <span v-if="r.state === 'connected'" class="rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-700">{{ tx('Connected') }}</span>
                  <span v-else-if="r.state === 'reconnect'" class="rounded-full bg-rose-100 px-2 py-0.5 text-[11px] font-bold text-rose-700">{{ tx('Needs connecting again') }}</span>
                  <span v-else-if="r.state === 'soon'" class="rounded-full bg-amber-100/70 px-2 py-0.5 text-[11px] font-bold text-amber-800">{{ tx('Coming soon') }}</span>
                </p>
                <p v-if="r.account && r.state !== 'page'" class="text-xs text-muted-foreground [overflow-wrap:anywhere]">{{ r.account.name ? tx('{name}, since {date}', { name: r.account.name, date: since(r.account.connectedAt) }) : tx('Since {date}', { date: since(r.account.connectedAt) }) }}</p>
                <p v-else-if="r.state === 'soon'" class="text-xs text-muted-foreground">{{ tx('We cannot post here for you yet. Until then, copy the post and post it yourself.') }}</p>
                <p v-else-if="r.state === 'unset'" class="text-xs text-muted-foreground">{{ tx('Not set up on this server yet.') }}</p>
                <p v-else class="text-xs text-muted-foreground">{{ tx(HINTS[r.id]) }}</p>
              </div>

              <template v-if="mayConnect && (r.state === 'ready' || r.state === 'reconnect')">
                <a v-if="r.start" :href="r.start" :class="solid" @click="noteAsked(r.id)">{{ r.state === 'reconnect' ? tx('Connect again') : tx('Connect') }}</a>
                <button v-else-if="r.id === 'telegram'" type="button" :class="solid" :aria-expanded="telegramOpen" @click="telegramOpen = !telegramOpen">{{ r.state === 'reconnect' ? tx('Connect again') : tx('Connect') }}</button>
                <button v-else type="button" :class="solid" :disabled="busy === 'google_business'" @click="connectGoogle">{{ busy === 'google_business' ? tx('Connecting…') : r.state === 'reconnect' ? tx('Connect again') : tx('Connect') }}</button>
              </template>
              <template v-if="r.account && can('integrations.disconnect')">
                <button v-if="confirmOff !== r.id" type="button" class="text-xs font-bold text-muted-foreground hover:text-rose-600" @click="confirmOff = r.id">{{ tx('Disconnect') }}</button>
                <span v-else class="flex items-center gap-2 text-xs font-semibold">
                  <button type="button" class="font-bold text-rose-600 hover:underline" :disabled="!!busy" @click="disconnect(r.id)">{{ busy === `off-${r.id}` ? tx('Disconnecting…') : tx('Yes, disconnect') }}</button>
                  <button type="button" class="font-bold hover:underline" @click="confirmOff = ''">{{ tx('Cancel') }}</button>
                </span>
              </template>
            </div>
            <p v-if="confirmOff === r.id" class="mt-2 text-xs text-muted-foreground">{{ tx('Posts scheduled for {network} go back to drafts. Posts already on {network} stay there.', { network: r.net.name }) }}</p>

            <!-- The record: what we sent through this account, in the order it went out. Open while it is short.
                 Not numbered: a number would change when a post is taken off the list, or drops out of the latest ones. -->
            <details v-if="r.posted.length" class="mt-3 rounded-xl bg-muted/40 px-3 py-2.5" :open="r.posted.length <= 5">
              <summary class="cursor-pointer select-none text-xs font-bold">{{ tx('Posted: {count}', { count: r.posted.length }) }}</summary>
              <ol class="mt-2 space-y-1.5">
                <li v-for="p in r.posted" :key="p.id" class="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 text-xs">
                  <span class="min-w-0 flex-1 basis-40 font-semibold [overflow-wrap:anywhere]">{{ topicOf(p) }}</span>
                  <span class="shrink-0 text-muted-foreground">{{ postedWhen(p) }}</span>
                  <a v-if="p.postUrl" :href="p.postUrl" target="_blank" rel="noopener" class="shrink-0 self-center text-primary hover:brightness-110" :title="tx('See it on {network}', { network: r.net.name })" :aria-label="tx('See it on {network}', { network: r.net.name })"><AppIcon name="external" class="h-3.5 w-3.5" /></a>
                </li>
              </ol>
            </details>

            <!-- Facebook: several Pages on the account, one to choose -->
            <div v-if="r.id === 'facebook' && r.state === 'page'" class="mt-3 rounded-xl bg-secondary/50 p-3">
              <p class="text-sm font-bold">{{ tx('Which Facebook Page do your posts go to?') }}</p>
              <!-- The list could not be read: said here, with a way on. This row has no Connect button of its own in this state. -->
              <div v-if="pagesError" class="mt-2">
                <p role="alert" class="text-xs font-semibold text-rose-600">{{ pagesError }}</p>
                <div class="mt-2 flex flex-wrap gap-2">
                  <button v-if="!pagesReconnect" type="button" :class="solid" @click="loadPages()"><AppIcon name="refresh" class="h-3.5 w-3.5" />{{ tx('Try again') }}</button>
                  <a v-if="mayConnect && r.start" :href="r.start" :class="pagesReconnect ? solid : small" @click="noteAsked(r.id)">{{ tx('Connect again') }}</a>
                </div>
              </div>
              <p v-else-if="!pages" class="mt-2 flex items-center gap-2 text-xs text-muted-foreground"><span class="h-3.5 w-3.5 animate-spin rounded-full border-2 border-primary/30 border-t-primary" />{{ tx('Loading…') }}</p>
              <ul v-else class="mt-2 space-y-2">
                <li v-for="p in pages" :key="p.id" class="flex flex-wrap items-center gap-3 rounded-xl bg-white p-2.5">
                  <div class="min-w-0 flex-1">
                    <p class="text-sm font-bold [overflow-wrap:anywhere]">{{ p.name }}</p>
                    <p class="text-xs text-muted-foreground">{{ p.instagram ? tx('With Instagram: {account}', { account: p.instagram }) : tx('No Instagram account is linked to this Page.') }}</p>
                  </div>
                  <button v-if="mayConnect" type="button" :class="solid" :disabled="!!busy" @click="choosePage(p.id)">{{ busy === `page-${p.id}` ? tx('Saving…') : tx('Choose') }}</button>
                </li>
              </ul>
            </div>

            <!-- Telegram: add our bot to the channel, then name the channel -->
            <form v-if="r.id === 'telegram' && telegramOpen && r.state !== 'connected'" class="mt-3 rounded-xl bg-secondary/50 p-3" @submit.prevent="connectTelegram">
              <ol class="list-decimal space-y-1 pl-5 text-xs">
                <li>{{ tx('In Telegram, open your channel and add @{bot} as an administrator who may post messages.', { bot: data.telegramBot ?? '' }) }}</li>
                <li>{{ tx('Type the name of your channel here.') }}</li>
              </ol>
              <div class="mt-3 flex flex-wrap gap-2">
                <input v-model="channel" type="text" required maxlength="80" placeholder="@mychannel" :aria-label="tx('Your Telegram channel')" class="h-9 min-w-0 flex-1 rounded-full border border-border bg-white px-3.5 text-sm">
                <button type="submit" :class="solid" :disabled="busy === 'telegram' || !channel.trim()">{{ busy === 'telegram' ? tx('Checking…') : tx('Connect') }}</button>
              </div>
            </form>
          </li>
        </ul>

        <!-- Autopilot -->
        <div class="mt-5 flex flex-wrap items-start gap-3 rounded-2xl bg-muted/50 p-4">
          <div class="min-w-0 flex-1">
            <p class="text-sm font-extrabold">{{ tx('Post for me when Autopilot publishes an article') }}</p>
            <p class="mt-1 text-xs text-muted-foreground">{{ tx('Each time Autopilot publishes an article, we write a post for every connected network and send them one after another, the first an hour later. Each article counts as one set of social posts in your monthly allowance.') }}</p>
            <p v-if="!connectedCount && !autopilot" class="mt-1 text-xs font-semibold text-amber-800">{{ tx('Connect at least one network first.') }}</p>
          </div>
          <button
            type="button" role="switch" :aria-checked="autopilot" :aria-label="tx('Post for me when Autopilot publishes an article')"
            class="relative h-7 w-12 shrink-0 rounded-full transition-colors disabled:cursor-not-allowed disabled:opacity-50" :class="autopilot ? 'bg-primary' : 'bg-border'"
            :disabled="busy === 'autopilot' || !can('autopilot.toggle') || (!connectedCount && !autopilot)" @click="setAutopilot(!autopilot)"
          >
            <span class="absolute top-0.5 h-6 w-6 rounded-full bg-white shadow transition-all" :class="autopilot ? 'left-[22px]' : 'left-0.5'" />
          </button>
        </div>
      </DashCard>
    </template>
  </div>
</template>
