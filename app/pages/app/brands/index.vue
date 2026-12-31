<script setup lang="ts">
definePageMeta({ layout: 'app', middleware: 'auth' })
useSeoMeta({ title: tx('Brands — PostingExpress.ai'), robots: 'noindex' })

// The brands of this account: add one, open its Brand Brain (brands/[id].vue), put it away and bring it back. The page opens without a website
// (see `opensWithoutSite` in layouts/app.vue): a business that only sells on social media has none.
const { account } = useAuth()
const { can } = useCan()
const mayEdit = computed(() => can('brands.edit'))

const { data, error: loadError, refresh } = await useBrandList()
const active = computed(() => data.value?.brands.filter(b => !b.archivedAt) ?? [])
const archived = computed(() => data.value?.brands.filter(b => b.archivedAt) ?? [])
const limit = computed(() => data.value?.limit ?? 0)
const full = computed(() => active.value.length >= limit.value)
/** The testing accounts have no limit (UNLIMITED in server/utils/unlimited.ts): nothing is counted for them. */
const counted = computed(() => !!data.value && limit.value < 9999)
const subtitle = computed(() => counted.value
  ? tx('{count} of {limit} brands on your {plan} plan.', { count: active.value.length, limit: limit.value, plan: account.value?.planName ?? '' })
  : undefined)

const notice = ref('')
const error = ref('')
const busy = ref('')
async function run(key: string, fn: () => Promise<Brand>, done: (b: Brand) => string) {
  busy.value = key
  error.value = ''
  notice.value = ''
  try {
    const brand = await fn()
    await refresh()
    notice.value = done(brand)
    return true
  } catch (err) {
    error.value = apiErrorMessage(err)
    return false
  } finally {
    busy.value = ''
  }
}

// ---------- The form for a new brand. Its page opens once it is added, to fill in the rest ----------
const adding = ref(false)
const form = reactive({ name: '', website: '', description: '' })
const nameInput = ref<HTMLInputElement | null>(null)
function open() {
  Object.assign(form, { name: '', website: '', description: '' })
  adding.value = true
  error.value = ''
  notice.value = ''
  nextTick(() => nameInput.value?.focus())
}
async function save() {
  const parsed = brandSchema.safeParse(form)
  if (!parsed.success) { error.value = tx(parsed.error.issues[0]!.message); return }
  let added = ''
  const saved = await run('save', async () => {
    const brand = await $fetch<Brand>('/api/brands', { method: 'POST', body: form })
    added = brand.id
    return brand
  }, b => tx('{name} was added.', { name: b.name }))
  if (saved) await navigateTo(`/app/brands/${added}`)
}

const archive = (b: Brand) => run(b.id, () => $fetch<Brand>(`/api/brands/${b.id}/archive`, { method: 'POST' }), x => tx('{name} was archived.', { name: x.name }))
const restore = (b: Brand) => run(b.id, () => $fetch<Brand>(`/api/brands/${b.id}/restore`, { method: 'POST' }), x => tx('{name} is back in your brands.', { name: x.name }))

const field = 'mt-1.5 w-full rounded-xl border border-border bg-cream/50 px-3.5 text-sm outline-none focus:border-primary'
const small = 'inline-flex h-8 items-center rounded-full px-3 text-xs font-bold hover:bg-muted disabled:opacity-60'
</script>

