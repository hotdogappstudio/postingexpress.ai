<script setup lang="ts">
// The title and description are written in shared/utils/sitePages.ts. Staff can change them in the admin area (Website → Pages).
useSeoPage({ path: '/free-check' })
// Whether the product is sold in modules (SEO & GEO Scan, AI Content): the part about the free trial then says
// which module gives what.
const modules = useModuleSales()

const route = useRoute()
const { sites } = useAuth()
const notice = computed(() => route.query.expired ? 'expired' : route.query.upgrade ? 'upgrade' : null)

const domain = ref(sites.value[0]?.domain ?? '')
const error = ref('')
const checking = ref(false)

const perks = [
  { icon: 'search', title: phrase('Google visibility score'), body: phrase('How easy it is for customers to find you on Google today.') },
  { icon: 'sparkle', title: phrase('AI visibility score'), body: phrase('Whether AI assistants like Perplexity and Gemini mention you.') },
  { icon: 'list', title: phrase('16-point health check'), body: phrase('Every website is rated on the same 8 Google and 8 AI checks.') },
  { icon: 'pen', title: phrase('Your top fixes, in plain words'), body: phrase('Sorted by what brings you the most customers first.') }
]

const forWho = [
  phrase('Shopify, Wix and WordPress owners who want a plain-English report'),
  phrase('Small shops that cannot afford a full SEO agency audit'),
  phrase('Anyone curious whether ChatGPT or Google already know their brand')
]

let warmTimer: ReturnType<typeof setTimeout> | undefined
watch(domain, value => {
  clearTimeout(warmTimer)
  warmTimer = setTimeout(() => warmScreenshot(cleanDomain(value)), 900)
})
onBeforeUnmount(() => clearTimeout(warmTimer))

function startCheck() {
  error.value = websiteFormError(domain.value)
  if (error.value) return
  const cleaned = cleanDomain(domain.value)
  warmScreenshot(cleaned)
  checking.value = true
  navigateTo({ path: '/scan', query: { site: cleaned } })
}
</script>

