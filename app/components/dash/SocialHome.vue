<script setup lang="ts">
// Home while the SEO parts are switched off (shared/utils/seoFeatures.ts): the one thing to do next, what needs an OK
// or has to be posted now, what comes up, and the brands.
const { can } = useCan()
const mayEdit = computed(() => can('brands.edit'))

const [{ data, error }, { data: posts, error: postsError }] = await Promise.all([useBrandList(), useFetch<PostSummary>('/api/posts/summary')])
const { when } = usePostTime()
const brands = computed(() => data.value?.brands.filter(b => !b.archivedAt) ?? [])

/** The next thing to do, or null when every brand is filled in. */
const next = computed(() => {
  if (!brands.value.length) {
    return {
      title: tx('Add your first brand'), text: tx('A brand is one business, shop or product line you post for.'),
      to: '/app/brands', action: tx('Add a brand')
    }
  }
  const brand = nextBrand(brands.value)
  const part = brand && nextPart(brand.parts)
  if (!brand || !part) {
    if (posts.value?.posts !== 0) return null
    return { title: tx('Make your first posts'), text: tx('Your brand is filled in. Say what you want to post about, and get a post for each market and network.'), to: '/app/campaigns', action: tx('Start a campaign') }
  }
  const text = {
    basics: tx('Say who buys from you and what makes you different.'),
    facts: tx('Add what you sell and what is true about it. Posts may only say what is written there.'),
    voice: tx('Choose how your posts should sound, and paste a few posts you like.'),
    rules: tx('Write down the words you never use and the things you never claim.'),
    markets: tx('Choose the countries you sell in and the language of the posts there.')
  }[part.id]
  return { title: tx('{brand}: fill in "{part}"', { brand: brand.name, part: tx(part.label) }), text, to: `/app/brands/${brand.id}?part=${part.id}`, action: tx('Continue') }
})
</script>

<template>
  <div>
    <DashPageHeader hub="home" :description="tx('Your brands, and what to do next.')" />

    <DashCard v-if="error || !data">
      <p role="alert" class="text-sm font-semibold text-rose-600">{{ tx('We could not load your brands. Please refresh the page.') }}</p>
    </DashCard>

    <div v-else class="space-y-6">
      <section v-if="next && (next.to === '/app/campaigns' ? can('social.post') : mayEdit)" class="flex flex-wrap items-center gap-4 rounded-3xl border border-primary/20 bg-secondary p-5 sm:p-6" aria-labelledby="next-step">
        <div class="min-w-0 flex-1 basis-64 [overflow-wrap:anywhere]">
          <p class="text-xs font-bold text-primary">{{ tx('Next step') }}</p>
          <h2 id="next-step" class="mt-0.5 text-lg font-extrabold tracking-tight">{{ next.title }}</h2>
          <p class="mt-1 text-sm text-muted-foreground">{{ next.text }}</p>
        </div>
        <NuxtLink :to="next.to" class="inline-flex h-11 items-center gap-1.5 rounded-full bg-primary px-6 text-sm font-bold text-white shadow-pop hover:brightness-110">{{ next.action }}<AppIcon name="arrow" class="h-4 w-4" /></NuxtLink>
      </section>

      <DashCard :title="tx('Your posts')">
        <p v-if="postsError || !posts" role="alert" class="text-sm font-semibold text-rose-600">{{ tx('We could not load your posts. Please refresh the page.') }}</p>
        <p v-else-if="!posts.posts" class="text-sm text-muted-foreground">{{ tx('No posts yet. They come from your campaigns.') }}</p>
        <template v-else>
          <div class="grid gap-3 sm:grid-cols-2">
            <NuxtLink v-for="n in [{ to: '/app/approvals', count: posts.waiting, label: tx('Waiting for your OK') }, { to: '/app/calendar', count: posts.due, label: tx('Time to post') }]" :key="n.to" :to="n.to" class="flex items-center gap-3 rounded-2xl border border-border p-4 hover:border-primary" :class="n.count ? 'bg-secondary' : ''">
              <span class="text-2xl font-extrabold tabular-nums" :class="n.count ? 'text-primary' : 'text-muted-foreground'">{{ n.count.toLocaleString(uiTag()) }}</span>
              <span class="min-w-0 flex-1 text-sm font-bold">{{ n.label }}</span><AppIcon name="arrow" class="h-4 w-4 shrink-0 text-muted-foreground" />
            </NuxtLink>
          </div>
          <h3 class="mt-5 text-xs font-bold text-muted-foreground">{{ tx('Coming up') }}</h3>
          <ul v-if="posts.next.length" class="mt-1 divide-y divide-border">
            <li v-for="p in posts.next" :key="p.id" class="py-2.5 text-sm [overflow-wrap:anywhere]">
              <NuxtLink :to="`/app/campaigns/${p.campaignId}`" class="flex flex-wrap items-center gap-x-2 gap-y-0.5 hover:text-primary">
                <span class="font-bold">{{ postNetworkName(p.network) }}</span><span class="text-muted-foreground">{{ countryLabel(p.country) }} · {{ p.brand }} · {{ p.campaign }}</span>
                <span class="flex items-center gap-2 text-xs text-muted-foreground sm:ml-auto"><ClientOnly>{{ when(p.plannedAt) }}</ClientOnly><span v-if="!p.approved" class="rounded-full px-2 py-0.5 text-[11px] font-bold" :class="POST_STATES.waiting.tone">{{ tx(POST_STATES.waiting.label) }}</span></span>
              </NuxtLink>
            </li>
          </ul>
          <p v-else class="mt-1 text-sm text-muted-foreground">{{ tx('Nothing is planned yet.') }}</p>
        </template>
      </DashCard>

      <DashCard :title="tx('Your brands')">
        <ul v-if="brands.length" class="divide-y divide-border">
          <li v-for="b in brands" :key="b.id" class="py-3 first:pt-0 last:pb-0">
            <NuxtLink :to="`/app/brands/${b.id}`" class="group flex items-center gap-3">
              <span class="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-primary text-sm font-extrabold uppercase text-white" aria-hidden="true">{{ [...b.name][0] }}</span>
              <span class="min-w-0 flex-1 [overflow-wrap:anywhere]">
                <span class="block text-sm font-bold group-hover:text-primary">{{ b.name }}</span>
                <DashBrandProgress :parts="b.parts" class="mt-1" />
              </span>
              <AppIcon name="arrow" class="h-4 w-4 shrink-0 text-muted-foreground group-hover:text-primary" />
            </NuxtLink>
          </li>
        </ul>
        <p v-else class="text-sm text-muted-foreground">{{ tx('No brands yet.') }}</p>
      </DashCard>
    </div>
  </div>
</template>
