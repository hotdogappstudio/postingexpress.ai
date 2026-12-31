<script setup lang="ts">
// Home while the SEO parts are switched off (shared/utils/seoFeatures.ts): the brands, and the one thing to do next.
// What to post, what needs an OK and what is scheduled come here with campaigns and the calendar (docs/ROADMAP.md).
const { can } = useCan()
const mayEdit = computed(() => can('brands.edit'))

const { data, error } = await useBrandList()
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
  if (!brand || !part) return null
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
      <section v-if="next && mayEdit" class="flex flex-wrap items-center gap-4 rounded-3xl border border-primary/20 bg-secondary p-5 sm:p-6" aria-labelledby="next-step">
        <div class="min-w-0 flex-1 basis-64 [overflow-wrap:anywhere]">
          <p class="text-xs font-bold text-primary">{{ tx('Next step') }}</p>
          <h2 id="next-step" class="mt-0.5 text-lg font-extrabold tracking-tight">{{ next.title }}</h2>
          <p class="mt-1 text-sm text-muted-foreground">{{ next.text }}</p>
        </div>
        <NuxtLink :to="next.to" class="inline-flex h-11 items-center gap-1.5 rounded-full bg-primary px-6 text-sm font-bold text-white shadow-pop hover:brightness-110">{{ next.action }}<AppIcon name="arrow" class="h-4 w-4" /></NuxtLink>
      </section>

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

      <DashCard :title="tx('What comes next')">
        <template #badge><span class="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-800">{{ tx('Coming soon') }}</span></template>
        <p class="text-sm text-muted-foreground">{{ tx('Campaigns made from your product photos, and a calendar for your posts. Both will use what you fill in here.') }}</p>
      </DashCard>
    </div>
  </div>
</template>