<template>
  <main>
    <section class="dots border-b border-border/70 px-4 py-16 sm:py-20">
      <div class="mx-auto max-w-2xl text-center">
        <div v-if="notice === 'expired'" class="mb-8 flex flex-col items-start gap-3 rounded-3xl border border-rose-200 bg-rose-50 p-5 text-left text-rose-900 sm:flex-row sm:items-center">
          <AppIcon name="lock" class="h-5 w-5 shrink-0" />
          <PageText tag="p" class="flex-1 text-sm" bold="" :text="tx('**Your subscription has ended**, so your dashboard is locked. Renew to run new analyses and get your dashboard back.')" />
          <NuxtLink to="/app/billing" class="inline-flex h-10 shrink-0 items-center rounded-full bg-rose-600 px-5 text-sm font-bold text-white">{{ tx('Renew my plan') }}</NuxtLink>
        </div>
        <div v-else-if="notice === 'upgrade'" class="mb-8 flex items-start gap-3 rounded-3xl border border-violet-200 bg-secondary p-5 text-left">
          <AppIcon name="sparkle" class="mt-0.5 h-5 w-5 shrink-0 text-primary" />
          <PageText tag="p" class="text-sm" bold="" :text="tx('Your dashboard and analysis come with the **7-day free trial**. Enter your website below, then start your trial to run it.')" />
        </div>
        <span class="rounded-full bg-secondary px-3 py-1 text-xs font-bold text-primary">{{ tx('Free website check') }}</span>
        <h1 class="mt-4 text-4xl font-extrabold tracking-tight sm:text-5xl">{{ tx('Free SEO and AI visibility check for your website') }}</h1>
        <p class="mt-4 text-base text-muted-foreground sm:text-lg">{{ tx('Type your website and start your 7-day free trial. Your first report is ready in about a minute. $0 today, no tech skills.') }}</p>
        <p class="mt-3 text-sm font-semibold text-foreground">{{ tx('Who this is for: small business owners who want to see how Google and AI see their site before they pay for a plan.') }}</p>

        <form class="mx-auto mt-8 flex max-w-xl flex-col gap-2 rounded-3xl border-2 border-primary/20 bg-white p-2 shadow-pop sm:flex-row sm:rounded-full" @submit.prevent="startCheck">
          <label for="check-domain" class="sr-only">{{ tx('Your website') }}</label>
          <div class="flex min-w-0 flex-1 items-center gap-2 px-4">
            <AppIcon name="globe" class="h-5 w-5 shrink-0 text-primary" />
            <input id="check-domain" v-model="domain" type="text" inputmode="url" autocomplete="url" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="yourshop.com" class="h-12 w-full bg-transparent text-base outline-none placeholder:text-zinc-400" />
          </div>
          <button type="submit" :disabled="checking" class="inline-flex h-12 items-center justify-center gap-2 rounded-full bg-primary px-6 text-[15px] font-bold text-white transition hover:brightness-110 disabled:opacity-80">
            <span v-if="checking" class="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />
            {{ checking ? tx('Starting…') : tx('Check my website free') }}
          </button>
        </form>
        <p v-if="error" class="mt-3 text-sm font-medium text-rose-600">{{ error }}</p>

        <div class="mt-6 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-sm text-muted-foreground">
          <span class="flex items-center gap-1.5"><AppIcon name="check" class="h-4 w-4 text-emerald-600" />{{ tx('7-day free trial') }}</span>
          <span class="flex items-center gap-1.5"><AppIcon name="check" class="h-4 w-4 text-emerald-600" />{{ tx('$0 today, cancel anytime') }}</span>
          <span class="flex items-center gap-1.5"><AppIcon name="check" class="h-4 w-4 text-emerald-600" />{{ tx('Works with Shopify, Wix & WordPress') }}</span>
        </div>
        <PageText v-if="SEO_FEATURES_LIVE" tag="p" class="mt-4 text-sm" link="font-bold text-primary underline underline-offset-2" :text="tx('[View a sample report before starting](/results)')" />
        <PageText tag="p" class="mt-2 text-sm" link="font-bold text-primary underline underline-offset-2" :text="tx('[See prices after the free trial](/pricing)')" />
      </div>
    </section>

    <section class="border-b border-border/70 px-4 py-10">
      <div class="mx-auto max-w-3xl">
        <h2 class="text-center text-xl font-extrabold sm:text-2xl">{{ tx('A good fit if you are') }}</h2>
        <ul class="mt-6 space-y-2.5">
          <li v-for="line in forWho" :key="line" class="flex items-start gap-2.5 rounded-2xl border border-border bg-white p-4 text-sm font-medium shadow-soft">
            <AppIcon name="check" class="mt-0.5 h-4 w-4 shrink-0 text-primary" />
            <span>{{ tx(line) }}</span>
          </li>
        </ul>
      </div>
    </section>

    <section class="px-4 py-14">
      <div class="mx-auto max-w-3xl">
        <!-- Sold in modules, the four boxes below are what a trial of SEO & GEO Scan shows; AI Content's trial is the line under them. -->
        <h2 v-if="modules" class="text-center text-2xl font-extrabold sm:text-3xl">{{ tx('What you get in a free trial of SEO & GEO Scan') }}</h2>
        <h2 v-else class="text-center text-2xl font-extrabold sm:text-3xl">{{ tx('What you\'ll get in your free trial') }}</h2>
        <div class="mt-8 grid gap-4 sm:grid-cols-2">
          <div v-for="p in perks" :key="p.title" class="rounded-3xl border border-border bg-white p-6">
            <span class="grid h-10 w-10 place-items-center rounded-2xl bg-secondary text-primary"><AppIcon :name="p.icon" class="h-5 w-5" /></span>
            <h3 class="mt-4 font-extrabold">{{ tx(p.title) }}</h3>
            <p class="mt-1.5 text-sm leading-relaxed text-muted-foreground">{{ tx(p.body) }}</p>
          </div>
        </div>
        <p v-if="modules" class="mt-6 text-center text-sm leading-relaxed text-muted-foreground">{{ tx('Pick AI Content as well, or instead, and your trial writes {articles} AI articles for your website.', { articles: MODULE_TRIAL.articles }) }}</p>

        <p class="mt-8 text-center text-sm text-muted-foreground">
          {{ tx('Already have an account?') }}
          <NuxtLink to="/login" class="font-bold text-primary hover:underline">{{ tx('Log in') }}</NuxtLink>
        </p>
      </div>
    </section>
  </main>
</template>
