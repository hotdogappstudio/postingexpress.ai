<script setup lang="ts">
definePageMeta({ layout: 'app', middleware: 'auth' })

// One campaign, from what it is about to the finished drafts: the brief, the product and its photos
// (components/dash/CampaignProduct.vue), the picture (components/dash/CampaignPicture.vue), the idea
// (components/dash/CampaignIdeas.vue), which markets and networks, and the posts (components/dash/CampaignPosts.vue).
const route = useRoute()
const id = String(route.params.id)
const base = `/api/campaigns/${encodeURIComponent(id)}`
const { can } = useCan()
const { data, error: loadError, refresh } = await useFetch<Campaign>(base)
useSeoMeta({ title: () => tx('{brand} — PostingExpress.ai', { brand: data.value?.title ?? tx('Campaigns') }), robots: 'noindex' })

const missing = computed(() => loadError.value?.statusCode === 404)
const mayPost = computed(() => can('social.post') && !data.value?.brand.archived)
const jobs = computed(() => data.value?.ai.jobs ?? {})
const running = (kind: CampaignAiKind) => jobs.value[kind]?.status === 'running'

const notice = ref('')
const error = ref('')
const busy = ref('')
async function run(key: string, fn: () => Promise<unknown>, done: string) {
  busy.value = key
  error.value = ''
  notice.value = ''
  try {
    await fn()
    await refresh()
    notice.value = done
    return true
  } catch (err) {
    error.value = uploadProblemText(err)
    // Some of it may be done: two of three photos, for example.
    if (key === 'photos') await refresh()
    return false
  } finally {
    busy.value = ''
  }
}
const change = (key: string, body: Record<string, unknown>, done: string) => run(key, () => $fetch(base, { method: 'PATCH', body }), done)

// While the AI works, the page asks again every few seconds. It stops when the page is left.
let timer: ReturnType<typeof setTimeout> | undefined
const working = computed(() => running('product') || running('ideas') || running('posts') || running('picture'))
function wait() {
  clearTimeout(timer)
  if (working.value) timer = setTimeout(async () => { await refresh(); wait() }, 4000)
}
onMounted(() => watch(working, wait, { immediate: true }))
onBeforeUnmount(() => clearTimeout(timer))

// ---------- 1. What it is about ----------
const editing = ref(false)
const form = reactive({ title: '', brief: '', link: '' })
function openBrief() {
  Object.assign(form, { title: data.value!.title, brief: data.value!.brief, link: data.value!.link ?? '' })
  editing.value = true
}
async function saveBrief() {
  const parsed = campaignChangeSchema.safeParse(form)
  if (!parsed.success) { notice.value = ''; error.value = tx(parsed.error.issues[0]!.message); return }
  if (await change('brief', { ...form }, tx('Saved.'))) editing.value = false
}
async function removeCampaign() {
  if (!confirm(tx('Delete this campaign and all its posts? This cannot be undone.'))) return
  if (await run('remove', async () => { await $fetch(base, { method: 'DELETE' }); await navigateTo('/app/campaigns') }, '')) return
}

// ---------- Kept as a template ----------
const keep = reactive({ open: false, title: '' })
async function saveTemplate() {
  const parsed = saveTemplateSchema.safeParse(keep)
  if (!parsed.success) { fail(tx(parsed.error.issues[0]!.message)); return }
  if (await run('template', () => $fetch(`${base}/template`, { method: 'POST', body: parsed.data }), tx('Saved as a template. You find it on the Campaigns page.'))) keep.open = false
}

/** Is there anything to write about: words of the owner, or the report on the photos? */
const subject = computed(() => !!(data.value?.brief || data.value?.confirmed || data.value?.product))

// ---------- 5. Which posts ----------
const marketName = (m: { country: string; language: string }) => `${countryLabel(m.country)} · ${marketLanguageName(m.language)}`
// A campaign from a template starts with the markets and networks of the template, as far as they are still there.
const from = data.value?.writeFor
const fromMarkets = data.value?.markets.filter(m => from?.markets.some(x => x.country === m.country && x.language === m.language)) ?? []
const chosen = reactive({ markets: (fromMarkets.length ? fromMarkets : data.value?.markets ?? []).map(m => m.id), networks: [...(from?.networks.length ? from.networks : FIRST_POST_NETWORKS)] as PostNetwork[] })
const has = (m: { country: string; language: string }, network: PostNetwork) => !!data.value?.posts.some(p => p.country === m.country && p.language === m.language && p.network === network)
const toWrite = computed(() => data.value?.markets.filter(m => chosen.markets.includes(m.id)).reduce((n, m) => n + chosen.networks.filter(x => !has(m, x)).length, 0) ?? 0)
const write = () => run('posts', () => $fetch(`${base}/posts`, { method: 'POST', body: chosen }), '')
const writingAll = computed(() => running('posts') && !jobs.value.posts?.post)

