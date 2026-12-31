<script setup lang="ts">
import type { SchemaKind } from '#shared/utils/schemaBuilder'

const site = useSiteUrl()
const faq = [
  { q: phrase('What is schema markup?'), a: phrase('Schema markup (structured data) is a small block of code on your page that states facts in a format machines can read: your business name, address, opening hours, products, prices or questions and answers. It uses the shared schema.org vocabulary, usually written as JSON-LD.') },
  { q: phrase('Where do I paste the code?'), a: phrase('Paste the whole script block into the HTML of the page it describes, in the head or at the end of the body. On Shopify, Wix and WordPress, look for a "custom code" or "header code" setting, or an SEO plugin that accepts JSON-LD.') },
  { q: phrase('Will schema guarantee rich results or AI mentions?'), a: phrase('No. Schema helps search engines and AI systems understand your page, but it does not guarantee any special display or recommendation. Some types, such as FAQ and HowTo rich results, are now shown only in limited cases by Google, so check current Google documentation. The facts still help machines read your page correctly.') },
  { q: phrase('How do I test it?'), a: phrase('Use Google\'s Rich Results Test and the Schema Markup Validator at validator.schema.org after you publish the page.') },
  { q: phrase('Is this tool free?'), a: phrase('Yes. It runs in your browser and nothing you type is sent to us.') }
]
// The title and description are written in shared/utils/sitePages.ts. Staff can change them in the admin area (Website → Pages).
useSeoPage({
  path: '/tools/schema-generator',
  jsonLd: [
    { '@context': 'https://schema.org', '@type': 'WebApplication', name: 'Schema markup generator', url: `${site}/tools/schema-generator`, applicationCategory: 'BusinessApplication', operatingSystem: 'Any', offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' } },
    breadcrumbLd(site, [{ name: 'Home', path: '' }, { name: 'Free tools', path: '/tools' }, { name: 'Schema markup generator', path: '/tools/schema-generator' }]),
    faqLd(faq)
  ]
})

const kinds: { key: SchemaKind; label: string }[] = [
  { key: 'local-business', label: phrase('Local business') },
  { key: 'faq', label: phrase('FAQ page') },
  { key: 'article', label: phrase('Article') },
  { key: 'product', label: phrase('Product') }
]
const businessTypes = ['LocalBusiness', 'Restaurant', 'CafeOrCoffeeShop', 'Store', 'Dentist', 'MedicalClinic', 'BeautySalon', 'HealthClub', 'RealEstateAgent', 'LegalService', 'AutoRepair', 'Hotel', 'ProfessionalService']

const kind = ref<SchemaKind>('local-business')
const f = reactive(emptyFields())
const code = computed(() => toScriptTag(buildSchema(kind.value, f)))

const copied = ref(false)
async function copy() {
  await navigator.clipboard.writeText(code.value)
  copied.value = true
  setTimeout(() => (copied.value = false), 2000)
}
const input = 'h-11 w-full rounded-xl border border-border bg-white px-3.5 text-sm outline-none focus:border-primary'
</script>

<template>
  <main>
    <section class="dots border-b border-border/70 px-4 py-14">
      <div class="mx-auto max-w-3xl text-center">
        <NuxtLinkLocale to="/tools" class="text-xs font-bold text-primary">{{ tx('Free tools') }}</NuxtLinkLocale>
        <TextParts tag="h1" class="mt-3 text-3xl font-extrabold tracking-tight sm:text-5xl" :text="tx('Schema markup {mark}')"><template #mark><span class="squiggle">{{ tx('generator') }}</span></template></TextParts>
        <p class="mt-3 text-base text-muted-foreground sm:text-lg">{{ tx('Fill in the form, copy the code, paste it on your page. Runs in your browser, nothing is sent to us.') }}</p>
      </div>
    </section>

    <section class="px-4 py-12">
      <div class="mx-auto max-w-6xl">
        <div class="flex flex-wrap gap-2" role="tablist" :aria-label="tx('Schema type')">
          <button v-for="k in kinds" :key="k.key" type="button" role="tab" :aria-selected="kind === k.key" class="rounded-full border px-4 py-2 text-sm font-bold transition"
            :class="kind === k.key ? 'border-primary bg-primary text-white' : 'border-border bg-white text-muted-foreground hover:border-primary'" @click="kind = k.key">{{ tx(k.label) }}</button>
        </div>

        <div class="mt-6 grid gap-6 lg:grid-cols-2">
          <div class="space-y-4 rounded-3xl border border-border bg-white p-6">
            <template v-if="kind === 'local-business'">
              <label class="block text-sm font-bold">{{ tx('Business type') }}
                <select v-model="f.businessType" :class="input" class="mt-1.5"><option v-for="t in businessTypes" :key="t">{{ t }}</option></select>
              </label>
              <label class="block text-sm font-bold">{{ tx('Business name') }}<input v-model="f.name" :class="input" class="mt-1.5" :placeholder="tx('Blue Door Cafe')"></label>
              <label class="block text-sm font-bold">{{ tx('Website') }}<input v-model="f.url" :class="input" class="mt-1.5" placeholder="https://bluedoor.example"></label>
              <label class="block text-sm font-bold">{{ tx('Description') }}<textarea v-model="f.description" rows="3" class="mt-1.5 w-full rounded-xl border border-border bg-white px-3.5 py-2.5 text-sm outline-none focus:border-primary" :placeholder="tx('One or two sentences on what you do and who you serve.')" /></label>
              <div class="grid gap-4 sm:grid-cols-2">
                <label class="block text-sm font-bold">{{ tx('Phone') }}<input v-model="f.phone" :class="input" class="mt-1.5" placeholder="+852 1234 5678"></label>
                <label class="block text-sm font-bold">{{ tx('Email') }}<input v-model="f.email" :class="input" class="mt-1.5" placeholder="hello@bluedoor.example"></label>
                <label class="block text-sm font-bold sm:col-span-2">{{ tx('Street address') }}<input v-model="f.street" :class="input" class="mt-1.5"></label>
                <label class="block text-sm font-bold">{{ tx('City') }}<input v-model="f.city" :class="input" class="mt-1.5"></label>
                <label class="block text-sm font-bold">{{ tx('Region / state') }}<input v-model="f.region" :class="input" class="mt-1.5"></label>
                <label class="block text-sm font-bold">{{ tx('Postal code') }}<input v-model="f.postalCode" :class="input" class="mt-1.5"></label>
                <label class="block text-sm font-bold">{{ tx('Country code') }}<input v-model="f.country" :class="input" class="mt-1.5" placeholder="HK"></label>
                <label class="block text-sm font-bold">{{ tx('Price range') }}<input v-model="f.priceRange" :class="input" class="mt-1.5" placeholder="$$"></label>
                <label class="block text-sm font-bold">{{ tx('Image URL') }}<input v-model="f.image" :class="input" class="mt-1.5"></label>
              </div>
              <label class="block text-sm font-bold">{{ tx('Opening hours') }} <span class="font-normal text-muted-foreground">{{ tx('(one per line, e.g. Mo-Fr 09:00-18:00)') }}</span>
                <textarea v-model="f.hours" rows="3" class="mt-1.5 w-full rounded-xl border border-border bg-white px-3.5 py-2.5 text-sm outline-none focus:border-primary" placeholder="Mo-Fr 09:00-18:00&#10;Sa 10:00-16:00" />
              </label>
            </template>

            <template v-else-if="kind === 'faq'">
              <div v-for="(item, i) in f.faq" :key="i" class="space-y-2 rounded-2xl bg-background p-4">
                <label class="block text-sm font-bold">{{ tx('Question {n}', { n: i + 1 }) }}<input v-model="item.q" :class="input" class="mt-1.5"></label>
                <label class="block text-sm font-bold">{{ tx('Answer') }}<textarea v-model="item.a" rows="3" class="mt-1.5 w-full rounded-xl border border-border bg-white px-3.5 py-2.5 text-sm outline-none focus:border-primary" /></label>
                <button v-if="f.faq.length > 1" type="button" class="text-xs font-bold text-rose-600" @click="f.faq.splice(i, 1)">{{ tx('Remove this question') }}</button>
              </div>
              <button type="button" class="inline-flex h-10 items-center gap-1.5 rounded-full border border-border px-4 text-sm font-bold hover:border-primary" @click="f.faq.push({ q: '', a: '' })"><AppIcon name="plus" class="h-4 w-4" />{{ tx('Add a question') }}</button>
              <p class="text-xs text-muted-foreground">{{ tx('The questions and answers must also be visible on the page itself.') }}</p>
            </template>

            <template v-else-if="kind === 'article'">
              <label class="block text-sm font-bold">{{ tx('Headline') }}<input v-model="f.headline" :class="input" class="mt-1.5"></label>
              <label class="block text-sm font-bold">{{ tx('Article URL') }}<input v-model="f.url" :class="input" class="mt-1.5" placeholder="https://yoursite.com/blog/post"></label>
              <label class="block text-sm font-bold">{{ tx('Summary') }}<textarea v-model="f.description" rows="3" class="mt-1.5 w-full rounded-xl border border-border bg-white px-3.5 py-2.5 text-sm outline-none focus:border-primary" /></label>
              <div class="grid gap-4 sm:grid-cols-2">
                <label class="block text-sm font-bold">{{ tx('Author') }}<input v-model="f.author" :class="input" class="mt-1.5"></label>
                <label class="block text-sm font-bold">{{ tx('Image URL') }}<input v-model="f.image" :class="input" class="mt-1.5"></label>
                <label class="block text-sm font-bold">{{ tx('Published') }}<input v-model="f.published" type="date" :class="input" class="mt-1.5"></label>
                <label class="block text-sm font-bold">{{ tx('Last updated') }}<input v-model="f.modified" type="date" :class="input" class="mt-1.5"></label>
              </div>
            </template>

            <template v-else>
              <label class="block text-sm font-bold">{{ tx('Product name') }}<input v-model="f.name" :class="input" class="mt-1.5"></label>
              <label class="block text-sm font-bold">{{ tx('Product page URL') }}<input v-model="f.url" :class="input" class="mt-1.5"></label>
              <label class="block text-sm font-bold">{{ tx('Description') }}<textarea v-model="f.description" rows="3" class="mt-1.5 w-full rounded-xl border border-border bg-white px-3.5 py-2.5 text-sm outline-none focus:border-primary" /></label>
              <div class="grid gap-4 sm:grid-cols-2">
                <label class="block text-sm font-bold">{{ tx('Brand') }}<input v-model="f.brand" :class="input" class="mt-1.5"></label>
                <label class="block text-sm font-bold">{{ tx('Image URL') }}<input v-model="f.image" :class="input" class="mt-1.5"></label>
                <label class="block text-sm font-bold">{{ tx('Price') }}<input v-model="f.price" :class="input" class="mt-1.5" placeholder="29.90"></label>
                <label class="block text-sm font-bold">{{ tx('Currency') }}<input v-model="f.currency" :class="input" class="mt-1.5" placeholder="USD"></label>
                <label class="block text-sm font-bold sm:col-span-2">{{ tx('Availability') }}
                  <select v-model="f.availability" :class="input" class="mt-1.5"><option value="InStock">{{ tx('In stock') }}</option><option value="OutOfStock">{{ tx('Out of stock') }}</option><option value="PreOrder">{{ tx('Pre-order') }}</option></select>
                </label>
              </div>
            </template>
          </div>

          <div class="lg:sticky lg:top-24 lg:self-start">
            <div class="rounded-3xl border border-border bg-white p-6">
              <div class="flex items-center justify-between gap-3">
                <p class="text-sm font-extrabold">{{ tx('Your code') }}</p>
                <button type="button" class="inline-flex h-9 items-center gap-1.5 rounded-full bg-primary px-4 text-xs font-bold text-white" @click="copy"><AppIcon :name="copied ? 'check' : 'copy'" class="h-3.5 w-3.5" />{{ copied ? tx('Copied') : tx('Copy') }}</button>
              </div>
              <pre class="mt-3 max-h-[28rem] overflow-auto rounded-xl bg-[#1f1b2e] p-4 text-xs leading-relaxed text-[#efeaff]">{{ code }}</pre>
              <p class="mt-3 text-xs text-muted-foreground">{{ tx('Test it with Google\'s Rich Results Test and validator.schema.org after publishing.') }}</p>
            </div>
          </div>
        </div>

        <ScanCta :text="tx('Not sure which pages are missing schema? The free check looks at your whole site and tells you.')" :button="tx('Check my site free')" />
      </div>
    </section>

    <section class="px-4 pb-12">
      <div class="mx-auto max-w-3xl">
        <PageText tag="p" class="text-sm text-muted-foreground" link="font-semibold text-primary underline" :text="tx('Learn more: [the schema markup guide](/learn/schema-markup-guide).')" />
        <PageText tag="p" class="mt-2 text-sm text-muted-foreground" link="font-semibold text-primary underline" :text="tx('Rather not write it yourself? A PostingExpress.ai scan writes the structured data for your own pages, ready to paste: see the [sample SEO and GEO report](/results) and [plans and pricing](/pricing).')" />
        <h2 class="mt-6 text-2xl font-extrabold">{{ tx('Frequently asked questions') }}</h2>
        <div class="mt-4 space-y-3">
          <details v-for="q in faq" :key="q.q" class="group rounded-2xl border border-border bg-white p-5">
            <summary class="flex cursor-pointer list-none items-center justify-between gap-4 font-bold">{{ tx(q.q) }}<AppIcon name="chevron" class="h-4 w-4 shrink-0 text-primary transition group-open:rotate-180" /></summary>
            <p class="mt-3 text-sm leading-relaxed text-muted-foreground">{{ tx(q.a) }}</p>
          </details>
        </div>
      </div>
    </section>
  </main>
</template>
