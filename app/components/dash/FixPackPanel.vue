<script setup lang="ts">
/**
 * The fix pack: the fixes of the selected website's latest report, in a panel any dashboard page can open
 * (see useFixPack). They are laid out as the report lays them out, in its three levels, from what can be done
 * today to the work that takes weeks:
 *   Level 1  in the settings of the tool the website is built with, no code;
 *   Level 2  a change to the website's code, behind the same warning as in the report (ReportCodeGate);
 *   Level 3  the scan's top fixes that are ongoing work. The rest of that level is reading, and is in the report.
 * The cards, the warning and the level headings are the report's own pieces, fed by this panel (see useFixView).
 */
const { selected } = useCurrentSite()
const { can } = useCan()
const { panel, scan, mode, reload, inArea, isDone, stillThere, confirmed, setDone, saving, error, closeFixPack } = useFixPack()

const areas: { id: FixArea; label: string }[] = [
  { id: 'all', label: phrase('All fixes') },
  { id: 'seo', label: 'Google' },
  { id: 'geo', label: phrase('AI assistants') }
]

// Whose steps are shown: the tool chosen for the website, or without a choice the one the scan found. It is said
// under the heading of Level 1 (ReportPlatformLine), and asked only of a website the scan could not place.
const detected = computed(() => scan.value?.report?.facts.platform ?? null)
const { platform, platformName } = useGuidePlatform(selected, detected)

const hasFixes = computed(() => inArea('all').length > 0)
const list = computed(() => inArea(panel.value.area))
const readable = computed(() => list.value.filter(f => !f.locked))
const lockedCount = computed(() => list.value.length - readable.value.length)
const doneCount = computed(() => readable.value.filter(f => isDone(f.key)).length)
const quickRefresh = computed(() => scan.value?.level === 'lite')
/** The report has the written analysis. Without it an empty level does not mean there is nothing to fix. */
const written = computed(() => !!scan.value?.report?.analysis.seo)

// What the fix cards inside the panel work with. The panel is one column, and keeps every card's steps folded:
// it is a list to work down, and the report is where a level is read in full.
const view: FixView = {
  detected, platform,
  fixes: list,
  atLevel: level => fixesAtLevel(list.value, platform.value, level),
  opensSteps: () => false,
  wide: false,
  canTick: computed(() => can('fixes.mark')),
  isDone, stillThere, setDone, saving
}
provideFixView(view)