const own = reactive({ open: false, market: '', network: 'instagram' as PostNetwork, text: '' })
function openOwn() {
  Object.assign(own, { open: true, market: data.value!.markets[0]?.id ?? '', text: '' })
}
async function saveOwn() {
  const parsed = ownPostSchema.safeParse(own)
  if (!parsed.success) { notice.value = ''; error.value = tx(parsed.error.issues[0]!.message); return }
  if (await run('own', () => $fetch(`${base}/posts/own`, { method: 'POST', body: parsed.data }), tx('The post was added.'))) own.open = false
}

const productTyped = ref(false)
const offerTyped = ref(false)
const postsTyped = ref(false)
const fail = (text: string) => { notice.value = ''; error.value = text }
const unsaved = computed(() => editing.value || productTyped.value || offerTyped.value || postsTyped.value || (own.open && !!own.text.trim()))
onBeforeRouteLeave(() => !unsaved.value || busy.value === 'remove' || confirm(tx('You have changes that are not saved. Leave this page?')))

const field = 'mt-1.5 w-full rounded-xl border border-border bg-cream/50 px-3.5 text-sm outline-none focus:border-primary disabled:opacity-70'
const label = 'text-xs font-bold text-muted-foreground'
const primary = 'inline-flex h-11 items-center gap-2 rounded-full bg-primary px-6 text-sm font-bold text-white disabled:opacity-50'
const second = 'inline-flex h-11 items-center gap-2 rounded-full border border-border bg-white px-5 text-sm font-bold hover:border-primary hover:text-primary disabled:opacity-60'
const plain = 'inline-flex h-11 items-center rounded-full px-4 text-sm font-bold text-muted-foreground hover:bg-muted'
const pill = 'inline-flex min-h-10 cursor-pointer items-center rounded-full border bg-white px-4 py-2 text-sm font-semibold transition focus-within:ring-2 focus-within:ring-primary/40'
const spinner = 'h-5 w-5 shrink-0 animate-spin rounded-full border-2 border-primary/30 border-t-primary'
</script>

