<script setup lang="ts">
// The technical issues of one level of the report. An issue carries the level the scan's analysis gave it; reports
// made before the levels existed have none, and their issues are all shown under Level 2 (see issuesAt).
const props = defineProps<{ level: Exclude<FixLevel, 'blocked'> }>()
const { seo, lb, issuesAt } = useReportView()
const list = computed(() => issuesAt(props.level))
</script>

<template>
  <ul v-if="seo && list.length" class="space-y-2">
    <li v-for="{ t, i } in list" :key="`${i}-${t.title}`" class="rounded-xl border border-border p-3 text-sm" :class="lb(i, seo.technicalIssues.length)">
      <p class="flex items-center gap-2 font-bold"><span class="rounded-full px-2 py-0.5 text-[10px]" :class="reportSeverityTone(t.severity)">{{ tx(REPORT_SEVERITY_LABEL[t.severity] ?? t.severity) }}</span>{{ t.title }}</p>
      <p class="mt-1 text-xs text-muted-foreground">{{ t.detail }}</p>
      <p v-if="t.pages.length" class="mt-1 truncate text-[11px] text-muted-foreground">{{ t.pages.join(', ') }}</p>
    </li>
  </ul>
</template>