<template>
  <div>
    <DashPageHeader hub="brands" :description="tx('A brand is one business, shop or product line you post for.')">
      <template v-if="data && mayEdit && !adding" #actions>
        <button type="button" :disabled="full || !!busy" class="inline-flex h-10 items-center gap-1.5 rounded-full bg-primary px-4 text-sm font-bold text-white shadow-pop hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50" @click="open()"><AppIcon name="plus" class="h-4 w-4" />{{ tx('New brand') }}</button>
      </template>
    </DashPageHeader>

    <p v-if="notice" role="status" class="mb-4 rounded-xl bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-800 [overflow-wrap:anywhere]">{{ notice }}</p>
    <p v-if="error" role="alert" class="mb-4 rounded-xl bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-700 [overflow-wrap:anywhere]">{{ error }}</p>

    <DashCard v-if="loadError || !data">
      <p role="alert" class="text-sm font-semibold text-rose-600">{{ tx('We could not load your brands. Please refresh the page.') }}</p>
    </DashCard>

    <div v-else class="space-y-6">
      <DashCard v-if="adding" :title="tx('New brand')">
        <form class="max-w-xl space-y-4" novalidate @submit.prevent="save">
          <label class="block"><span class="text-xs font-bold text-muted-foreground">{{ tx('Brand name') }}</span>
            <input ref="nameInput" v-model="form.name" type="text" maxlength="80" autocomplete="off" :class="field" class="h-11"></label>
          <label class="block"><span class="text-xs font-bold text-muted-foreground">{{ tx('Website') }} {{ tx('(optional)') }}</span>
            <input v-model="form.website" type="text" inputmode="url" autocapitalize="none" spellcheck="false" placeholder="yourshop.com" :class="field" class="h-11"></label>
          <label class="block"><span class="text-xs font-bold text-muted-foreground">{{ tx('What does this brand sell?') }} {{ tx('(optional)') }}</span>
            <textarea v-model="form.description" rows="3" maxlength="600" :placeholder="tx('e.g. Handmade candles and gift sets for new homes')" :class="field" class="py-2.5" /></label>
          <div class="flex flex-wrap items-center gap-2">
            <button type="submit" :disabled="!!busy" class="inline-flex h-11 items-center gap-2 rounded-full bg-primary px-6 text-sm font-bold text-white disabled:opacity-60">
              <span v-if="busy === 'save'" class="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />{{ busy === 'save' ? tx('Saving…') : tx('Add brand') }}
            </button>
            <button type="button" :disabled="!!busy" class="inline-flex h-11 items-center rounded-full px-4 text-sm font-bold text-muted-foreground hover:bg-muted" @click="adding = false; error = ''">{{ tx('Cancel') }}</button>
          </div>
        </form>
      </DashCard>

      <DashCard :title="tx('Your brands')" :subtitle="subtitle">
        <ul v-if="active.length" class="divide-y divide-border">
          <li v-for="b in active" :key="b.id" class="flex flex-wrap items-center gap-3 py-3 first:pt-0 last:pb-0">
            <span class="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-primary text-sm font-extrabold uppercase text-white" aria-hidden="true">{{ [...b.name][0] }}</span>
            <div class="min-w-0 flex-1 basis-48 [overflow-wrap:anywhere]">
              <NuxtLink :to="`/app/brands/${b.id}`" class="text-sm font-bold hover:text-primary">{{ b.name }}</NuxtLink>
              <p v-if="b.website" class="text-xs font-semibold text-primary">{{ b.website }}</p>
              <p v-if="b.description" class="mt-0.5 text-xs text-muted-foreground">{{ b.description }}</p>
              <DashBrandProgress :parts="b.parts" class="mt-1.5" />
            </div>
            <div class="flex items-center gap-1">
              <NuxtLink :to="`/app/brands/${b.id}`" class="inline-flex h-9 items-center rounded-full border border-border bg-white px-4 text-xs font-bold hover:border-primary hover:text-primary">{{ tx('Open') }}</NuxtLink>
              <button v-if="mayEdit" type="button" :disabled="!!busy" :class="small" class="text-muted-foreground" @click="archive(b)">{{ tx('Archive') }}</button>
            </div>
          </li>
        </ul>
        <div v-else class="rounded-2xl border border-dashed border-border p-6 text-center">
          <p class="text-sm font-bold">{{ tx('No brands yet.') }}</p>
          <p v-if="mayEdit" class="mt-1 text-sm text-muted-foreground">{{ tx('Add your first brand to get started.') }}</p>
        </div>
        <PageText v-if="mayEdit && counted && full" tag="p" class="mt-4 text-xs text-amber-800" :text="tx('All brands on your plan are in use. Archive one, or [change your plan](/app/billing) to add more.')" />
        <p v-if="!mayEdit" class="mt-4 text-xs text-muted-foreground">{{ tx('You can look at these brands. Ask the account owner if you need to change them.') }}</p>
      </DashCard>

      <DashCard v-if="archived.length" :title="tx('Archived brands')" :subtitle="tx('Nothing was deleted. Restore a brand to use it again.')">
        <ul class="divide-y divide-border">
          <li v-for="b in archived" :key="b.id" class="flex flex-wrap items-center gap-3 py-2.5 first:pt-0 last:pb-0">
            <p class="min-w-0 flex-1 text-sm font-semibold text-muted-foreground [overflow-wrap:anywhere]">{{ b.name }}</p>
            <button v-if="mayEdit" type="button" :disabled="!!busy || full" :class="small" class="text-primary" @click="restore(b)">{{ tx('Restore') }}</button>
          </li>
        </ul>
      </DashCard>
    </div>
  </div>
</template>
