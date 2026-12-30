<script setup lang="ts">
// The one question asked before a quick refresh of a website whose country we do not know yet.
// The scan uses the answer for its Google keyword data, so we ask instead of guessing from the website's address.
// A website added from the dashboard is asked when it is added (WebsiteForm.vue), so this only comes up for one that
// was added at sign-up or before that form existed. A full scan asks the same in its own form (see ScanSurvey.vue).
const props = defineProps<{ open: boolean; domain: string; busy?: boolean; error?: string }>()
const emit = defineEmits<{ close: []; start: [country: string] }>()

const country = ref('')
const problem = ref('')

// A website that was asked before (for example on another device) starts from that answer.
async function prefill() {
  const domain = props.domain
  problem.value = ''
  country.value = ''
  try {
    const setup = await $fetch<ContentSetup>('/api/content-setup', { query: { domain } })
    if (props.domain === domain && !country.value) country.value = setup.business?.country ?? ''
  } catch { /* nothing saved yet: the owner chooses */ }
}
watch(() => props.open, open => open && prefill(), { immediate: true })
// The "please choose" message goes away as soon as a country is chosen.
watch(country, (chosen) => { if (chosen) problem.value = '' })

function submit() {
  if (!isCountry(country.value)) {
    problem.value = tx('Please choose a country from the list.')
    return
  }
  problem.value = ''
  emit('start', country.value)
}
</script>

<template>
  <Transition name="fade">
    <div v-if="open" class="fixed inset-0 z-[60] overflow-y-auto bg-zinc-900/30 p-4" role="dialog" aria-modal="true" aria-labelledby="country-dialog-title" @click.self="!busy && emit('close')">
      <form class="mx-auto my-10 w-full max-w-md rounded-3xl bg-white p-6 shadow-pop sm:p-7" novalidate @submit.prevent="submit">
        <div class="flex items-start justify-between">
          <span class="grid h-11 w-11 place-items-center rounded-2xl bg-secondary text-primary"><AppIcon name="globe" class="h-5 w-5" /></span>
          <button type="button" class="grid h-8 w-8 place-items-center rounded-full hover:bg-muted" :aria-label="tx('Close')" :disabled="busy" @click="emit('close')"><AppIcon name="x" class="h-4 w-4" /></button>
        </div>
        <h2 id="country-dialog-title" class="mt-4 text-lg font-extrabold leading-snug [overflow-wrap:anywhere] sm:text-xl"><TextParts :text="tx('One question before we scan {domain}')"><template #domain><span class="break-all">{{ domain }}</span></template></TextParts></h2>
        <p class="mt-4 text-sm font-extrabold">{{ tx('Which country does your business serve?') }}</p>
        <p class="mt-1 text-sm text-muted-foreground">{{ tx(COUNTRY_REMARK) }}</p>
        <CountrySelect v-model="country" class="mt-3" :label="tx('The country your business serves')" :invalid="!!problem" :disabled="busy" />
        <p class="mt-2 text-xs text-muted-foreground">{{ tx('We ask once for each website. You can change it the next time you scan.') }}</p>

        <p v-if="problem || error" role="alert" class="mt-4 rounded-xl bg-amber-50 px-3.5 py-2.5 text-sm text-amber-900">{{ problem || error }}</p>
        <button type="submit" :disabled="busy" class="mt-6 inline-flex h-11 w-full items-center justify-center gap-1.5 rounded-full bg-primary text-sm font-bold text-white shadow-pop hover:brightness-110 disabled:opacity-60">
          <span v-if="busy" class="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />
          {{ busy ? tx('Starting…') : tx('Start quick refresh') }}<AppIcon v-if="!busy" name="arrow" class="h-4 w-4" />
        </button>
        <p class="mt-2 text-center text-xs text-muted-foreground">{{ tx('A quick refresh takes about a minute.') }}</p>
      </form>
    </div>
  </Transition>
</template>
