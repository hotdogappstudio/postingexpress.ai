<script setup lang="ts">
const site = useSiteUrl()
const faq = [
  { q: phrase('What is llms.txt?'), a: phrase('llms.txt is a proposed convention: a plain-text Markdown file at the root of your site (yoursite.com/llms.txt) that gives AI assistants a short summary of your business and links to your most useful pages. It was proposed in 2024 and is described at llmstxt.org.') },
  { q: phrase('Do ChatGPT, Gemini and Claude read it?'), a: phrase('As far as we know, the major AI providers have not confirmed that they use llms.txt when answering questions, and Google has said it does not use it for Search. It costs almost nothing to add and is useful for tools and agents that do read it, but do not expect it to change rankings or recommendations on its own. Good content and clear structure matter far more.') },
  { q: phrase('Where do I put the file?'), a: phrase('Upload it so it opens at https://yourdomain.com/llms.txt. On WordPress, Shopify and Wix you may need a plugin, an app or a redirect to host a plain-text file at the root.') },
  { q: phrase('Is this tool free?'), a: phrase('Yes. It runs in your browser and nothing you type is sent to us.') }
]
// The title and description are written in shared/utils/sitePages.ts. Staff can change them in the admin area (Website → Pages).
useSeoPage({
  path: '/tools/llms-txt-generator',
  jsonLd: [
    { '@context': 'https://schema.org', '@type': 'WebApplication', name: 'llms.txt generator', url: `${site}/tools/llms-txt-generator`, applicationCategory: 'BusinessApplication', operatingSystem: 'Any', offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' } },
    breadcrumbLd(site, [{ name: 'Home', path: '' }, { name: 'Free tools', path: '/tools' }, { name: 'llms.txt generator', path: '/tools/llms-txt-generator' }]),
    faqLd(faq)
  ]
})

const form = reactive({
  name: '', summary: '', details: '',
  sections: [{ heading: 'Main pages', links: [{ title: '', url: '', note: '' }] }]
})
const output = computed(() => buildLlmsTxt(form))

const copied = ref(false)
async function copy() {
  await navigator.clipboard.writeText(output.value)
  copied.value = true
  setTimeout(() => (copied.value = false), 2000)
}
function download() {
  const url = URL.createObjectURL(new Blob([output.value], { type: 'text/plain;charset=utf-8' }))
  const a = document.createElement('a')
  a.href = url
  a.download = 'llms.txt'
  a.click()
  URL.revokeObjectURL(url)
}
const input = 'h-11 w-full rounded-xl border border-border bg-white px-3.5 text-sm outline-none focus:border-primary'
</script>

<template>
  <main>
    <section class="dots relative border-b border-border/70 px-4 py-14">
      <!-- The mascot looks over the line under this top part, beside the words. -->
      <MascotPeek class="bottom-0 left-4 w-14 sm:left-8 lg:left-6 lg:w-20" />
      <div class="mx-auto max-w-3xl text-center">
        <NuxtLinkLocale to="/tools" class="text-xs font-bold text-primary">{{ tx('Free tools') }}</NuxtLinkLocale>
        <TextParts tag="h1" class="mt-3 text-3xl font-extrabold tracking-tight sm:text-5xl" :text="tx('{mark} generator')"><template #mark><span class="squiggle">llms.txt</span></template></TextParts>
        <p class="mt-3 text-base text-muted-foreground sm:text-lg">{{ tx('Make a plain-text map of your best pages for AI assistants. Runs in your browser, nothing is sent to us.') }}</p>
        <ToolCiteLink path="/tools/llms-txt-generator" />
      </div>
    </section>

    <section class="px-4 py-12">
      <div class="mx-auto grid max-w-6xl gap-6 lg:grid-cols-2">
        <div class="space-y-4 rounded-3xl border border-border bg-white p-6">
          <label class="block text-sm font-bold">{{ tx('Site or business name') }}<input v-model="form.name" :class="input" class="mt-1.5" :placeholder="tx('Blue Door Cafe')"></label>
          <label class="block text-sm font-bold">{{ tx('One-paragraph summary') }}
            <textarea v-model="form.summary" rows="3" class="mt-1.5 w-full rounded-xl border border-border bg-white px-3.5 py-2.5 text-sm outline-none focus:border-primary" :placeholder="tx('What you do, where, and who for. State plain facts.')" />
          </label>
          <label class="block text-sm font-bold">{{ tx('Extra details') }} <span class="font-normal text-muted-foreground">{{ tx('(optional)') }}</span>
            <textarea v-model="form.details" rows="2" class="mt-1.5 w-full rounded-xl border border-border bg-white px-3.5 py-2.5 text-sm outline-none focus:border-primary" :placeholder="tx('Opening hours, languages, delivery area...')" />
          </label>

          <div v-for="(s, si) in form.sections" :key="si" class="space-y-3 rounded-2xl bg-background p-4">
            <div class="flex items-end gap-2">
              <label class="block flex-1 text-sm font-bold">{{ tx('Section heading') }}<input v-model="s.heading" :class="input" class="mt-1.5"></label>
              <button v-if="form.sections.length > 1" type="button" class="h-11 px-2 text-xs font-bold text-rose-600" @click="form.sections.splice(si, 1)">{{ tx('Remove') }}</button>
            </div>
            <div v-for="(l, li) in s.links" :key="li" class="grid gap-2 rounded-xl border border-border bg-white p-3 sm:grid-cols-2">
              <input v-model="l.title" :class="input" :placeholder="tx('Page title')" :aria-label="tx('Page title')">
              <input v-model="l.url" :class="input" placeholder="https://yoursite.com/page" :aria-label="tx('Page address')">
              <input v-model="l.note" :class="input" class="sm:col-span-2" :placeholder="tx('One line on what this page is (optional)')" :aria-label="tx('Short note')">
              <button v-if="s.links.length > 1" type="button" class="text-left text-xs font-bold text-rose-600 sm:col-span-2" @click="s.links.splice(li, 1)">{{ tx('Remove link') }}</button>
            </div>
            <button type="button" class="inline-flex h-9 items-center gap-1.5 rounded-full border border-border bg-white px-4 text-xs font-bold hover:border-primary" @click="s.links.push({ title: '', url: '', note: '' })"><AppIcon name="plus" class="h-3.5 w-3.5" />{{ tx('Add a link') }}</button>
          </div>
          <button type="button" class="inline-flex h-10 items-center gap-1.5 rounded-full border border-border px-4 text-sm font-bold hover:border-primary" @click="form.sections.push({ heading: '', links: [{ title: '', url: '', note: '' }] })"><AppIcon name="plus" class="h-4 w-4" />{{ tx('Add a section') }}</button>
        </div>

        <div class="lg:sticky lg:top-24 lg:self-start">
          <div class="rounded-3xl border border-border bg-white p-6">
            <div class="flex items-center justify-between gap-3">
              <p class="text-sm font-extrabold">{{ tx('Your llms.txt') }}</p>
              <div class="flex gap-2">
                <button type="button" class="inline-flex h-9 items-center gap-1.5 rounded-full border border-border px-4 text-xs font-bold hover:border-primary" @click="download"><AppIcon name="download" class="h-3.5 w-3.5" />{{ tx('Download') }}</button>
                <button type="button" class="inline-flex h-9 items-center gap-1.5 rounded-full bg-primary px-4 text-xs font-bold text-white" @click="copy"><AppIcon :name="copied ? 'check' : 'copy'" class="h-3.5 w-3.5" />{{ copied ? tx('Copied') : tx('Copy') }}</button>
              </div>
            </div>
            <pre class="mt-3 max-h-[28rem] overflow-auto whitespace-pre-wrap rounded-xl bg-[#1f1b2e] p-4 text-xs leading-relaxed text-[#efeaff]">{{ output }}</pre>
            <PageText tag="p" class="mt-3 text-xs text-muted-foreground" link="font-semibold text-primary underline" :text="tx('Upload it so it opens at yourdomain.com/llms.txt. Then use the [AI crawler checker](/tools/robots-checker) to confirm it is found.')" />
          </div>
        </div>
      </div>
    </section>

    <section class="px-4 pb-12">
      <div class="mx-auto max-w-3xl">
        <ScanCta :text="tx('llms.txt is one small piece. See everything AI assistants and Google find on your site with the free check.')" :button="tx('Check my site free')" />
        <PageText tag="p" class="text-sm text-muted-foreground" link="font-semibold text-primary underline" :text="tx('Learn more: [llms.txt explained: what it does and does not do](/learn/llms-txt-explained).')" />
        <PageText tag="p" class="mt-2 text-sm text-muted-foreground" link="font-semibold text-primary underline" :text="tx('PostingExpress.ai also writes the llms.txt text for your site as one of its fixes, with the steps for where to paste it: see the [website platforms it works with](/integrations).')" />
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
