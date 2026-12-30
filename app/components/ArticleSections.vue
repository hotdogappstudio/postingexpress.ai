<script setup lang="ts">
import type { ArticleSection } from '~/utils/article'

// The pages that use this keep their text in English, marked with phrase(). It is put in the reader's language here.
defineProps<{ sections: ArticleSection[]; tocTitle?: string }>()
</script>

<template>
  <section class="px-4 py-14">
    <div class="mx-auto grid max-w-5xl gap-8 lg:grid-cols-12">
      <aside class="lg:col-span-3">
        <nav class="sticky top-24 rounded-2xl border border-border bg-white p-5">
          <p class="text-xs font-bold uppercase tracking-wider text-muted-foreground">{{ tocTitle || tx('On this page') }}</p>
          <ol class="mt-3 space-y-2 text-sm font-semibold text-muted-foreground">
            <li v-for="(s, i) in sections" :key="s.id">
              <a :href="`#${s.id}`" class="hover:text-primary">{{ i + 1 }}. {{ tx(s.title) }}</a>
            </li>
          </ol>
        </nav>
      </aside>
      <article class="space-y-6 lg:col-span-9">
        <div v-for="s in sections" :id="s.id" :key="s.id" class="scroll-mt-24 rounded-3xl border border-border bg-white p-7 sm:p-8">
          <h2 class="text-xl font-extrabold sm:text-2xl">{{ tx(s.title) }}</h2>
          <p v-for="p in s.paragraphs" :key="p" class="mt-3 text-sm leading-relaxed text-muted-foreground sm:text-base">{{ tx(p) }}</p>
          <ul v-if="s.bullets?.length" class="mt-4 space-y-2.5 text-sm sm:text-base">
            <li v-for="b in s.bullets" :key="b" class="flex items-start gap-2.5">
              <AppIcon name="check" class="mt-1 h-4 w-4 shrink-0 text-primary" />
              <span>{{ tx(b) }}</span>
            </li>
          </ul>
          <p v-if="s.tip" class="mt-5 rounded-2xl bg-accent px-4 py-3 text-sm font-semibold text-accent-foreground">
            {{ tx('Tip: {tip}', { tip: tx(s.tip) }) }}
          </p>
        </div>
      </article>
    </div>
  </section>
</template>
