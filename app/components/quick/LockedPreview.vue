<script setup lang="ts">
/**
 * The locked part of the free homepage check (/scan): the rest of a scan report, shown as blurred filler.
 * Nothing here is measured. Placeholder scores and leftover fixes make the shape of the trial report
 * without pretending those numbers belong to the visitor's website.
 */
const emit = defineEmits<{ 'start-trial': [] }>()

const previewScores = [
  { label: phrase('Google (SEO)'), value: 64 },
  { label: phrase('AI (GEO)'), value: 51 }
]
const leftoverFixes = [
  { title: phrase('Fix pages Google cannot find'), why: phrase('A page that is missing from search never brings a visitor.') },
  { title: phrase('Make your inner pages faster on a phone'), why: phrase('Most customers leave a page that takes too long to open.') },
  { title: phrase('Add the words customers type into Google'), why: phrase('Without those words, your pages do not show up for those searches.') }
]
const siteChecks = [
  { name: phrase('Broken links across your website'), text: phrase('Needs a scan of your whole website') },
  { name: phrase('Who AI assistants recommend instead of you'), text: phrase('Needs a scan of your whole website') },
  { name: phrase('What other websites say about you'), text: phrase('Needs a scan of your whole website') }
]
</script>

<template>
  <section class="overflow-hidden rounded-3xl border border-border bg-white p-5 shadow-soft sm:p-6">
    <h2 class="flex items-start gap-2 text-lg font-extrabold">
      <AppIcon name="report" class="mt-1 h-5 w-5 shrink-0 text-primary" />{{ tx('The rest of your report') }}
    </h2>
    <p class="mt-1 text-xs text-muted-foreground">{{ tx('These blocks are a preview of the trial report. The numbers and leftover fixes are not a measurement of your website.') }}</p>

    <!-- Visitors tap the blurred scores to see them, so a tap anywhere on the blurred part opens the sign-up box too.
         The blurred block lets taps through (`locked-blur`), so they land here. `cursor-pointer` is what makes an
         iPhone send the tap to a box that is not a button. -->
    <div class="relative mt-5 cursor-pointer" @click="emit('start-trial')">
      <div class="locked-blur space-y-6" aria-hidden="true">
        <div>
          <p class="text-xs font-extrabold uppercase tracking-wide text-muted-foreground">{{ tx('Your scores') }}</p>
          <div class="mt-3 grid grid-cols-2 gap-3">
            <div v-for="s in previewScores" :key="s.label" class="rounded-2xl border border-border p-4 text-center">
              <p class="text-xs font-bold text-muted-foreground">{{ tx(s.label) }}</p>
              <p class="mt-2 text-3xl font-extrabold">{{ s.value }}<span class="text-sm font-semibold text-muted-foreground">/100</span></p>
            </div>
          </div>
        </div>

        <div>
          <p class="text-xs font-extrabold uppercase tracking-wide text-muted-foreground">{{ tx('What to fix next') }}</p>
          <ol class="mt-3 space-y-3">
            <li v-for="(fix, i) in leftoverFixes" :key="fix.title" class="flex gap-3">
              <span class="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-amber-100 text-xs font-extrabold text-amber-800">{{ i + 3 }}</span>
              <span class="min-w-0">
                <span class="block text-sm font-bold">{{ tx(fix.title) }}</span>
                <span class="mt-0.5 block text-xs leading-snug text-muted-foreground">{{ tx(fix.why) }}</span>
              </span>
            </li>
          </ol>
        </div>

        <div>
          <p class="text-xs font-extrabold uppercase tracking-wide text-muted-foreground">{{ tx('AI visibility and whole-site checks') }}</p>
          <ul class="mt-3 space-y-2.5">
            <li v-for="c in siteChecks" :key="c.name" class="flex items-start gap-2 rounded-2xl bg-muted/50 px-3.5 py-2.5">
              <span class="mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded-full bg-zinc-100 text-zinc-400"><AppIcon name="lock" class="h-2.5 w-2.5" /></span>
              <span class="min-w-0">
                <span class="block text-sm font-bold">{{ tx(c.name) }}</span>
                <span class="block text-xs text-muted-foreground">{{ tx(c.text) }}</span>
              </span>
            </li>
          </ul>
        </div>
      </div>
      <!-- The same button as under the article sample and the facts list (ArticlePreview.vue, Details.vue). -->
      <div class="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-white via-white/90 to-transparent pb-4 pt-28">
        <button type="button" class="pointer-events-auto inline-flex h-12 w-full items-center justify-center gap-1.5 rounded-full bg-primary px-4 text-sm font-bold text-white shadow-pop transition hover:brightness-110" @click.stop="emit('start-trial')">
          {{ tx('Start your 7-day free trial') }} <AppIcon name="arrow" class="h-4 w-4" />
        </button>
      </div>
    </div>
  </section>
</template>
