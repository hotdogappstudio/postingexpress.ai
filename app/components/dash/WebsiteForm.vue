<script setup lang="ts">
// The one form for a website: its address, where the company or store is, and where it serves customers.
// Used by step 1 of the setup guide (SetupGuide.vue) and by the "Add a website" box (layouts/app.vue), so every
// website is asked the same thing once and no scan has to ask again.
// With `site` it changes the place of a website that is already added, and the address is not shown.
const props = defineProps<{ site?: Site | null; disabled?: boolean }>()
const emit = defineEmits<{ added: [site: Site]; saved: [place: BusinessInfo]; cancel: [] }>()

const auth = useAuth()
const route = useRoute()
const guide = useSetupGuide()
const { choose } = useCurrentSite()

const domain = ref('')
const place = reactive({ country: '', city: '', serviceArea: '' })
const busy = ref(false)
const loading = ref(false)
const error = ref('')
const missing = ref<'' | 'domain' | 'country'>('')

/** Changing a website's place starts from what is saved for it. */
async function load(site: Site | null | undefined) {
  if (!site || !import.meta.client) return
  loading.value = true
  try {
    const { business } = await $fetch<ContentSetup>('/api/content-setup', { query: { domain: site.domain } })
    if (props.site?.id !== site.id) return
    // A place typed before the country list existed is kept as the city or area, for the owner to tidy up.
    Object.assign(place, {
      country: business?.country ?? '',
      city: business?.city || (business?.country ? '' : business?.location ?? ''),
      serviceArea: typedServiceArea(business)
    })
  } catch { /* nothing saved yet: the owner fills it in */ } finally {
    loading.value = false
  }
}
watch(() => props.site, load, { immediate: true })
watch(() => place.country, (chosen) => { if (chosen && missing.value === 'country') { missing.value = ''; error.value = '' } })

async function submit() {
  error.value = ''
  missing.value = ''
  if (!props.site && !cleanDomain(domain.value)) {
    missing.value = 'domain'
    error.value = tx('Please enter a website address like yourshop.com')
    return
  }
  if (!isCountry(place.country)) {
    missing.value = 'country'
    error.value = tx('Please choose the country your company or store is in.')
    return
  }
  const answer: SitePlace = { country: place.country, city: place.city.trim(), serviceArea: place.serviceArea.trim() }
  busy.value = true
  try {
    if (props.site) {
      emit('saved', await $fetch<BusinessInfo>(`/api/sites/${props.site.id}/location`, { method: 'PUT', body: answer }))
      return
    }
    // The account's first website carries on with the setup guide, which lives on the Home page.
    const first = !auth.sites.value.length
    const site = await auth.addSite(domain.value, answer)
    // The dashboard moves to the new website.
    await choose(site.domain)
    domain.value = ''
    Object.assign(place, { country: '', city: '', serviceArea: '' })
    if (first) {
      guide.start(site.domain)
      if (route.path !== '/app') await navigateTo('/app')
    }
    emit('added', site)
  } catch (err) {
    error.value = apiErrorMessage(err)
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <form novalidate @submit.prevent="submit">
    <label v-if="!site" class="mb-5 block">
      <span class="text-sm font-extrabold">{{ tx('Your website address') }}</span>
      <span class="mt-2 flex h-11 items-center gap-2 rounded-xl border bg-cream/50 px-3.5 focus-within:border-primary" :class="missing === 'domain' ? 'border-amber-500' : 'border-border'">
        <span class="text-sm text-muted-foreground">https://</span>
        <input v-model="domain" type="text" inputmode="url" autocapitalize="none" spellcheck="false" placeholder="yourshop.com" :aria-label="tx('Website address')" :disabled="disabled || busy" class="h-full w-full min-w-0 bg-transparent text-sm outline-none">
      </span>
    </label>

    <DashLocationFields v-model:country="place.country" v-model:city="place.city" v-model:service-area="place.serviceArea" :invalid="missing === 'country'" :disabled="disabled || busy || loading" />

    <p v-if="error" role="alert" class="mt-4 rounded-xl bg-amber-50 px-3.5 py-2.5 text-sm text-amber-900">{{ error }}</p>
    <div class="mt-5 flex flex-wrap items-center gap-2">
      <button type="submit" :disabled="disabled || busy || loading" class="inline-flex h-11 items-center justify-center gap-1.5 rounded-full bg-primary px-6 text-sm font-bold text-white shadow-pop hover:brightness-110 disabled:opacity-60" :class="site ? '' : 'w-full sm:w-auto'">
        <span v-if="busy" class="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />
        <template v-if="site">{{ busy ? tx('Saving…') : tx('Save location') }}</template>
        <template v-else>{{ busy ? tx('Adding…') : tx('Add website') }}<AppIcon v-if="!busy" name="arrow" class="h-4 w-4" /></template>
      </button>
      <button v-if="site" type="button" :disabled="busy" class="inline-flex h-11 items-center rounded-full px-4 text-sm font-bold text-muted-foreground hover:bg-muted" @click="emit('cancel')">{{ tx('Cancel') }}</button>
    </div>
  </form>
</template>
