<script setup lang="ts">
const props = defineProps<{
  domain: string
  canEdit: boolean
  /** The website has pages we can learn the brand from: a full scan's, or its content reading's. */
  scanned: boolean
  /**
   * Where the website's content reading stands (see useContentReading). Null for a website that works from its
   * full scans. A website AI Content works on without SEO & GEO Scan is read for the writer instead of scanned,
   * and that reading writes its Brand DNA: no scan is asked for here.
   */
  reading?: ContentReadingState | null
}>()
const setup = defineModel<ContentSetup | null>({ required: true })

const profile = computed(() => setup.value?.profile ?? null)
const brief = computed(() => setup.value?.brief ?? null)
const saved = computed(() => !!brief.value)
// The Target audience is part of the bigger plans (see PLAN_EXTRAS). On the others the server sends none, saves none
// and does not write articles for it, so the row only says which plans have it.
const { account } = useAuth()
const audienceInPlan = computed(() => planIncludes(account.value?.plan ?? 'starter', 'personas'))

/** What the form shows: the saved Brand DNA, else what we read from the website, for the owner to confirm. */
function derive(): ContentBrief {
  const b = brief.value
  const p = profile.value
  return {
    coreProduct: b?.coreProduct ?? p?.suggestedCoreProduct ?? '',
    focus: b?.focus ?? '',
    audience: b?.audience ?? p?.audience ?? '',
    avoid: b?.avoid ?? '',
    language: selectedArticleLanguage(setup.value),
    voice: b?.voice || p?.voice || '',
    serviceArea: b?.serviceArea || setup.value?.business?.serviceArea || p?.serviceArea || '',
    themes: b?.themes?.length ? [...b.themes] : [...(p?.themes ?? [])],
    createImages: b?.createImages ?? true
  }
}

const draft = reactive<ContentBrief>(derive())
const editing = ref<string | null>(null)
const open = ref(true)
watch([brief, profile, () => setup.value?.business, () => setup.value?.defaultLanguage], () => { if (!editing.value) Object.assign(draft, derive()) }, { immediate: true })

let before: ContentBrief | null = null
function edit(row: string) {
  before = JSON.parse(JSON.stringify(draft))
  editing.value = row
  error.value = ''
}
function cancel() {
  if (before) Object.assign(draft, before)
  editing.value = null
}

const saving = ref(false)
/** "Read my website" is running (this card's own button). Not the content reading: that one is `siteReading`. */
const reading = ref(false)
/** Where the website's content reading stands (the `reading` prop, under a name the busy flag above does not hide). */
const siteReading = computed(() => props.reading ?? null)
const error = ref('')
const notice = ref('')

async function save() {
  error.value = ''
  notice.value = ''
  if (draft.coreProduct.trim().length < 3) { error.value = tx('Tell us your business type or core product first.'); editing.value = 'business'; return }
  saving.value = true
  try {
    setup.value = await $fetch<ContentSetup>('/api/content-setup/brief', { method: 'PUT', body: { domain: props.domain, ...draft } })
    editing.value = null
    notice.value = tx('Brand DNA saved. New topics and articles follow it.')
  } catch (err) {
    error.value = apiErrorMessage(err)
  } finally {
    saving.value = false
  }
}

// "Read my website again" asks the AI, so it has a monthly number (see ACTION_LIMITS). The first reading of a
// website is not counted.
const allowances = useAllowances()
const readOut = computed(() => allowances.usedUp('website_read'))

async function readWebsite() {
  error.value = ''
  reading.value = true
  try {
    setup.value = await $fetch<ContentSetup>('/api/content-setup/read', { method: 'POST', body: { domain: props.domain } })
    // A fresh read should refill anything the owner has not saved.
    if (!saved.value) Object.assign(draft, derive())
  } catch (err) {
    error.value = apiErrorMessage(err)
  } finally {
    reading.value = false
    allowances.refresh()
  }
}

