<script setup lang="ts">
definePageMeta({ layout: 'app', middleware: 'auth' })
useSeoMeta({ title: tx('Local — PostingExpress.ai'), robots: 'noindex' })

// Everything on this page comes from the owner's Google Business Profile (see useBusinessProfile). Until it is
// connected the page explains how to connect it; it never shows example numbers.
const { selected } = useCurrentSite()
const { can } = useCan()
const route = useRoute()
const { data, state, profile, message, email, enableApis, locations, refresh } = useBusinessProfile()

// ---------- Connecting ----------
const notices: Record<string, { tone: 'ok' | 'warn'; text: string }> = {
  connected: { tone: 'ok', text: phrase('Google is connected.') },
  denied: { tone: 'warn', text: phrase('You chose not to connect Google, so nothing changed.') },
  'missing-scope': { tone: 'warn', text: phrase('Google was not allowed. Connect again and keep the box ticked on Google\'s screen.') },
  failed: { tone: 'warn', text: phrase('Google did not finish connecting. Please try again.') }
}
const notice = ref(notices[String(route.query.google ?? '')] ?? null)
// Clean the address so a refresh does not repeat the message.
onMounted(() => { if (route.query.google) navigateTo({ path: route.path, query: {} }, { replace: true }) })

const connecting = ref(false)
const connect = () => { connecting.value = true; connectGoogleBusiness('/app/local') }

// ---------- Which business on Google is this website ----------
const actionError = ref('')
const choosing = ref('')
const changing = ref(false)
const loadingChoices = ref(false)
const choices = ref<LocalLocation[]>([])
const pickList = computed(() => state.value === 'no-location' ? locations.value : choices.value)

async function openChange() {
  actionError.value = ''
  loadingChoices.value = true
  try {
    choices.value = (await $fetch<{ locations: LocalLocation[] }>('/api/google/business/locations', { query: { domain: selected.value } })).locations
    changing.value = true
  } catch (err) {
    actionError.value = apiErrorMessage(err)
  } finally {
    loadingChoices.value = false
  }
}
async function choose(location: string) {
  actionError.value = ''
  choosing.value = location
  try {
    data.value = await $fetch<LocalProfileResult>('/api/google/business/location', { method: 'PUT', body: { domain: selected.value, location } })
    changing.value = false
  } catch (err) {
    actionError.value = apiErrorMessage(err)
  } finally {
    choosing.value = ''
  }
}