// The three levels in short (Home's "What to fix first" shows the same, for every fix: see useFixLevels).
const levels = computed(() => fixLevelSummaries(view, platformName.value, written.value))
const goToLevel = (part: string) => document.getElementById(`pack-${part}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' })

// Opened at a level (Home's "What to fix first"): go there once the level is drawn, then forget it, so the panel
// does not jump back when something in it changes.
watch(() => [panel.value.open, panel.value.level, mode.value] as const, async ([open, level]) => {
  if (!open || !level) return
  await nextTick()
  const heading = document.getElementById(`pack-${FIX_LEVEL_LABEL[level].part}`)
  if (!heading) return
  heading.scrollIntoView({ block: 'start' })
  panel.value.level = null
}, { flush: 'post' })

const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && panel.value.open) closeFixPack() }
onMounted(() => window.addEventListener('keydown', onKey))
onBeforeUnmount(() => window.removeEventListener('keydown', onKey))

const route = useRoute()
watch(() => route.fullPath, () => closeFixPack())
</script>

<template>
  <Transition name="fade">
    <div v-if="panel.open" class="fixed inset-0 z-[60] flex justify-end bg-zinc-900/30" role="dialog" aria-modal="true" aria-labelledby="fix-pack-title" @click.self="closeFixPack">
      <aside class="flex h-full w-full max-w-2xl flex-col bg-background shadow-pop">
        <header class="border-b border-border bg-white px-5 pb-4 pt-5 sm:px-6">
          <div class="flex items-start justify-between gap-3">
            <div class="min-w-0">
              <p class="text-xs font-bold text-muted-foreground">{{ selected }}</p>
              <h2 id="fix-pack-title" class="text-xl font-extrabold tracking-tight">{{ tx('Your fix pack') }}</h2>
              <p class="mt-0.5 text-sm text-muted-foreground">{{ tx('Copy each fix into your website, then tick it off. Your next scan checks the work.') }}</p>
            </div>
            <button type="button" class="grid h-9 w-9 shrink-0 place-items-center rounded-full hover:bg-muted" :aria-label="tx('Close')" @click="closeFixPack"><AppIcon name="x" class="h-4 w-4" /></button>
          </div>

          <template v-if="mode === 'real' && hasFixes">
            <div class="mt-4 flex items-center gap-3">
              <div class="h-2 flex-1 overflow-hidden rounded-full bg-muted"><div class="h-full rounded-full bg-emerald-500 transition-all" :style="{ width: `${readable.length ? doneCount / readable.length * 100 : 0}%` }" /></div>
              <p class="shrink-0 text-xs font-bold">{{ tx('{done} of {total} done', { done: doneCount, total: readable.length }) }}</p>
            </div>
            <div class="mt-4 flex w-fit max-w-full gap-1 rounded-full bg-muted p-1">
              <button v-for="a in areas" :key="a.id" type="button" class="shrink-0 whitespace-nowrap rounded-full px-3 py-1 text-xs font-bold transition" :class="panel.area === a.id ? 'bg-white text-foreground shadow-soft' : 'text-muted-foreground hover:text-foreground'" @click="panel.area = a.id">{{ tx(a.label) }}</button>
            </div>
          </template>
        </header>

        <div class="flex-1 overflow-y-auto px-5 py-5 sm:px-6">
          <p v-if="mode === 'loading'" class="py-10 text-center text-sm text-muted-foreground">{{ tx('Loading your fixes…') }}</p>

          <!-- The latest report could not be loaded, so there is nothing to make the fixes from. -->
          <div v-else-if="mode === 'error'" class="rounded-3xl border border-border bg-white p-6 text-center">
            <p role="alert" class="font-extrabold text-rose-600">{{ tx('We could not load your latest report') }}</p>
            <button type="button" class="mt-4 inline-flex h-10 items-center rounded-full bg-primary px-5 text-sm font-bold text-white shadow-pop hover:brightness-110" @click="reload()">{{ tx('Try again') }}</button>
          </div>

          <div v-else-if="mode === 'none' || !scan" class="rounded-3xl border border-border bg-white p-6 text-center">
            <span class="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-secondary text-primary"><AppIcon name="search" class="h-6 w-6" /></span>
            <p class="mt-3 font-extrabold">{{ tx('Scan your website first') }}</p>
            <p class="mt-1 text-sm text-muted-foreground">{{ tx('Your fix pack is made from your latest scan of {domain}. Run one from Home and your fixes appear here.', { domain: selected }) }}</p>
            <NuxtLink to="/app" class="mt-4 inline-flex h-10 items-center gap-1.5 rounded-full bg-primary px-5 text-sm font-bold text-white shadow-pop hover:brightness-110" @click="closeFixPack">{{ tx('Go to Home') }}<AppIcon name="arrow" class="h-4 w-4" /></NuxtLink>
          </div>

          <template v-else>
            <p v-if="error" role="alert" class="mb-4 rounded-xl bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-600">{{ error }}</p>
            <p v-if="confirmed.length" class="mb-4 flex items-start gap-2 rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
              <AppIcon name="check" class="mt-0.5 h-4 w-4 shrink-0" /><PageText tag="span" bold="" :text="confirmed.length === 1 ? tx('**Confirmed by your latest scan:** {count} fix you ticked is now working.', { count: confirmed.length }) : tx('**Confirmed by your latest scan:** {count} fixes you ticked are now working.', { count: confirmed.length })" />
            </p>
            <p v-if="quickRefresh" class="mb-4 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900">{{ tx('Your latest scan was a quick refresh, which skips the written analysis. A full scan adds new titles, image descriptions and structured data to this list.') }}</p>
            <p v-if="lockedCount" class="mb-4 flex items-start gap-2 rounded-xl bg-secondary px-4 py-3 text-sm text-secondary-foreground">
              <AppIcon name="lock" class="mt-0.5 h-4 w-4 shrink-0" /><span>{{ lockedCount === 1 ? tx('{count} more fix is ready for you on a paid plan.', { count: lockedCount }) : tx('{count} more fixes are ready for you on a paid plan.', { count: lockedCount }) }} <NuxtLink v-if="can('billing.plan')" to="/app/billing" class="font-bold underline" @click="closeFixPack">{{ tx('Choose a plan') }}</NuxtLink></span>
            </p>

            <!-- The three levels in short: how much is left on each, and a jump to it. -->
            <div class="mb-6 grid grid-cols-3 gap-2">
              <button v-for="l in levels" :key="l.level" type="button" class="flex h-full flex-col rounded-2xl border border-border bg-white p-2.5 text-left transition hover:border-primary sm:p-3" @click="goToLevel(l.part)">
                <span class="text-xs font-extrabold text-primary">{{ tx(l.label) }}</span>
                <span class="mt-0.5 text-[11px] leading-snug text-muted-foreground sm:text-xs">{{ l.left }}</span>
              </button>
            </div>

            <section v-for="l in levels" :id="`pack-${l.part}`" :key="l.level" class="mb-8 scroll-mt-4 last:mb-0">
              <ReportPartHeading :id="l.part" :title="l.title" tag="h3">
                <template #badge><span class="rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-700">{{ tx('Beta') }}</span></template>
                <p class="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                  <span class="font-bold">{{ l.left }}</span>
                  <NuxtLink :to="`/app/report/${scan.id}#${l.part}`" class="font-bold text-primary hover:underline" @click="closeFixPack">{{ tx('Open {level} in the full report', { level: tx(l.label) }) }}</NuxtLink>
                </p>
              </ReportPartHeading>

              <div class="mt-3">
                <!-- Whose steps these are: said, not asked. Only a website the scan could not place is asked, once. -->
                <ReportPlatformLine v-if="l.level === 'dashboard'" class="mb-4" :domain="selected" :detected="detected" />

                <!-- Level 2: what is wrong shows at once. The code and the steps come after the word is typed. -->
                <ReportCodeGate v-if="l.level === 'code' && l.total" v-slot="{ agreed }" :domain="selected" :platform="platform" :pdf="`/api/scans/${scan.id}/pdf`">
                  <DashFixPackLevel level="code" :sealed="!agreed" />
                </ReportCodeGate>
                <DashFixPackLevel v-else-if="l.total" :level="l.level" />
                <p v-else-if="l.level !== 'ongoing'" class="rounded-2xl border border-border bg-white p-4 text-center text-sm text-muted-foreground">{{ l.left }}</p>

                <!-- The rest of Level 3 is reading, not a fix to paste and tick: it stays in the report. -->
                <p v-if="l.level === 'ongoing'" class="rounded-2xl border border-border bg-white p-4 text-sm text-muted-foreground" :class="l.total ? 'mt-4' : ''">{{ tx('The rest of this level is in your full report: which keywords to go after, what to write next and who should link to you.') }}</p>
              </div>
            </section>
          </template>
        </div>

        <TextParts v-if="mode === 'real' && hasFixes" tag="footer" class="border-t border-border bg-white px-5 py-3 text-xs text-muted-foreground sm:px-6" :text="tx('Pasted some fixes? Run a quick refresh from {home} and we\'ll confirm which ones are working.')">
          <template #home><NuxtLink to="/app" class="font-bold text-primary hover:underline" @click="closeFixPack">{{ tx('Home') }}</NuxtLink></template>
        </TextParts>
      </aside>
    </div>
  </Transition>
</template>
