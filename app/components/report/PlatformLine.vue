<script setup lang="ts">
/**
 * Says whose steps the fixes show, above the fixes of the report and of the fix pack panel (see useGuidePlatform).
 * The customer is told what the scan found, with a small "Change" for the rare time it is wrong. Only a website the
 * scan could not place is asked which tool it is built with, once: the answer is kept with the website.
 *
 * - domain: the website. detected: what its scan found ("Shopify"), or null.
 */
const props = defineProps<{ domain: string; detected: string | null }>()
const { platform, platformName, source, canChoose, choose, saving, error } = useGuidePlatform(() => props.domain, () => props.detected)

/** The scan could not tell and nobody has said yet: the question is on the screen without being asked for. */
const asking = computed(() => source.value === 'unknown' && canChoose.value)
/** "Change" was pressed: the list is open. */
const editing = ref(false)
const boxId = useId()

const line = computed(() => {
  const name = platformName.value
  if (source.value === 'found') return tx('Steps for **{platform}**, found by your scan.', { platform: name })
  if (source.value === 'general') return tx('Your scan found **{platform}**. We have no steps of our own for it yet, so these are general steps.', { platform: name })
  if (source.value === 'chosen') return name ? tx('Steps for **{platform}**, chosen by you.', { platform: name }) : tx('General steps for any website, chosen by you.')
  return tx('These are general steps for any website.')
})

async function pick(e: Event) {
  const next = (e.target as HTMLSelectElement).value as GuidePlatform | ''
  if (!next) return
  // The list opens on the platform in use: picking that one again changes nothing.
  if (!asking.value && next === platform.value) {
    editing.value = false
    return
  }
  if (await choose(next)) editing.value = false
}
</script>

<template>
  <div class="rounded-2xl border px-3.5 py-2.5 text-xs" :class="asking ? 'border-violet-200 bg-secondary' : 'border-border bg-white'">
    <template v-if="asking || editing">
      <label :for="boxId" class="block text-sm font-extrabold">{{ tx('Which tool is your website built with?') }}</label>
      <p v-if="asking" class="mt-0.5 text-muted-foreground">{{ tx('Your scan could not tell. Choose it once and we show its steps from now on.') }}</p>
      <div class="mt-2 flex flex-wrap items-center gap-x-3 gap-y-2">
        <select :id="boxId" :value="asking ? '' : platform" :disabled="saving" class="h-9 max-w-full rounded-full border border-border bg-white px-3 text-xs font-bold text-foreground outline-none focus:border-primary disabled:opacity-60" @change="pick">
          <option v-if="asking" value="" disabled>{{ tx('Choose one') }}</option>
          <option v-for="p in GUIDE_PLATFORMS" :key="p.id" :value="p.id">{{ tx(p.label) }}</option>
        </select>
        <span v-if="saving" class="text-muted-foreground">{{ tx('Saving…') }}</span>
        <button v-else-if="editing" type="button" class="font-bold text-muted-foreground hover:underline" @click="editing = false">{{ tx('Cancel') }}</button>
      </div>
    </template>
    <!-- One flowing sentence, so on a phone it wraps like text and "Change" stays at its end. -->
    <p v-else class="leading-relaxed text-muted-foreground">
      <AppIcon :name="source === 'found' ? 'check' : 'settings'" class="mr-1.5 inline h-3.5 w-3.5 align-[-2px]" :class="source === 'found' ? 'text-emerald-600' : ''" /><PageText :text="line" />
      <button v-if="canChoose" type="button" class="ml-1 font-bold text-primary hover:underline" @click="editing = true">{{ tx('Change') }}</button>
    </p>
    <p v-if="error" role="alert" class="mt-1.5 font-semibold text-rose-600">{{ error }}</p>
  </div>
</template>
