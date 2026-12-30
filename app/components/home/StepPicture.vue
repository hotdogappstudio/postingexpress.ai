<script setup lang="ts">
/**
 * The small picture next to each of the six steps of "How our AI articles work" on the home page: what the dashboard
 * shows at that step, for the made-up flower shop of the examples at the top of the page (Bloom & Co., Hong Kong).
 *
 *   <HomeStepPicture :step="4"><template #cover><SitePicture spot="…" /></template></HomeStepPicture>
 *
 * Nothing here can be pressed: it is a picture, so what look like buttons are plain words. The labels are the
 * dashboard's own (the same sentences, so they are already translated), and every picture only shows what the
 * product does today:
 *   1. Brand DNA               app/components/dash/BrandDna.vue
 *   2. Keywords into topics    app/components/dash/ContentKeywords.vue
 *   3. The schedule            app/components/dash/ArticleSchedulePicker.vue
 *   4. The article             app/pages/app/content/[id].vue (it has no "Approve" button: "Save" and "Publish")
 *   5. Publishing              app/pages/app/settings.vue ("New articles") and the platforms that are switched on
 *   6. The result              "Keywords on page 1" and "AI visibility score", the two numbers every scan measures
 *
 * The cover photo of step 4 is a picture spot staff can swap, so the page hands it over in the `cover` slot.
 */
const props = defineProps<{ step: number }>()
// Whether the product is sold in modules (SEO & GEO Scan, AI Content): step 3 then names AI Content, not a plan.
const modules = useModuleSales()

const domain = 'bloomandco.hk'
const number = (n: number) => n.toLocaleString(uiTag())

// ---------- 1. Brand DNA ----------
// The number of pages read is the sample shop's, the same as in the sample report. The rows are the ones every plan has. "Target audience" is left out: only Growth and Accelerate have it.
const dnaRows = [
  { label: phrase('Business type'), value: phrase('Flower shop') },
  { label: phrase('Core product or service'), value: phrase('Hand-tied bouquets with same-day delivery') },
  { label: phrase('Brand voice & tone'), value: phrase('Warm and friendly, never pushy') },
  { label: phrase('Service area'), value: phrase('Hong Kong') }
]
const dnaThemes = [phrase('Same-day delivery'), phrase('Birthday flowers'), phrase('Weddings')]

// ---------- 2. Keywords into topics ----------
// `rank`: the shop is already on Google for it. Without one it is a new keyword worth aiming at.
const levelTone = { easy: 'text-emerald-600', medium: 'text-amber-600' }
const levelNames = { easy: phrase('easy'), medium: phrase('medium') }
const keywords: { keyword: string; level: keyof typeof levelNames; volume: number; rank?: number; picked: boolean }[] = [
  { keyword: phrase('best flower shop hong kong'), level: 'medium', volume: 2400, rank: 8, picked: true },
  { keyword: phrase('first date flowers'), level: 'easy', volume: 880, picked: true },
  { keyword: phrase('same-day flower delivery kowloon'), level: 'easy', volume: 1300, rank: 12, picked: true },
  { keyword: phrase('preserved flowers hong kong'), level: 'medium', volume: 590, picked: false }
]
const pickedCount = keywords.filter(k => k.picked).length
const topics = [phrase('How to choose a flower shop in Hong Kong'), phrase('Best flowers for a first date'), phrase('Same-day flower delivery in Kowloon')]

// ---------- 3. The schedule ----------
const scheduleChoices = [phrase('On set days of the week'), phrase('Every few days'), phrase('One a day, starting today')]
const shortDays = [phrase('Mon'), phrase('Tue'), phrase('Wed'), phrase('Thu'), phrase('Fri'), phrase('Sat'), phrase('Sun')]
// Monday, Wednesday and Friday: three a week, so the four weeks drawn under it hold the 12 articles of the Growth plan.
const pickedDays = [0, 2, 4]
const samplePlan = PLANS.growth
const monthDays = Array.from({ length: 28 }, (_, i) => ({ day: i + 1, article: pickedDays.includes(i % 7) }))

