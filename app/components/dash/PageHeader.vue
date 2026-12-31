<script setup lang="ts">
// `bare`: the page has nothing to show yet (never scanned, Google not connected), so the links to its parts are
// left out: there are no parts to jump to. `loading`: that may still change, because the page is waiting for an answer.
const props = defineProps<{ hub: string; title?: string; description: string; bare?: boolean; loading?: boolean }>()

const h = computed(() => findHub(props.hub))
const { selected } = useCurrentSite()

// The left menu lists the same parts under the open page, so it is told too (see hubSections in layouts/app.vue).
// Only once the page knows for sure, so the menu of a page that does have numbers does not lose its links for a
// moment each time it loads. And in the browser only, once the page is on screen: the menu is drawn before this
// header, so telling it any sooner would leave the server's page and the browser's page different.
const bareHubs = useState<Record<string, boolean>>('dashBareHubs', () => ({}))
const tellMenu = (bare: boolean) => { bareHubs.value = { ...bareHubs.value, [props.hub]: bare } }
onMounted(() => watch(() => !!props.bare && !props.loading, tellMenu, { immediate: true }))
onUnmounted(() => tellMenu(false))

/** The pages that read the website scan show when it was last scanned, with a button to scan again. */
// Local is not one of them: it reads the owner's Google Business Profile, not the scan.
const SCAN_HUBS = ['seo', 'ai', 'traffic', 'pr']
// Starting a scan is SEO & GEO Scan's. An account that does not hold it (it opens Traffic & Rivals with AI Content)
// is not asked to scan: the bar is left out. So is it where the account holds SEO & GEO Scan and it does not work on
// this website, or this person has no seat in it (see usePlanCover): the server would refuse the scan.
const { account } = useAuth()
const planCover = usePlanCover()
const showScanBar = computed(() => SCAN_HUBS.includes(props.hub) && account.value?.modules.scan !== null && !planCover.shut('scan'))
</script>

<template>
  <div class="mb-6">
    <div class="flex flex-wrap items-start justify-between gap-4">
      <div class="flex min-w-0 items-start gap-3.5">
        <span class="grid h-12 w-12 shrink-0 place-items-center rounded-2xl" :class="h.tone"><AppIcon :name="h.icon" class="h-6 w-6" /></span>
        <div class="min-w-0">
          <p v-if="SEO_FEATURES_LIVE" class="text-xs font-bold text-muted-foreground">{{ selected }}</p>
          <!-- A tab that was just released (`beta` in utils/dashboard.ts) says "Beta" beside its title, as in the left menu. -->
          <h1 class="text-2xl font-extrabold tracking-tight sm:text-3xl">{{ title || tx(h.label) }} <span v-if="h.beta && !h.soon" class="ml-1 inline-block rounded-full bg-emerald-100 px-2 py-0.5 align-middle text-[11px] font-bold leading-4 tracking-normal text-emerald-700">{{ tx('Beta') }}</span></h1>
          <p class="mt-1 max-w-2xl text-sm text-muted-foreground">{{ description }}</p>
        </div>
      </div>
      <div class="flex flex-wrap gap-2"><slot name="actions" /></div>
    </div>
    <DashScanBar v-if="showScanBar" class="mt-5" />
    <nav v-if="h.sections.length && !bare" class="mt-5 flex gap-1.5 overflow-x-auto pb-1" :aria-label="tx('Sections')">
      <a v-for="s in h.sections" :key="s.id" :href="`#${s.id}`" class="shrink-0 rounded-full border border-border bg-white px-3.5 py-1.5 text-xs font-bold text-muted-foreground transition hover:border-primary hover:text-primary">{{ tx(s.label) }}</a>
    </nav>
  </div>
</template>