// The first time someone opens this for a scanned website, read it right away so they see what we found.
const autoRead = new Set<string>()
watch(() => [setup.value, props.domain] as const, ([s, d]) => {
  if (s && !s.profile && props.canEdit && props.scanned && !autoRead.has(d)) {
    autoRead.add(d)
    readWebsite()
  }
}, { immediate: true })

// Key themes
const newTheme = ref('')
function addTheme() {
  const t = newTheme.value.trim()
  if (t && !draft.themes.includes(t) && draft.themes.length < 30) draft.themes.push(t)
  newTheme.value = ''
}
const removeTheme = (t: string) => { draft.themes = draft.themes.filter(x => x !== t) }

async function toggleImages() {
  draft.createImages = !draft.createImages
  if (saved.value) await save()
}
async function setLanguage() {
  if (saved.value) await save()
}

const languageLabel = computed(() => languages.find(l => l.english === draft.language)?.native ?? draft.language)
const fmt = (iso: string) => new Date(iso).toLocaleDateString(uiTag(), { day: 'numeric', month: 'short' })
const staleDays = computed(() => setup.value?.briefUpdatedAt ? Math.floor((Date.now() - new Date(setup.value.briefUpdatedAt).getTime()) / 86400_000) : 0)
const field = 'mt-2 w-full rounded-xl border border-border bg-white p-3 text-sm outline-none focus:border-primary'
</script>