// ---------- Profile and numbers ----------
const missing = computed(() => profile.value?.checks.filter(c => !c.done) ?? [])
// The checks are worded in English where they are made (see localChecks); here they are put in the reader's language.
// A check with a number in it brings its sentence and its numbers apart (`words`).
const checkLabel = (c: LocalCheck) => c.words ? tx(c.words.label, c.words.values) : tx(c.label)
const checkTip = (c: LocalCheck) => c.words ? tx(c.words.tip, c.words.values) : tx(c.tip)
// A business or a reviewer without a name gets a stand-in from us, which is translated. A real name never is.
const businessName = (title: string) => title === LOCAL_UNNAMED ? tx(title) : title
const reviewerName = (name: string) => name === LOCAL_ANONYMOUS ? tx(name) : name
const change = (s: LocalStat) => s.previous ? signed(Math.round((s.value - s.previous) / s.previous * 100), '%') : ''
const fmtDay = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString(uiTag(), { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
const fmtMonth = (month: string) => new Date(`${month}-01T00:00:00Z`).toLocaleDateString(uiTag(), { month: 'long', year: 'numeric', timeZone: 'UTC' })
const fmtWhen = (iso: string) => iso ? new Date(iso).toLocaleDateString(uiTag(), { day: 'numeric', month: 'short', year: 'numeric' }) : ''
const searchShare = computed(() => {
  const s = profile.value?.stats
  return s && s.searchViews + s.mapsViews ? Math.round(s.searchViews / (s.searchViews + s.mapsViews) * 100) : null
})

// ---------- Reviews ----------
/** "4.8 ★ from 214 Google reviews. 3 of the latest 20 still need a reply." */
const reviewsLine = computed(() => {
  const r = profile.value?.reviews
  if (!r) return ''
  const unanswered = r.items.filter(i => !i.reply).length
  const v = { rating: r.rating ?? 0, count: r.total.toLocaleString(uiTag()), unanswered, latest: r.items.length }
  const total = r.rating
    ? (r.total === 1 ? tx('{rating} ★ from {count} Google review.', v) : tx('{rating} ★ from {count} Google reviews.', v))
    : (r.total === 1 ? tx('{count} Google review.', v) : tx('{count} Google reviews.', v))
  if (!unanswered) return total
  return `${total} ${unanswered === 1 ? tx('{unanswered} of the latest {latest} still needs a reply.', v) : tx('{unanswered} of the latest {latest} still need a reply.', v)}`
})
const copied = ref(false)
async function copyReviewLink() {
  try {
    await navigator.clipboard.writeText(profile.value!.reviewUrl!)
    copied.value = true
    setTimeout(() => { copied.value = false }, 2500)
  } catch {
    actionError.value = tx('Your browser did not allow copying. Open the link instead and copy it from the address bar.')
  }
}

/** A reply being written, per review. Nothing reaches Google until "Approve & post". */
const drafts = reactive<Record<string, { text: string; drafting: boolean; posting: boolean; error: string }>>({})
const openReply = (r: LocalReview) => { drafts[r.id] = { text: r.reply?.text ?? '', drafting: false, posting: false, error: '' } }
const cancelReply = (r: LocalReview) => { delete drafts[r.id] }

// "Draft a reply with AI" asks the AI, so it has a monthly number (see ACTION_LIMITS). Writing a reply yourself is never counted.
const allowances = useAllowances()
const draftsOut = computed(() => allowances.usedUp('review_reply'))

async function draftWithAi(r: LocalReview) {
  if (!drafts[r.id]) openReply(r)
  const d = drafts[r.id]!
  d.drafting = true
  d.error = ''
  try {
    d.text = (await $fetch<{ reply: string }>('/api/google/business/reviews/draft', { method: 'POST', body: { domain: selected.value, reviewId: r.id } })).reply
  } catch (err) {
    d.error = apiErrorMessage(err)
  } finally {
    d.drafting = false
    allowances.refresh()
  }
}
async function postReply(r: LocalReview) {
  const d = drafts[r.id]
  if (!d || !d.text.trim()) return
  d.posting = true
  d.error = ''
  try {
    const saved = await $fetch<LocalReview>('/api/google/business/reviews/reply', { method: 'PUT', body: { domain: selected.value, reviewId: r.id, comment: d.text } })
    const now = data.value
    if (now?.data?.reviews) {
      data.value = { ...now, data: { ...now.data, reviews: { ...now.data.reviews, items: now.data.reviews.items.map(i => i.id === saved.id ? saved : i) } } }
    }
    delete drafts[r.id]
  } catch (err) {
    d.error = apiErrorMessage(err)
  } finally {
    d.posting = false
  }
}

// Another website is another business: drop anything half-written for the last one.
watch(selected, () => {
  for (const id of Object.keys(drafts)) delete drafts[id]
  changing.value = false
  actionError.value = ''
})
</script>

<template>
  <div>
    <DashPageHeader hub="local" :description="tx('Be the business people find on Google Search and Google Maps when they look nearby. A complete profile and answered reviews also help AI assistants recommend you.')" />

    <p v-if="notice" role="status" class="mb-4 rounded-xl px-4 py-3 text-sm font-semibold" :class="notice.tone === 'ok' ? 'bg-emerald-50 text-emerald-800' : 'bg-amber-50 text-amber-900'">{{ tx(notice.text) }}</p>
    <p v-if="actionError" role="alert" class="mb-4 rounded-xl bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-600">{{ actionError }}</p>

    <!-- The feature is switched off (BUSINESS_PROFILE_LIVE): say what is coming and what the owner can do today -->
    <DashCard v-if="state === 'coming-soon'" :title="tx('Coming soon: your Google Business Profile, right here')" :subtitle="tx('We are getting Google\'s approval to read Business Profiles. Once it is in, you will connect {site} with one click.', { site: selected })">
      <ul class="space-y-2 text-sm">
        <li class="flex items-start gap-2"><AppIcon name="check" class="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" /><PageText tag="span" bold="" :text="tx('**What is missing from your profile**, with the next step for each gap.')" /></li>
        <li class="flex items-start gap-2"><AppIcon name="check" class="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" /><PageText tag="span" bold="" :text="tx('**How many people found you** on Google Search and Maps: views, calls, direction requests and website clicks.')" /></li>
        <li class="flex items-start gap-2"><AppIcon name="check" class="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" /><PageText tag="span" bold="" :text="tx('**Your reviews, with replies drafted by AI.** You read and approve each one before it is posted.')" /></li>
      </ul>
      <div class="mt-4 rounded-xl bg-secondary/60 p-3 text-sm">
        <p class="font-bold">{{ tx('What you can do today') }}</p>
        <p class="mt-1 text-xs text-muted-foreground">{{ tx('A complete, verified profile is what gets a local business shown on Google Maps and recommended by AI assistants. Fill in every field, add at least 10 photos, and reply to your reviews.') }}</p>
        <div class="mt-3 flex flex-wrap gap-2">
          <a href="https://business.google.com/" target="_blank" rel="noopener" class="inline-flex h-9 items-center gap-1.5 rounded-full bg-primary px-4 text-xs font-bold text-white hover:brightness-110"><AppIcon name="external" class="h-3.5 w-3.5" />{{ tx('Open your profile on Google') }}</a>
          <a href="https://business.google.com/create" target="_blank" rel="noopener" class="inline-flex h-9 items-center rounded-full border border-border bg-white px-4 text-xs font-bold hover:bg-muted">{{ tx('Not on Google yet? Create a free profile') }}</a>
        </div>
      </div>
    </DashCard>

    <DashCard v-else-if="state === 'loading'">
      <p class="flex items-center gap-2.5 text-sm text-muted-foreground"><span class="h-4 w-4 animate-spin rounded-full border-2 border-primary/30 border-t-primary" />{{ tx('Asking Google about {site}…', { site: selected }) }}</p>
    </DashCard>

    <DashCard v-else-if="state === 'not-configured'" :title="tx('Google is not set up on this server yet')" :subtitle="tx('The site owner needs to add the Google client ID and secret before anyone can connect a Business Profile.')" />

    <!-- Not connected, or connected without the Business Profile permission -->
    <DashCard v-else-if="state === 'not-connected' || state === 'needs-permission'" id="profile" :title="tx('Connect your Google Business Profile')" :subtitle="tx('See how {site} does on Google Search and Maps, straight from Google.', { site: selected })">
      <ul class="space-y-2 text-sm">
        <li class="flex items-start gap-2"><AppIcon name="check" class="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" /><PageText tag="span" bold="" :text="tx('**What is missing from your profile**, with the next step for each gap.')" /></li>
        <li class="flex items-start gap-2"><AppIcon name="check" class="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" /><PageText tag="span" bold="" :text="tx('**How many people found you** in the last 28 days: views, calls, direction requests and website clicks.')" /></li>
        <li class="flex items-start gap-2"><AppIcon name="check" class="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" /><PageText tag="span" bold="" :text="tx('**Your reviews, with replies drafted by AI.** You read and approve each one before it is posted.')" /></li>
      </ul>
      <p class="mt-4 rounded-xl bg-secondary/60 p-3 text-xs text-muted-foreground">
        {{ tx('Google will ask to let PostingExpress manage your business listing, because Google has no "read only" choice for this. We only read your profile, and the one thing we ever send to Google is a review reply you approved.') }}
        <TextParts v-if="state === 'needs-permission' && email" :text="tx('On Google\'s screen, choose {email}: picking another Google account would replace the one that reads your Search Console and Analytics.')"><template #email><b class="text-foreground">{{ email }}</b></template></TextParts>
      </p>
      <button v-if="can('integrations.connect')" type="button" :disabled="connecting" class="mt-4 inline-flex h-10 items-center gap-1.5 rounded-full bg-primary px-5 text-sm font-bold text-white shadow-pop hover:brightness-110 disabled:opacity-60" @click="connect">
        <AppIcon name="link" class="h-4 w-4" />{{ state === 'needs-permission' ? tx('Allow Google Business Profile') : tx('Connect Google Business Profile') }}
      </button>
      <p v-else class="mt-4 text-xs text-muted-foreground">{{ tx('Ask the account owner to connect it.') }}</p>
    </DashCard>

    <DashCard v-else-if="state === 'awaiting-approval'" :title="tx('Waiting for Google to switch this on')" :subtitle="email ? tx('Connected as {email}.', { email }) : ''">
      <p class="text-sm">{{ tx('Google has to approve PostingExpress before it lets us read Business Profiles, and that review is still open. You do not need to do anything: your profile, numbers and reviews will show here once Google says yes.') }}</p>
      <p class="mt-2 text-xs text-muted-foreground">{{ tx('If this worked before, Google is only busy for a moment. Check again in a minute.') }}</p>
      <button type="button" class="mt-4 inline-flex h-9 items-center gap-1.5 rounded-full border border-border px-4 text-xs font-bold hover:bg-muted" @click="refresh()"><AppIcon name="refresh" class="h-3.5 w-3.5" />{{ tx('Check again') }}</button>
    </DashCard>

    <DashCard v-else-if="state === 'error'" :title="tx('We could not read your Google Business Profile')" :subtitle="message || tx('Google did not answer just now.')">
      <template v-if="enableApis.length">
        <PageText tag="p" class="text-xs text-muted-foreground" bold="" :text="tx('A one-time setup in the Google Cloud project that runs PostingExpress sign-in: open each link, press **Enable**, wait a minute, then check again. Some of these only show in Google Cloud after Google has approved Business Profile access.')" />
        <ul class="mt-3 grid gap-1.5 sm:grid-cols-2">
          <li v-for="api in enableApis" :key="api.url">
            <a :href="api.url" target="_blank" rel="noopener" class="flex items-center justify-between gap-2 rounded-xl border border-border px-3 py-2 text-xs font-bold hover:border-primary hover:text-primary">{{ api.name }}<AppIcon name="arrow" class="h-3.5 w-3.5 shrink-0" /></a>
          </li>
        </ul>
      </template>
      <button type="button" class="inline-flex h-9 items-center gap-1.5 rounded-full border border-border px-4 text-xs font-bold hover:bg-muted" :class="enableApis.length ? 'mt-4' : ''" @click="refresh()"><AppIcon name="refresh" class="h-3.5 w-3.5" />{{ tx('Check again') }}</button>
    </DashCard>

    <!-- Connected, but we do not know which business this website is (or the owner wants another one) -->
    <DashCard v-else-if="state === 'no-location' || changing" id="profile" :title="pickList.length ? tx('Which business is {site}?', { site: selected }) : tx('No business found in this Google account')" :subtitle="pickList.length ? tx('Choose the one on Google that belongs to this website.') : email ? tx('{email} does not manage a Business Profile yet.', { email }) : tx('The Google account you connected does not manage a Business Profile yet.')">
      <template v-if="changing" #action>
        <button type="button" class="inline-flex h-9 items-center rounded-full border border-border px-3.5 text-xs font-bold hover:bg-muted" @click="changing = false">{{ tx('Cancel') }}</button>
      </template>
      <ul v-if="pickList.length" class="divide-y divide-border">
        <li v-for="l in pickList" :key="l.location" class="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
          <div class="min-w-0">
            <p class="flex flex-wrap items-center gap-2 text-sm font-extrabold">{{ businessName(l.title) }}<span v-if="l.matches" class="rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-700">{{ tx('Same website') }}</span></p>
            <p class="truncate text-xs text-muted-foreground">{{ [l.address, l.website].filter(Boolean).join(' · ') || tx('No address on Google') }}</p>
          </div>
          <button v-if="can('integrations.connect')" type="button" :disabled="!!choosing" class="inline-flex h-9 items-center rounded-full bg-primary px-4 text-xs font-bold text-white disabled:opacity-60" @click="choose(l.location)">{{ choosing === l.location ? tx('Linking…') : tx('This one') }}</button>
        </li>
      </ul>
      <template v-else>
        <ol class="list-decimal space-y-1.5 pl-5 text-sm">
          <li>{{ tx('If your business is on Google under another Google account, connect with that account instead.') }}</li>
          <TextParts tag="li" :text="tx('Not on Google yet? {link}, finish Google\'s verification, then come back.')"><template #link><a href="https://business.google.com/create" target="_blank" rel="noopener" class="font-bold text-primary hover:underline">{{ tx('Create your free Business Profile') }}</a></template></TextParts>
        </ol>
        <div class="mt-4 flex flex-wrap gap-2">
          <button v-if="can('integrations.connect')" type="button" :disabled="connecting" class="inline-flex h-9 items-center gap-1.5 rounded-full bg-primary px-4 text-xs font-bold text-white disabled:opacity-60" @click="connect"><AppIcon name="link" class="h-3.5 w-3.5" />{{ tx('Connect another Google account') }}</button>
          <button type="button" class="inline-flex h-9 items-center gap-1.5 rounded-full border border-border px-4 text-xs font-bold hover:bg-muted" @click="refresh()"><AppIcon name="refresh" class="h-3.5 w-3.5" />{{ tx('Check again') }}</button>
        </div>
      </template>
      <p v-if="pickList.length && !can('integrations.connect')" class="mt-3 text-xs text-muted-foreground">{{ tx('Ask the account owner to choose the business.') }}</p>
    </DashCard>

    <!-- Connected: the real profile -->
    <template v-else-if="profile">
      <div id="profile" class="grid scroll-mt-24 gap-6 xl:grid-cols-3">
        <DashCard class="xl:col-span-2" title="Google Business Profile" :subtitle="[businessName(profile.title), profile.category, profile.address].filter(Boolean).join(' · ')">
          <template #action>
            <div class="flex flex-wrap gap-2">
              <a v-if="profile.mapsUrl" :href="profile.mapsUrl" target="_blank" rel="noopener" class="inline-flex h-9 items-center gap-1.5 rounded-full border border-border px-3.5 text-xs font-bold hover:bg-muted"><AppIcon name="pin" class="h-3.5 w-3.5" />{{ tx('See it on Google Maps') }}</a>
              <button v-if="can('integrations.connect')" type="button" :disabled="loadingChoices" class="inline-flex h-9 items-center rounded-full border border-border px-3.5 text-xs font-bold hover:bg-muted disabled:opacity-60" @click="openChange">{{ loadingChoices ? tx('Loading…') : tx('Change business') }}</button>
            </div>
          </template>
          <div class="flex flex-col gap-5 sm:flex-row sm:items-center">
            <DashRing :value="profile.score" :size="96" :label="tx('complete')" />
            <ul class="grid flex-1 gap-x-6 gap-y-1.5 text-sm sm:grid-cols-2">
              <li v-for="c in profile.checks" :key="c.id" class="flex items-center gap-2" :class="!c.done && 'text-muted-foreground'">
                <AppIcon :name="c.done ? 'check' : 'x'" class="h-3.5 w-3.5 shrink-0" :class="c.done ? 'text-emerald-600' : 'text-rose-500'" />{{ checkLabel(c) }}
              </li>
            </ul>
          </div>
        </DashCard>

        <DashCard :title="missing.length ? tx('What to add next') : tx('Nothing missing')" :subtitle="missing.length ? tx('Each gap you close gives Google and AI assistants one more reason to show you.') : tx('Your profile has everything we check for. Keep posting and adding photos.')">
          <ul v-if="missing.length" class="space-y-3">
            <li v-for="c in missing.slice(0, 3)" :key="c.id" class="text-sm">
              <p class="font-bold">{{ checkLabel(c) }}</p>
              <p class="text-xs text-muted-foreground">{{ checkTip(c) }}</p>
            </li>
          </ul>
          <p v-if="missing.length > 3" class="mt-3 text-xs text-muted-foreground">{{ tx('And {count} more in the list.', { count: missing.length - 3 }) }}</p>
          <a href="https://business.google.com/" target="_blank" rel="noopener" class="mt-4 inline-flex h-9 items-center gap-1.5 rounded-full bg-primary px-4 text-xs font-bold text-white hover:brightness-110"><AppIcon name="external" class="h-3.5 w-3.5" />{{ tx('Edit your profile on Google') }}</a>
        </DashCard>
      </div>

      <DashCard id="numbers" class="mt-6" :title="tx('Last 28 days on Google')" :subtitle="profile.stats ? tx('{start} to {end}, compared with the 28 days before. From your Google Business Profile.', { start: fmtDay(profile.stats.range.start), end: fmtDay(profile.stats.range.end) }) : ''">
        <template v-if="profile.stats">
          <div class="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <DashStat :label="tx('People who saw you')" :value="compact(profile.stats.views.value)" :delta="change(profile.stats.views)" icon="eye" tone="bg-amber-100 text-amber-800" />
            <DashStat :label="tx('Calls')" :value="compact(profile.stats.calls.value)" :delta="change(profile.stats.calls)" icon="bell" tone="bg-emerald-100 text-emerald-700" />
            <DashStat :label="tx('Direction requests')" :value="compact(profile.stats.directions.value)" :delta="change(profile.stats.directions)" icon="pin" tone="bg-sky-100 text-sky-700" />
            <DashStat :label="tx('Website clicks')" :value="compact(profile.stats.websiteClicks.value)" :delta="change(profile.stats.websiteClicks)" icon="link" tone="bg-violet-100 text-violet-700" />
          </div>
          <div v-if="searchShare != null" class="mt-4">
            <div class="flex h-2.5 overflow-hidden rounded-full bg-muted" role="img" :aria-label="tx('{search}% saw you on Google Search, {maps}% on Google Maps', { search: searchShare, maps: 100 - searchShare })">
              <span class="bg-primary" :style="{ width: `${searchShare}%` }" /><span class="bg-amber-400" :style="{ width: `${100 - searchShare}%` }" />
            </div>
            <p class="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-xs text-muted-foreground">
              <span class="flex items-center gap-1.5"><span class="h-2 w-2 rounded-full bg-primary" /><TextParts :text="tx('Google Search: {count} ({share}%)', { share: searchShare })"><template #count><b class="text-foreground">{{ profile.stats.searchViews.toLocaleString(uiTag()) }}</b></template></TextParts></span>
              <span class="flex items-center gap-1.5"><span class="h-2 w-2 rounded-full bg-amber-400" /><TextParts :text="tx('Google Maps: {count} ({share}%)', { share: 100 - searchShare })"><template #count><b class="text-foreground">{{ profile.stats.mapsViews.toLocaleString(uiTag()) }}</b></template></TextParts></span>
            </p>
          </div>
        </template>
        <p v-else class="text-sm text-muted-foreground">{{ tx('Google did not share numbers for this business. That usually means the profile is not verified yet.') }}</p>
      </DashCard>

      <DashCard v-if="profile.keywords" id="searches" class="mt-6" :title="tx('What people typed to find you')" :subtitle="tx('On Google Search and Maps in {month}. Use these words in your profile, posts and website.', { month: fmtMonth(profile.keywords.month) })">
        <ul class="grid gap-x-8 gap-y-2 sm:grid-cols-2">
          <li v-for="k in profile.keywords.items" :key="k.keyword" class="flex items-center justify-between gap-3 border-b border-border pb-2 text-sm">
            <span class="min-w-0 truncate font-semibold">{{ k.keyword }}</span>
            <span class="shrink-0 text-xs font-bold text-muted-foreground">{{ k.exact ? tx('{count} people', { count: k.count.toLocaleString(uiTag()) }) : tx('fewer than {count} people', { count: k.count }) }}</span>
          </li>
        </ul>
      </DashCard>

      <DashCard id="reviews" class="mt-6" :title="tx('Reviews')" :subtitle="reviewsLine">
        <template v-if="profile.reviewUrl" #action>
          <button type="button" class="inline-flex h-9 items-center gap-1.5 rounded-full border border-border px-3.5 text-xs font-bold hover:bg-muted" @click="copyReviewLink"><AppIcon :name="copied ? 'check' : 'copy'" class="h-3.5 w-3.5" />{{ copied ? tx('Link copied') : tx('Copy your review link') }}</button>
        </template>

        <p v-if="!profile.reviews" class="text-sm text-muted-foreground">{{ tx('Google did not share reviews for this business. That usually means the profile is not verified yet.') }}</p>
        <p v-else-if="!profile.reviews.items.length" class="text-sm text-muted-foreground">{{ tx('No reviews yet. Copy your review link and send it to happy customers: reviews are one of the strongest signals for Google Maps and for AI assistants.') }}</p>
        <template v-else>
        <template v-if="can('local.reply')">
          <p v-if="draftsOut" class="mb-3 rounded-xl bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-900">{{ allowances.usedUpText('review_reply') }} {{ tx('You can still write replies yourself.') }}</p>
          <p v-else-if="allowances.leftText('review_reply')" class="mb-3 text-xs text-muted-foreground">{{ tx('"Draft a reply with AI": {left}.', { left: allowances.leftText('review_reply') }) }}</p>
        </template>
        <div class="grid gap-4 lg:grid-cols-3">
          <div v-for="r in profile.reviews.items" :key="r.id" class="flex flex-col rounded-2xl border border-border p-4">
            <div class="flex items-center justify-between gap-2">
              <b class="min-w-0 truncate text-sm">{{ reviewerName(r.name) }}</b>
              <span class="shrink-0 text-sm text-amber-500" :aria-label="tx('{stars} out of 5 stars', { stars: r.stars })">{{ '★'.repeat(r.stars) }}<span class="text-zinc-300">{{ '★'.repeat(5 - r.stars) }}</span></span>
            </div>
            <p class="text-[11px] text-muted-foreground">{{ fmtWhen(r.at) }}</p>
            <p class="mt-2 whitespace-pre-line text-sm" :class="r.text ? 'text-muted-foreground' : 'italic text-muted-foreground/70'">{{ r.text || tx('Left a star rating without a comment.') }}</p>

            <!-- A reply being written -->
            <div v-if="drafts[r.id]" class="mt-3 flex flex-1 flex-col">
              <label class="sr-only" :for="`reply-${r.id}`">{{ tx('Your reply to {name}', { name: reviewerName(r.name) }) }}</label>
              <textarea :id="`reply-${r.id}`" v-model="drafts[r.id]!.text" rows="5" :disabled="drafts[r.id]!.drafting || drafts[r.id]!.posting" :placeholder="drafts[r.id]!.drafting ? tx('Writing a draft…') : tx('Write your reply')" class="w-full flex-1 rounded-xl border border-border bg-white p-3 text-sm outline-none focus:border-primary disabled:opacity-60" />
              <p v-if="drafts[r.id]!.error" role="alert" class="mt-2 text-xs font-semibold text-rose-600">{{ drafts[r.id]!.error }}</p>
              <div class="mt-3 flex flex-wrap gap-2">
                <button type="button" :disabled="drafts[r.id]!.drafting || drafts[r.id]!.posting || !drafts[r.id]!.text.trim()" class="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-full bg-primary px-3 text-xs font-bold text-white disabled:opacity-60" @click="postReply(r)"><AppIcon name="check" class="h-3.5 w-3.5" />{{ drafts[r.id]!.posting ? tx('Posting…') : tx('Approve & post') }}</button>
                <button type="button" :disabled="drafts[r.id]!.drafting || drafts[r.id]!.posting || draftsOut" :title="draftsOut ? allowances.usedUpText('review_reply') : allowances.leftText('review_reply')" class="inline-flex h-9 items-center gap-1.5 rounded-full border border-border px-3 text-xs font-bold hover:bg-muted disabled:opacity-60" @click="draftWithAi(r)"><AppIcon name="sparkle" class="h-3.5 w-3.5" />{{ drafts[r.id]!.drafting ? tx('Writing…') : drafts[r.id]!.text ? tx('New AI draft') : tx('AI draft') }}</button>
                <button type="button" :disabled="drafts[r.id]!.posting" class="inline-flex h-9 items-center rounded-full px-3 text-xs font-bold text-muted-foreground hover:bg-muted disabled:opacity-60" @click="cancelReply(r)">{{ tx('Cancel') }}</button>
              </div>
            </div>

            <!-- The reply that is on Google -->
            <div v-else-if="r.reply" class="mt-3 flex-1 rounded-xl bg-secondary/60 p-3 text-sm">
              <p class="flex items-center justify-between gap-2 text-[11px] font-bold" :class="r.reply.state === 'rejected' ? 'text-rose-600' : 'text-primary'">
                <span>{{ r.reply.state === 'rejected' ? tx('Google rejected this reply') : r.reply.state === 'pending' ? tx('Your reply · Google is checking it') : tx('Your reply') }}</span>
                <button v-if="can('local.reply')" type="button" class="font-bold text-muted-foreground hover:text-primary hover:underline" @click="openReply(r)">{{ tx('Edit') }}</button>
              </p>
              <p class="mt-1 whitespace-pre-line">{{ r.reply.text }}</p>
            </div>

            <!-- No reply yet -->
            <div v-else-if="can('local.reply')" class="mt-3 flex flex-1 flex-wrap items-end gap-2">
              <button type="button" :disabled="draftsOut" :title="draftsOut ? allowances.usedUpText('review_reply') : allowances.leftText('review_reply')" class="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-full bg-primary px-3 text-xs font-bold text-white disabled:opacity-60" @click="draftWithAi(r)"><AppIcon name="sparkle" class="h-3.5 w-3.5" />{{ tx('Draft a reply with AI') }}</button>
              <button type="button" class="inline-flex h-9 items-center rounded-full border border-border px-3 text-xs font-bold hover:bg-muted" @click="openReply(r)">{{ tx('Write it myself') }}</button>
            </div>
            <p v-else class="mt-3 text-xs text-muted-foreground">{{ tx('Not answered yet.') }}</p>
          </div>
        </div>
        </template>
      </DashCard>
    </template>
  </div>
</template>
