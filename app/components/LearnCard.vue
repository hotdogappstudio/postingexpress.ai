<script setup lang="ts">
import type { LearnArticleCard } from '~/utils/learn'

const props = defineProps<{ article: LearnArticleCard }>()
const level = computed(() => levelOf(props.article.level))

// Filled in the browser after mount (see useReadArticles), so it never causes a server/client mismatch.
const { isRead, load } = useReadArticles()
onMounted(load)
const read = computed(() => isRead(props.article.path))
</script>

<template>
  <NuxtLinkLocale :to="article.path" class="group flex flex-col rounded-2xl border border-border bg-white p-5 transition hover:-translate-y-0.5 hover:border-primary hover:shadow-soft">
    <div class="flex flex-wrap items-center gap-2 text-[11px] font-bold">
      <span class="rounded-full px-2.5 py-0.5" :class="level?.badge">{{ level ? tx(level.label) : '' }}</span>
      <span class="text-muted-foreground">{{ tx(topicLabel(article.topic)) }} · {{ tx('{minutes} min', { minutes: article.readMinutes }) }}</span>
    </div>
    <h3 class="mt-3 text-base font-extrabold leading-snug group-hover:text-primary">{{ article.title }}</h3>
    <p v-if="article.description" class="mt-2 line-clamp-3 text-sm leading-relaxed text-muted-foreground">{{ article.description }}</p>
    <div class="mt-auto flex items-end justify-between gap-3 pt-4">
      <p class="text-xs font-semibold text-muted-foreground">{{ tx('Updated {date}', { date: formatDate(article.updated) }) }}</p>
      <span v-if="read" class="inline-flex shrink-0 items-center gap-1 rounded-full bg-secondary px-2.5 py-1 text-[11px] font-bold text-primary" :title="tx('You have opened this article')">
        <AppIcon name="check" class="h-3 w-3" />{{ tx('Read') }}
      </span>
    </div>
  </NuxtLinkLocale>
</template>