<template>
  <DashCard id="brief" :title="tx('Brand DNA')" :subtitle="profile ? tx('We learned your brand from {domain}. You can adjust it any time.', { domain }) : tx('We learn your brand from your website. You can adjust it any time.')">
    <template #action>
      <div v-if="canEdit && profile" class="flex flex-col items-end gap-1">
        <button type="button" :disabled="reading || readOut" :title="readOut ? allowances.usedUpText('website_read') : ''" class="inline-flex h-8 items-center gap-1.5 rounded-full border border-border bg-white px-3 text-xs font-bold hover:bg-muted disabled:opacity-60" @click="readWebsite">
          <AppIcon name="refresh" class="h-3.5 w-3.5" :class="reading && 'animate-spin'" />{{ reading ? tx('Reading…') : tx('Read my website again') }}
        </button>
        <p v-if="readOut" class="max-w-[16rem] text-right text-[11px] font-semibold text-amber-800">{{ allowances.usedUpText('website_read') }}</p>
        <p v-else-if="allowances.leftText('website_read')" class="text-[11px] text-muted-foreground">{{ allowances.leftText('website_read') }}</p>
      </div>
    </template>

    <p v-if="error" role="alert" class="mb-4 rounded-xl bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-600">{{ error }}</p>
    <p v-if="notice" role="status" class="mb-4 rounded-xl bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-700">{{ notice }}</p>

    <div v-if="reading && !profile" class="flex items-center gap-3 rounded-2xl bg-cream/60 p-4 text-sm">
      <span class="h-5 w-5 shrink-0 animate-spin rounded-full border-2 border-secondary border-t-primary" />
      {{ tx('Reading your website and products. This takes about 20–40 seconds…') }}
    </div>

    <template v-else>
      <div v-if="!profile" class="mb-4 rounded-2xl bg-cream/60 p-4 text-sm text-muted-foreground">
        <!-- Read for the writer instead of scanned: grey while we read it, red when the reading failed. -->
        <template v-if="siteReading && siteReading.status !== 'ready'">
          <DashContentReading :reading="siteReading" :can-edit="canEdit" />
          <p class="mt-2">{{ tx('We learn your brand from your pages and products. You can also fill it in yourself below.') }}</p>
        </template>
        <!-- The reading is there, and it is writing the Brand DNA now. -->
        <p v-else-if="siteReading && !scanned" role="status" class="flex items-center gap-3">
          <span class="h-5 w-5 shrink-0 animate-spin rounded-full border-2 border-secondary border-t-primary" />
          {{ tx('Reading your website and products. This takes about 20–40 seconds…') }}
        </p>
        <template v-else-if="!scanned">{{ tx("Run a full scan first and we'll learn your brand from your pages and products. You can also fill it in yourself below.") }}</template>
        <TextParts v-else :text="tx('We haven\'t read your website yet. {button} or fill it in yourself below.')">
          <template #button><button v-if="canEdit" type="button" class="ml-1 font-bold text-primary underline" @click="readWebsite">{{ tx('Read it now') }}</button></template>
        </TextParts>
      </div>
      <div v-if="!saved && canEdit" class="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-primary/30 bg-secondary/60 px-4 py-3 text-sm">
        <p class="flex items-start gap-2"><AppIcon name="sparkle" class="mt-0.5 h-4 w-4 shrink-0 text-primary" />{{ profile ? tx('This is what we understood from your website. Check each row, then confirm.') : tx('Fill in at least your business type, then save.') }} {{ tx('Articles and Autopilot start once it is saved.') }}</p>
        <button type="button" :disabled="saving" class="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full bg-primary px-4 text-xs font-bold text-white shadow-pop hover:brightness-110 disabled:opacity-60" @click="save">
          <span v-if="saving" class="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white/40 border-t-white" />{{ tx('Looks right, save') }}
        </button>
      </div>
      <p v-else-if="saved && staleDays >= 30" class="mb-4 rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-900">{{ tx('Your Brand DNA was last saved {days} days ago. Is it still right?', { days: staleDays }) }}</p>

      <div class="overflow-hidden rounded-2xl border border-border">
        <!-- Content language -->
        <div class="flex items-center justify-between gap-3 px-4 py-3">
          <div class="flex min-w-0 items-center gap-3">
            <span class="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-secondary text-primary"><AppIcon name="globe" class="h-4 w-4" /></span>
            <div class="min-w-0">
              <p class="text-sm font-extrabold">{{ tx('Content language') }}</p>
              <p class="truncate text-xs text-muted-foreground">{{ languageLabel }}</p>
            </div>
          </div>
          <div class="flex items-center gap-2">
            <select v-if="open && canEdit" v-model="draft.language" :disabled="saving" class="h-9 rounded-xl border border-border bg-white px-3 text-sm outline-none focus:border-primary" :aria-label="tx('Content language')" @change="setLanguage">
              <option v-for="l in languages" :key="l.code" :value="l.english">{{ l.native }}</option>
            </select>
            <button type="button" class="grid h-8 w-8 place-items-center rounded-full hover:bg-muted" :aria-label="open ? tx('Collapse') : tx('Expand')" :aria-expanded="open" @click="open = !open"><AppIcon name="chevron" class="h-4 w-4 transition" :class="open && 'rotate-180'" /></button>
          </div>
        </div>

        <template v-if="open">
          <!-- Business type -->
          <section class="border-t border-border px-4 py-4">
            <div class="flex items-center justify-between gap-3">
              <h3 class="text-sm font-extrabold">{{ tx('Business type') }}</h3>
              <button v-if="canEdit && editing !== 'business'" type="button" class="inline-flex h-7 items-center rounded-full border border-border bg-white px-3 text-xs font-bold hover:bg-muted" @click="edit('business')">{{ tx('Edit') }}</button>
            </div>
            <template v-if="editing === 'business'">
              <label class="mt-2 block text-xs font-bold">{{ tx('Core product or service') }}
                <input v-model="draft.coreProduct" type="text" maxlength="300" :placeholder="tx('e.g. Baby car seats and strollers')" class="mt-1 h-10 w-full rounded-xl border border-border bg-white px-3 text-sm font-normal outline-none focus:border-primary">
              </label>
              <label class="mt-3 block text-xs font-bold">{{ tx('Focus for the next 30 days') }} <span class="font-semibold text-muted-foreground">{{ tx('(optional)') }}</span>
                <textarea v-model="draft.focus" rows="2" maxlength="600" :placeholder="tx('e.g. Christmas gift sets, 15% off until 25 Dec.')" :class="field" class="font-normal" />
              </label>
              <div class="mt-3 flex gap-2">
                <button type="button" :disabled="saving" class="inline-flex h-9 items-center gap-1.5 rounded-full bg-primary px-4 text-sm font-bold text-white hover:brightness-110 disabled:opacity-60" @click="save"><span v-if="saving" class="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />{{ tx('Save') }}</button>
                <button type="button" class="inline-flex h-9 items-center rounded-full px-4 text-sm font-bold text-muted-foreground hover:bg-muted" @click="cancel">{{ tx('Cancel') }}</button>
              </div>
            </template>
            <template v-else>
              <p v-if="profile?.summary" class="mt-2 text-sm leading-relaxed text-foreground/90">{{ profile.summary }}</p>
              <p class="mt-2 text-sm"><b>{{ draft.coreProduct || tx('Not set yet') }}</b><span v-if="profile?.businessType" class="text-muted-foreground"> · {{ profile.businessType }}</span></p>
              <p v-if="draft.focus" class="mt-1 text-sm text-muted-foreground"><b class="text-foreground">{{ tx('Focus:') }}</b> {{ draft.focus }}</p>
              <ul v-if="profile?.offerings.length" class="mt-3 flex flex-wrap gap-1.5">
                <li v-for="o in profile.offerings.slice(0, 12)" :key="o.name" class="rounded-full bg-secondary px-2.5 py-1 text-xs font-bold text-primary" :title="o.detail">{{ o.name }}</li>
              </ul>
            </template>
          </section>

          <!-- Brand voice -->
          <section class="border-t border-border px-4 py-4">
            <div class="flex items-center justify-between gap-3">
              <h3 class="text-sm font-extrabold">{{ tx('Brand voice & tone') }}</h3>
              <button v-if="canEdit && editing !== 'voice'" type="button" class="inline-flex h-7 items-center rounded-full border border-border bg-white px-3 text-xs font-bold hover:bg-muted" @click="edit('voice')">{{ tx('Edit') }}</button>
            </div>
            <template v-if="editing === 'voice'">
              <textarea v-model="draft.voice" rows="3" maxlength="1200" :placeholder="tx('e.g. Caring, modern and efficient. Speaks like a knowledgeable friend.')" :class="field" />
              <div class="mt-3 flex gap-2">
                <button type="button" :disabled="saving" class="inline-flex h-9 items-center gap-1.5 rounded-full bg-primary px-4 text-sm font-bold text-white hover:brightness-110 disabled:opacity-60" @click="save"><span v-if="saving" class="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />{{ tx('Save') }}</button>
                <button type="button" class="inline-flex h-9 items-center rounded-full px-4 text-sm font-bold text-muted-foreground hover:bg-muted" @click="cancel">{{ tx('Cancel') }}</button>
              </div>
            </template>
            <p v-else class="mt-2 text-sm leading-relaxed text-foreground/90">{{ draft.voice || tx('Not set. Articles use a friendly tone.') }}</p>
          </section>

          <!-- Target audience -->
          <section v-if="!audienceInPlan" class="border-t border-border px-4 py-4">
            <h3 class="flex items-center gap-1.5 text-sm font-extrabold"><AppIcon name="lock" class="h-3.5 w-3.5 text-muted-foreground" />{{ tx('Target audience') }}</h3>
            <p class="mt-2 text-sm text-muted-foreground">
              {{ tx('Articles written for the customers you want to reach are part of the {plans} plans.', { plans: plansWith('personas', tx) }) }}
              <NuxtLink to="/app/billing" class="font-bold text-primary hover:underline">{{ tx('See plans') }}</NuxtLink>
            </p>
          </section>
          <section v-else class="border-t border-border px-4 py-4">
            <div class="flex items-center justify-between gap-3">
              <h3 class="text-sm font-extrabold">{{ tx('Target audience') }}</h3>
              <button v-if="canEdit && editing !== 'audience'" type="button" class="inline-flex h-7 items-center rounded-full border border-border bg-white px-3 text-xs font-bold hover:bg-muted" @click="edit('audience')">{{ tx('Edit') }}</button>
            </div>
            <template v-if="editing === 'audience'">
              <textarea v-model="draft.audience" rows="3" maxlength="1200" :placeholder="tx('e.g. Expecting parents and new parents in Hong Kong')" :class="field" />
              <div class="mt-3 flex gap-2">
                <button type="button" :disabled="saving" class="inline-flex h-9 items-center gap-1.5 rounded-full bg-primary px-4 text-sm font-bold text-white hover:brightness-110 disabled:opacity-60" @click="save"><span v-if="saving" class="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />{{ tx('Save') }}</button>
                <button type="button" class="inline-flex h-9 items-center rounded-full px-4 text-sm font-bold text-muted-foreground hover:bg-muted" @click="cancel">{{ tx('Cancel') }}</button>
              </div>
            </template>
            <p v-else class="mt-2 text-sm leading-relaxed text-foreground/90">{{ draft.audience || tx('Not set.') }}</p>
          </section>

          <!-- Service area -->
          <section class="border-t border-border px-4 py-4">
            <div class="flex items-center justify-between gap-3">
              <h3 class="text-sm font-extrabold">{{ tx('Service area') }} <span class="ml-1 rounded-full bg-muted px-2 py-0.5 text-[10px] font-bold text-muted-foreground">{{ tx('Optional') }}</span></h3>
              <button v-if="canEdit && editing !== 'area'" type="button" class="inline-flex h-7 items-center rounded-full border border-border bg-white px-3 text-xs font-bold hover:bg-muted" @click="edit('area')">{{ tx('Edit') }}</button>
            </div>
            <template v-if="editing === 'area'">
              <input v-model="draft.serviceArea" type="text" maxlength="300" :placeholder="tx('e.g. Hong Kong & Macau')" class="mt-2 h-10 w-full rounded-xl border border-border bg-white px-3 text-sm outline-none focus:border-primary">
              <div class="mt-3 flex gap-2">
                <button type="button" :disabled="saving" class="inline-flex h-9 items-center gap-1.5 rounded-full bg-primary px-4 text-sm font-bold text-white hover:brightness-110 disabled:opacity-60" @click="save"><span v-if="saving" class="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />{{ tx('Save') }}</button>
                <button type="button" class="inline-flex h-9 items-center rounded-full px-4 text-sm font-bold text-muted-foreground hover:bg-muted" @click="cancel">{{ tx('Cancel') }}</button>
              </div>
            </template>
            <p v-else class="mt-2 text-sm text-foreground/90">{{ draft.serviceArea || tx('Not set.') }}</p>
          </section>

          <!-- Topics to avoid -->
          <section class="border-t border-border px-4 py-4">
            <div class="flex items-center justify-between gap-3">
              <h3 class="text-sm font-extrabold">{{ tx('Topics to avoid') }} <span class="ml-1 rounded-full bg-muted px-2 py-0.5 text-[10px] font-bold text-muted-foreground">{{ tx('Optional') }}</span></h3>
              <button v-if="canEdit && editing !== 'avoid'" type="button" class="inline-flex h-7 items-center rounded-full border border-border bg-white px-3 text-xs font-bold hover:bg-muted" @click="edit('avoid')">{{ tx('Edit') }}</button>
            </div>
            <template v-if="editing === 'avoid'">
              <textarea v-model="draft.avoid" rows="2" maxlength="600" :placeholder="tx('e.g. Competitor names, medical claims')" :class="field" />
              <div class="mt-3 flex gap-2">
                <button type="button" :disabled="saving" class="inline-flex h-9 items-center gap-1.5 rounded-full bg-primary px-4 text-sm font-bold text-white hover:brightness-110 disabled:opacity-60" @click="save"><span v-if="saving" class="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />{{ tx('Save') }}</button>
                <button type="button" class="inline-flex h-9 items-center rounded-full px-4 text-sm font-bold text-muted-foreground hover:bg-muted" @click="cancel">{{ tx('Cancel') }}</button>
              </div>
            </template>
            <p v-else class="mt-2 text-sm text-foreground/90">{{ draft.avoid || tx('Nothing to avoid.') }}</p>
          </section>

          <!-- Key themes -->
          <section class="border-t border-border px-4 py-4">
            <div class="flex items-center justify-between gap-3">
              <h3 class="text-sm font-extrabold">{{ tx('Key themes') }}</h3>
              <button v-if="canEdit && editing !== 'themes'" type="button" class="inline-flex h-7 items-center rounded-full border border-border bg-white px-3 text-xs font-bold hover:bg-muted" @click="edit('themes')">{{ tx('Edit') }}</button>
            </div>
            <ul class="mt-2 flex flex-wrap gap-1.5">
              <li v-for="t in draft.themes" :key="t" class="inline-flex items-center gap-1 rounded-full bg-secondary px-2.5 py-1 text-xs font-bold text-primary">
                {{ t }}
                <button v-if="editing === 'themes'" type="button" class="grid h-4 w-4 place-items-center rounded-full hover:bg-white" :aria-label="tx('Remove {name}', { name: t })" @click="removeTheme(t)"><AppIcon name="x" class="h-3 w-3" /></button>
              </li>
              <li v-if="!draft.themes.length" class="text-sm text-muted-foreground">{{ tx('No themes yet.') }}</li>
            </ul>
            <template v-if="editing === 'themes'">
              <form class="mt-3 flex gap-2" @submit.prevent="addTheme">
                <input v-model="newTheme" type="text" maxlength="80" :placeholder="tx('Add a theme and press Enter')" class="h-10 min-w-0 flex-1 rounded-xl border border-border bg-white px-3 text-sm outline-none focus:border-primary">
                <button type="submit" class="inline-flex h-10 items-center gap-1 rounded-full border border-border bg-white px-4 text-sm font-bold hover:bg-muted"><AppIcon name="plus" class="h-4 w-4" />{{ tx('Add') }}</button>
              </form>
              <div class="mt-3 flex gap-2">
                <button type="button" :disabled="saving" class="inline-flex h-9 items-center gap-1.5 rounded-full bg-primary px-4 text-sm font-bold text-white hover:brightness-110 disabled:opacity-60" @click="save"><span v-if="saving" class="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />{{ tx('Save') }}</button>
                <button type="button" class="inline-flex h-9 items-center rounded-full px-4 text-sm font-bold text-muted-foreground hover:bg-muted" @click="cancel">{{ tx('Cancel') }}</button>
              </div>
            </template>
          </section>

          <!-- Images -->
          <section class="flex items-center justify-between gap-4 border-t border-border px-4 py-4">
            <div>
              <h3 class="text-sm font-extrabold">{{ tx('Create images for my articles') }}</h3>
              <p class="text-xs text-muted-foreground">{{ tx('Each article gets a cover picture you can re-make up to {limit} times.', { limit: ARTICLE_IMAGE_LIMIT }) }}</p>
            </div>
            <button type="button" role="switch" :aria-checked="draft.createImages" :disabled="!canEdit || saving" class="relative h-6 w-11 shrink-0 rounded-full transition disabled:opacity-60" :class="draft.createImages ? 'bg-primary' : 'bg-zinc-300'" :aria-label="tx('Create images for my articles')" @click="toggleImages">
              <span class="absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all" :class="draft.createImages ? 'left-[22px]' : 'left-0.5'" />
            </button>
          </section>
        </template>
      </div>
      <p v-if="saved && setup?.briefUpdatedAt" class="mt-3 text-xs text-muted-foreground">{{ tx('Saved {date}', { date: fmt(setup.briefUpdatedAt) }) }}</p>
    </template>
  </DashCard>
</template>
