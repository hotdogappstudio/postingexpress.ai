<script setup lang="ts">
import { pageAddress } from '~~/shared/utils/languageLinks'

const props = defineProps<{ path: string }>()

const site = useSiteUrl()
const language = useAddressLanguage()
const url = computed(() => pageAddress(site, props.path, language.value))

const copied = ref(false)
let copiedTimer: ReturnType<typeof setTimeout> | undefined

async function copy() {
  try {
    await navigator.clipboard.writeText(url.value)
  } catch {
    window.prompt(tx('Copy link'), url.value)
    return
  }
  copied.value = true
  clearTimeout(copiedTimer)
  copiedTimer = setTimeout(() => { copied.value = false }, 2000)
}

onBeforeUnmount(() => clearTimeout(copiedTimer))
</script>

<template>
  <div class="mt-5 flex flex-wrap items-center justify-center gap-2">
    <button
      type="button"
      class="inline-flex h-10 items-center gap-1.5 rounded-full border border-border bg-white px-4 text-xs font-bold text-muted-foreground shadow-soft transition hover:border-primary hover:text-primary"
      :aria-label="tx('Link to this tool')"
      @click="copy"
    >
      <AppIcon :name="copied ? 'check' : 'link'" class="h-3.5 w-3.5" :class="copied ? 'text-emerald-600' : ''" />
      {{ copied ? tx('Link copied') : tx('Link to this tool') }}
    </button>
  </div>
</template>