<template>
  <div>
    <NuxtLink to="/app/campaigns" class="mb-3 inline-flex items-center gap-1 text-sm font-bold text-muted-foreground hover:text-primary"><AppIcon name="arrow" class="h-4 w-4 rotate-180" />{{ tx('Campaigns') }}</NuxtLink>
    <DashPageHeader hub="campaigns" :title="data?.title ?? tx('Campaign')" :description="data ? tx('For {brand}. Nothing is posted from here: you read every post first.', { brand: data.brand.name }) : ''">
      <template v-if="data && mayPost && !keep.open" #actions>
        <button type="button" :disabled="!!busy" class="inline-flex h-10 items-center gap-1.5 rounded-full border border-border bg-white px-4 text-sm font-bold hover:border-primary hover:text-primary disabled:opacity-60" @click="Object.assign(keep, { open: true, title: data.title })"><AppIcon name="copy" class="h-4 w-4" />{{ tx('Save as a template') }}</button>
      </template>
    </DashPageHeader>

    <DashCard v-if="loadError || !data">
      <p role="alert" class="text-sm font-semibold text-rose-600">{{ missing ? tx('We could not find this campaign.') : tx('We could not load this campaign. Please refresh the page.') }}</p>
    </DashCard>

    <div v-else class="space-y-6">
      <p v-if="data.brand.archived" class="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900">{{ tx('This brand is archived. Restore it before you change it.') }}</p>
      <p v-else-if="!mayPost" class="rounded-xl bg-muted/60 px-4 py-3 text-sm text-muted-foreground">{{ tx('You can look at campaigns. Ask the account owner if you need to make them.') }}</p>
      <p v-if="notice" role="status" class="rounded-xl bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-800">{{ notice }}</p>
      <p v-if="error" role="alert" class="rounded-xl bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-700 [overflow-wrap:anywhere]">{{ error }}</p>
      <p v-if="!data.ai.ready && mayPost" class="rounded-xl bg-muted/60 px-4 py-3 text-sm text-muted-foreground">{{ tx('Our AI is not switched on yet. You can already add a picture and write the posts yourself.') }}</p>

      <DashCard v-if="keep.open" :title="tx('Save as a template')" :subtitle="tx('To start new campaigns like this one: its words, pictures, idea, posts, markets and networks. Not the offer and not the days.')">
        <form class="flex flex-wrap items-end gap-2" novalidate @submit.prevent="saveTemplate">
          <label class="min-w-0 flex-1 basis-64"><span :class="label">{{ tx('Name of the template') }}</span><input v-model="keep.title" type="text" maxlength="120" :disabled="!!busy" :class="field" class="h-11"></label>
          <button type="submit" :disabled="!!busy" :class="primary">{{ busy === 'template' ? tx('Saving…') : tx('Save') }}</button>
          <button type="button" :disabled="!!busy" :class="plain" @click="keep.open = false">{{ tx('Cancel') }}</button>
        </form>
      </DashCard>

      <!-- 1 -->
      <DashCard :title="tx('1. What it is about')">
        <template v-if="mayPost && !editing" #action>
          <div class="flex gap-1">
            <button type="button" :disabled="!!busy" class="inline-flex h-8 items-center rounded-full px-3 text-xs font-bold hover:bg-muted disabled:opacity-60" @click="openBrief">{{ tx('Edit') }}</button>
            <button type="button" :disabled="!!busy" class="inline-flex h-8 items-center rounded-full px-3 text-xs font-bold text-muted-foreground hover:bg-muted disabled:opacity-60" @click="removeCampaign">{{ tx('Delete') }}</button>
          </div>
        </template>
        <form v-if="editing" class="max-w-2xl space-y-4" novalidate @submit.prevent="saveBrief">
          <label class="block"><span :class="label">{{ tx('Name of the campaign') }}</span>
            <input v-model="form.title" type="text" maxlength="120" :disabled="!!busy" :class="field" class="h-11"></label>
          <label class="block"><span :class="label">{{ tx('What do you want to post about?') }}</span>
            <textarea v-model="form.brief" rows="5" :maxlength="MAX_CAMPAIGN_BRIEF" :disabled="!!busy" :class="field" class="py-2.5" /></label>
          <label class="block"><span :class="label">{{ tx('Link to put in the posts') }} {{ tx('(optional)') }}</span>
            <input v-model="form.link" type="text" inputmode="url" autocapitalize="none" spellcheck="false" maxlength="500" :disabled="!!busy" placeholder="yourshop.com/product" :class="field" class="h-11"></label>
          <p v-if="data.posts.length" class="text-xs text-amber-800">{{ tx('Posts that are already written do not change by themselves.') }}</p>
          <div class="flex flex-wrap gap-2">
            <button type="submit" :disabled="!!busy" :class="primary">{{ busy === 'brief' ? tx('Saving…') : tx('Save') }}</button>
            <button type="button" :disabled="!!busy" :class="plain" @click="editing = false">{{ tx('Cancel') }}</button>
          </div>
        </form>
        <div v-else class="text-sm [overflow-wrap:anywhere]">
          <p v-if="data.brief" class="whitespace-pre-line">{{ data.brief }}</p>
          <p v-else class="text-muted-foreground">{{ data.product ? tx('You wrote nothing here. The posts follow the report on your photos.') : tx('Say what you want to post about, or have the AI look at your photos first.') }}</p>
          <p v-if="data.link" class="mt-2"><a :href="data.link" target="_blank" rel="noopener noreferrer nofollow" class="font-semibold text-primary hover:underline">{{ data.link }}</a></p>
          <PageText v-if="!data.brand.facts" tag="p" class="mt-3 text-xs text-amber-800" :text="tx('This brand has no products or facts yet, so the AI knows only what is written here. [Add them in the Brand Brain](/app/brands/{id}?part=facts).', { id: data.brand.id })" />
        </div>
      </DashCard>

      <!-- 2 -->
      <DashCampaignProduct :campaign="data" :base="base" :may-post="mayPost" :busy="busy" :run="run" @typed="productTyped = $event" />

      <!-- 3 -->
      <DashCampaignPicture :campaign="data" :base="base" :may-post="mayPost" :busy="busy" :run="run" />

      <!-- 4 -->
      <DashCampaignIdeas v-if="data.ai.ready || data.ideas.length" :campaign="data" :base="base" :may-post="mayPost" :subject="subject" :busy="busy" :run="run" @typed="offerTyped = $event" />

      <!-- 5 -->
      <DashCard v-if="mayPost" :title="tx('5. Write the posts')">
        <PageText v-if="!data.markets.length" tag="p" class="text-sm text-muted-foreground" :text="tx('Posts are written for a market: a country and a language. [Add a market in the Brand Brain](/app/brands/{id}?part=markets) first.', { id: data.brand.id })" />
        <template v-else>
          <p v-if="jobs.posts?.status === 'failed'" role="alert" class="mb-3 text-sm font-semibold text-rose-600">{{ tx(jobs.posts.error ?? 'Something went wrong while the AI was working. Please try again.') }}</p>
          <p v-else-if="jobs.posts?.missed.length" role="alert" class="mb-3 text-sm font-semibold text-rose-600">{{ tx('Not everything was written for: {markets}. Press the button again for what is missing.', { markets: jobs.posts.missed.map(marketName).join(', ') }) }}</p>
          <p v-if="writingAll" class="flex items-center gap-3 text-sm text-muted-foreground"><span :class="spinner" aria-hidden="true" />{{ tx('Writing your posts… This takes about a minute. You can leave this page and come back.') }}</p>
          <template v-else>
            <template v-if="data.ai.ready">
              <fieldset :disabled="!!busy"><legend :class="label">{{ tx('Markets') }}</legend>
                <div class="mt-2 flex flex-wrap gap-2"><label v-for="m in data.markets" :key="m.id" :class="[pill, chosen.markets.includes(m.id) ? 'border-primary !bg-secondary text-primary' : 'border-border hover:border-primary']"><input v-model="chosen.markets" type="checkbox" :value="m.id" class="sr-only">{{ marketName(m) }}</label></div>
              </fieldset>
              <fieldset :disabled="!!busy" class="mt-4"><legend :class="label">{{ tx('Networks') }}</legend>
                <div class="mt-2 flex flex-wrap gap-2"><label v-for="n in POST_NETWORK_IDS" :key="n" :class="[pill, chosen.networks.includes(n) ? 'border-primary !bg-secondary text-primary' : 'border-border hover:border-primary']"><input v-model="chosen.networks" type="checkbox" :value="n" class="sr-only">{{ postNetworkName(n) }}</label></div>
              </fieldset>
            </template>
            <div class="flex flex-wrap items-center gap-2" :class="data.ai.ready ? 'mt-5' : ''">
              <button v-if="data.ai.ready" type="button" :disabled="!!busy || !toWrite || running('posts') || !subject" :class="primary" @click="write"><AppIcon name="sparkle" class="h-4 w-4" />{{ toWrite === 1 ? tx('Write {count} post', { count: toWrite }) : tx('Write {count} posts', { count: toWrite }) }}</button>
              <button v-if="!own.open" type="button" :disabled="!!busy" :class="second" @click="openOwn"><AppIcon name="pen" class="h-4 w-4" />{{ tx('Write one myself') }}</button>
            </div>
            <p v-if="data.ai.ready && !subject" class="mt-2 text-xs text-amber-800">{{ tx('Say what you want to post about, or have the AI look at your photos first.') }}</p>
            <p v-if="data.ai.ready" class="mt-2 text-xs text-muted-foreground">{{ tx('{left} posts left this month.', { left: data.ai.left.posts }) }}</p>
            <form v-if="own.open" class="mt-5 max-w-2xl space-y-4 rounded-2xl bg-muted/40 p-4" novalidate @submit.prevent="saveOwn">
              <div class="flex flex-wrap gap-3">
                <label class="min-w-0 flex-1 basis-48"><span :class="label">{{ tx('Market') }}</span><select v-model="own.market" :disabled="!!busy" :class="field" class="h-11 !bg-white"><option v-for="m in data.markets" :key="m.id" :value="m.id">{{ marketName(m) }}</option></select></label>
                <label class="min-w-0 flex-1 basis-48"><span :class="label">{{ tx('Network') }}</span><select v-model="own.network" :disabled="!!busy" :class="field" class="h-11 !bg-white"><option v-for="n in POST_NETWORK_IDS" :key="n" :value="n">{{ postNetworkName(n) }}</option></select></label>
              </div>
              <label class="block"><span :class="label">{{ tx('Your post') }}</span><textarea v-model="own.text" rows="6" maxlength="5000" :disabled="!!busy" :class="field" class="!bg-white py-2.5" /></label>
              <div class="flex flex-wrap gap-2">
                <button type="submit" :disabled="!!busy" :class="primary">{{ busy === 'own' ? tx('Saving…') : tx('Add') }}</button>
                <button type="button" :disabled="!!busy" :class="plain" @click="own.open = false">{{ tx('Cancel') }}</button>
              </div>
            </form>
          </template>
        </template>
      </DashCard>

      <!-- 6 -->
      <DashCampaignPosts v-if="data.posts.length" :campaign="data" :base="base" :may-post="mayPost" :busy="busy" :run="run" @typed="postsTyped = $event" @fail="fail" />
    </div>
  </div>
</template>