// ---------- 5. Publishing ----------
const platforms = (Object.keys(BLOG_PLATFORM_NAMES) as BlogPlatform[])
  .filter(id => BLOG_PLATFORM_LIVE[id])
  .map(id => ({ id, name: BLOG_PLATFORM_NAMES[id], beta: BLOG_PLATFORM_BETA.includes(id) }))

// ---------- 6. The result ----------
// Made-up numbers of six months, marked "Example only" on the picture: no ranking is promised.
const pageOne = [2, 4, 6, 9, 11, 14]
const visibility = [18, 24, 31, 38, 45, 52]
const pageOneTop = Math.max(...pageOne)
const visibilityLine = visibility.map((v, i) => `${i ? 'L' : 'M'}${(i / (visibility.length - 1)) * 200} ${70 - v}`).join(' ')
</script>

<template>
  <!-- 1. Brand DNA -->
  <div v-if="props.step === 1" class="rounded-3xl bg-white p-5 shadow-soft">
    <div class="flex items-start gap-3">
      <span class="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-violet-100 text-primary"><AppIcon name="sparkle" class="h-4 w-4" /></span>
      <div class="min-w-0 flex-1">
        <p class="text-sm font-extrabold">{{ tx('Brand DNA') }}</p>
        <p class="text-xs text-muted-foreground">{{ tx('We learned your brand from {domain}. You can adjust it any time.', { domain }) }}</p>
      </div>
    </div>
    <p class="mt-3 inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-700"><AppIcon name="check" class="h-3 w-3" />{{ tx('{count} pages read', { count: sampleReport.scores.pagesCrawled }) }}</p>
    <dl class="mt-3 divide-y divide-border border-y border-border">
      <div v-for="row in dnaRows" :key="row.label" class="flex items-center gap-3 py-2.5">
        <div class="min-w-0 flex-1">
          <dt class="text-[11px] font-bold text-muted-foreground">{{ tx(row.label) }}</dt>
          <dd class="text-sm font-semibold">{{ tx(row.value) }}</dd>
        </div>
        <AppIcon name="pen" class="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
      </div>
      <div class="py-2.5">
        <dt class="text-[11px] font-bold text-muted-foreground">{{ tx('Key themes') }}</dt>
        <dd class="mt-1.5 flex flex-wrap gap-1.5">
          <span v-for="theme in dnaThemes" :key="theme" class="rounded-full bg-secondary px-2.5 py-1 text-xs font-bold text-primary">{{ tx(theme) }}</span>
        </dd>
      </div>
    </dl>
    <span class="mt-4 inline-flex h-9 items-center gap-1.5 rounded-full bg-primary px-4 text-xs font-bold text-white shadow-pop"><AppIcon name="check" class="h-3.5 w-3.5" />{{ tx('Looks right, save') }}</span>
  </div>

  <!-- 2. Keywords into topics -->
  <div v-else-if="props.step === 2" class="space-y-3">
    <div class="rounded-3xl bg-white p-5 shadow-soft">
      <div class="flex items-center justify-between gap-2">
        <p class="text-sm font-extrabold">{{ tx('Keywords') }}</p>
        <span class="rounded-full bg-secondary px-3 py-1 text-xs font-extrabold text-primary">{{ tx('{count} picked', { count: pickedCount }) }}</span>
      </div>
      <ul class="mt-3 space-y-2">
        <li v-for="k in keywords" :key="k.keyword" class="flex items-center gap-3 rounded-2xl border px-3 py-2" :class="k.picked ? 'border-primary bg-secondary/40' : 'border-border'">
          <span class="grid h-5 w-5 shrink-0 place-items-center rounded-md border-2" :class="k.picked ? 'border-primary bg-primary text-white' : 'border-zinc-300 bg-white'"><AppIcon v-if="k.picked" name="check" class="h-3 w-3" /></span>
          <div class="min-w-0 flex-1">
            <p class="text-sm font-bold leading-snug">{{ tx(k.keyword) }}</p>
            <p class="text-xs font-semibold">
              <span class="capitalize" :class="levelTone[k.level]">{{ tx(levelNames[k.level]) }}</span>
              <span class="text-muted-foreground"> · {{ tx('~{count}/mo', { count: number(k.volume) }) }}</span>
              <span v-if="k.rank" class="text-muted-foreground"> · {{ tx('ranks #{rank}', { rank: k.rank }) }}</span>
            </p>
          </div>
        </li>
      </ul>
      <span class="mt-3 inline-flex h-9 items-center gap-1.5 rounded-full bg-primary px-4 text-xs font-bold text-white shadow-pop"><AppIcon name="calendar" class="h-3.5 w-3.5" />{{ tx('Add {count} to calendar', { count: pickedCount }) }}</span>
    </div>
    <div class="flex justify-center"><span class="grid h-8 w-8 place-items-center rounded-full bg-primary text-white shadow-pop"><AppIcon name="arrow" class="h-4 w-4 rotate-90" /></span></div>
    <div class="rounded-3xl bg-white p-5 shadow-soft">
      <p class="flex items-center gap-2 text-sm font-extrabold"><AppIcon name="calendar" class="h-4 w-4 text-primary" />{{ tx('Article calendar') }}</p>
      <ul class="mt-3 divide-y divide-border">
        <li v-for="topic in topics" :key="topic" class="flex items-center gap-3 py-2.5 first:pt-0 last:pb-0">
          <span class="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-violet-100 text-primary"><AppIcon name="news" class="h-3.5 w-3.5" /></span>
          <span class="min-w-0 flex-1 text-sm font-semibold">{{ tx(topic) }}</span>
          <span class="shrink-0 rounded-full bg-muted px-2 py-0.5 text-[11px] font-bold text-muted-foreground">{{ tx('Planned') }}</span>
        </li>
      </ul>
    </div>
  </div>

  <!-- 3. The schedule -->
  <div v-else-if="props.step === 3" class="rounded-3xl bg-white p-5 shadow-soft">
    <p class="text-sm font-extrabold">{{ tx('When should they come out?') }}</p>
    <ul class="mt-3 space-y-2">
      <li v-for="(choice, i) in scheduleChoices" :key="choice" class="rounded-2xl border-2" :class="i === 0 ? 'border-primary bg-secondary/50' : 'border-border'">
        <p class="flex items-center gap-3 px-3.5 py-2.5 text-sm font-bold">
          <span class="grid h-4 w-4 shrink-0 place-items-center rounded-full border-2" :class="i === 0 ? 'border-primary' : 'border-zinc-300'"><span v-if="i === 0" class="h-2 w-2 rounded-full bg-primary" /></span>
          {{ tx(choice) }}
        </p>
        <div v-if="i === 0" class="flex flex-wrap gap-1.5 px-3.5 pb-3 pl-10">
          <span v-for="(name, d) in shortDays" :key="name" class="grid h-7 min-w-9 place-items-center rounded-full border px-2 text-[11px] font-bold" :class="pickedDays.includes(d) ? 'border-primary bg-primary text-white' : 'border-border bg-white'">{{ tx(name) }}</span>
        </div>
      </li>
    </ul>
    <div class="mt-4 rounded-2xl bg-muted/60 p-3">
      <p class="flex items-center gap-2 text-xs font-extrabold"><AppIcon name="calendar" class="h-3.5 w-3.5 text-primary" />{{ tx('Article calendar') }}</p>
      <div class="mt-2 grid grid-cols-7 gap-1 text-center">
        <span v-for="name in shortDays" :key="name" class="text-[10px] font-bold text-muted-foreground">{{ tx(name) }}</span>
        <span v-for="cell in monthDays" :key="cell.day" class="grid h-7 place-items-center rounded-lg text-[11px] font-bold" :class="cell.article ? 'bg-primary text-white' : 'bg-white text-zinc-400'">{{ cell.day }}</span>
      </div>
    </div>
    <!-- Sold in modules, the articles are AI Content's, at the size of the sample ("AI Content Growth"). -->
    <p v-if="modules" class="mt-3 text-xs font-semibold text-muted-foreground">{{ tx('{plan} includes {quota} articles a month.', { plan: modulePartName('content', 'growth'), quota: samplePlan.articlesPerMonth }) }}</p>
    <p v-else class="mt-3 text-xs font-semibold text-muted-foreground">{{ tx('Your {plan} plan includes {quota} articles a month.', { plan: samplePlan.name, quota: samplePlan.articlesPerMonth }) }}</p>
  </div>

  <!-- 4. The article and its cover photo -->
  <div v-else-if="props.step === 4" class="rounded-3xl bg-white p-5 shadow-soft">
    <div class="flex items-center justify-between gap-2">
      <span class="inline-flex rounded-full bg-muted p-1 text-xs font-bold">
        <span class="rounded-full bg-white px-3 py-1 text-primary shadow-sm">{{ tx('Preview') }}</span>
        <span class="px-3 py-1 text-muted-foreground">{{ tx('Edit') }}</span>
      </span>
      <span class="rounded-full bg-amber-100 px-2.5 py-1 text-[11px] font-bold text-amber-800">{{ tx('Ready to read') }}</span>
    </div>
    <div class="mt-4 aspect-video overflow-hidden rounded-2xl bg-muted"><slot name="cover" /></div>
    <div class="mt-2 flex flex-wrap items-center gap-2">
      <span class="text-[11px] font-bold text-muted-foreground">{{ tx('Featured image') }}</span>
      <span class="ml-auto inline-flex h-7 items-center gap-1 rounded-full border border-border px-2.5 text-[11px] font-bold"><AppIcon name="refresh" class="h-3 w-3" />{{ tx('Re-generate') }}</span>
      <span class="inline-flex h-7 items-center gap-1 rounded-full border border-border px-2.5 text-[11px] font-bold"><AppIcon name="upload" class="h-3 w-3" />{{ tx('Upload image') }}</span>
    </div>
    <p class="mt-4 text-lg font-extrabold leading-snug">{{ tx('Best flowers for a first date') }}</p>
    <!-- The article's text, drawn as lines: what it says depends on the shop. -->
    <div class="mt-3 space-y-2" aria-hidden="true">
      <span class="block h-2 rounded-full bg-zinc-100" /><span class="block h-2 w-11/12 rounded-full bg-zinc-100" /><span class="block h-2 w-4/5 rounded-full bg-zinc-100" /><span class="block h-2 w-2/3 rounded-full bg-zinc-100" />
    </div>
    <div class="mt-4 flex items-center justify-end gap-2 border-t border-border pt-4">
      <span class="inline-flex h-9 items-center rounded-full border border-border px-4 text-xs font-bold">{{ tx('Save') }}</span>
      <span class="inline-flex h-9 items-center gap-1.5 rounded-full bg-primary px-4 text-xs font-bold text-white shadow-pop"><AppIcon name="plane" class="h-3.5 w-3.5" />{{ tx('Publish') }}</span>
    </div>
  </div>

  <!-- 5. Publishing -->
  <div v-else-if="props.step === 5" class="rounded-3xl bg-white p-5 shadow-soft">
    <!-- Where the two do not fit on one line (a long word for Autopilot on a phone), the second goes under the first. -->
    <div class="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
      <p class="flex items-center gap-2 text-sm font-extrabold"><AppIcon name="globe" class="h-4 w-4 shrink-0 text-primary" />{{ domain }}</p>
      <span class="inline-flex h-8 shrink-0 items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3 text-[11px] font-bold text-emerald-700">
        <span class="relative h-3.5 w-6 rounded-full bg-emerald-500"><span class="absolute left-3 top-0.5 h-2.5 w-2.5 rounded-full bg-white" /></span>{{ tx('Autopilot') }}
      </span>
    </div>
    <p class="mt-4 text-[11px] font-bold text-muted-foreground">{{ tx('New articles') }}</p>
    <ul class="mt-1.5 space-y-2">
      <li class="flex items-center gap-3 rounded-2xl border-2 border-border px-3.5 py-2.5 text-sm font-bold text-muted-foreground">
        <span class="h-4 w-4 shrink-0 rounded-full border-2 border-zinc-300" />{{ tx('wait for my approval') }}
      </li>
      <li class="flex items-center gap-3 rounded-2xl border-2 border-primary bg-secondary/50 px-3.5 py-2.5 text-sm font-bold">
        <span class="grid h-4 w-4 shrink-0 place-items-center rounded-full border-2 border-primary"><span class="h-2 w-2 rounded-full bg-primary" /></span>{{ tx('publish on their date') }}
      </li>
    </ul>
    <p class="mt-4 text-[11px] font-bold text-muted-foreground">{{ tx('Your blog') }}</p>
    <!-- One under the other on a phone, where two side by side leave no room for a name and its label. -->
    <ul class="mt-1.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
      <li v-for="p in platforms" :key="p.id" class="flex items-center gap-2 rounded-2xl border border-border px-2.5 py-2">
        <PlatformLogo :platform="p.id" class="h-7 w-7 rounded-lg" />
        <span class="min-w-0 text-xs font-bold">{{ p.name }}</span>
        <!-- Switched on lately and still in beta (BLOG_PLATFORM_BETA), the same label as on the Integrations page. -->
        <span v-if="p.beta" class="ml-auto shrink-0 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-700">{{ tx('Beta') }}</span>
      </li>
    </ul>
    <p class="mt-2 flex items-center gap-2 rounded-2xl bg-muted/60 px-3 py-2 text-xs font-semibold text-muted-foreground"><AppIcon name="copy" class="h-3.5 w-3.5 shrink-0" /><span>{{ tx('Any other website') }} · {{ tx('Copy and paste') }}</span></p>
    <p class="mt-4 flex items-center gap-3 border-t border-border pt-4">
      <span class="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-emerald-100 text-emerald-700"><AppIcon name="check" class="h-3.5 w-3.5" /></span>
      <span class="min-w-0 flex-1 text-sm font-semibold">{{ tx('Same-day flower delivery in Kowloon') }}</span>
      <span class="shrink-0 rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-700">{{ tx('Published') }}</span>
    </p>
  </div>

  <!-- 6. The result -->
  <div v-else class="rounded-3xl bg-white p-5 shadow-soft">
    <div class="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
      <p class="flex items-center gap-2 text-sm font-extrabold"><AppIcon name="globe" class="h-4 w-4 shrink-0 text-primary" />{{ domain }}</p>
      <span class="shrink-0 rounded-full bg-amber-100 px-2.5 py-1 text-[11px] font-bold text-amber-800">{{ tx('Example only') }}</span>
    </div>
    <div class="mt-4 grid grid-cols-2 gap-3">
      <div class="rounded-2xl border border-border p-3">
        <p class="text-[11px] font-bold leading-tight text-muted-foreground">{{ tx('Keywords on page 1') }}</p>
        <p class="mt-1 text-2xl font-extrabold text-primary">{{ pageOne[pageOne.length - 1] }}</p>
        <div class="mt-2 flex h-16 items-end gap-1" aria-hidden="true">
          <span v-for="(v, i) in pageOne" :key="i" class="flex-1 rounded-md" :class="i === pageOne.length - 1 ? 'bg-primary' : 'bg-violet-200'" :style="{ height: `${(v / pageOneTop) * 100}%` }" />
        </div>
      </div>
      <div class="rounded-2xl border border-border p-3">
        <p class="text-[11px] font-bold leading-tight text-muted-foreground">{{ tx('AI visibility score') }}</p>
        <p class="mt-1 text-2xl font-extrabold text-emerald-600">{{ visibility[visibility.length - 1] }} <span class="text-[11px] font-bold text-muted-foreground">{{ tx('out of 100') }}</span></p>
        <svg viewBox="0 0 200 70" preserveAspectRatio="none" class="mt-2 h-16 w-full" aria-hidden="true">
          <path :d="`${visibilityLine} V70 H0Z`" fill="#10b981" fill-opacity=".12" />
          <path :d="visibilityLine" fill="none" stroke="#10b981" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke" />
        </svg>
      </div>
    </div>
    <p class="mt-2 flex justify-between text-[11px] font-semibold text-muted-foreground"><span>{{ tx('Month {number}', { number: 1 }) }}</span><span>{{ tx('Month {number}', { number: pageOne.length }) }}</span></p>
  </div>
</template>
