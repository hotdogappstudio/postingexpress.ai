<script setup lang="ts">
// Ranked rows with a score bar. `score` is 0-100. Rows are shown in the order given (best first).
defineProps<{
  title?: string
  scoreLabel?: string
  headers?: string[]
  rows: { name: string; score: number; cells?: string[] }[]
  note?: string
}>()
</script>

<template>
  <div class="not-prose my-6">
    <p v-if="title" class="mb-2 text-sm font-extrabold">{{ title }}</p>
    <div class="learn-table">
      <table>
        <thead>
          <tr>
            <th class="w-10">#</th>
            <th>{{ tx('Name') }}</th>
            <th v-for="h in headers" :key="h">{{ h }}</th>
            <th class="min-w-[9rem]">{{ scoreLabel || tx('Score') }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="(r, i) in rows" :key="r.name">
            <td class="font-extrabold text-primary">{{ i + 1 }}</td>
            <td class="font-semibold">{{ r.name }}</td>
            <td v-for="(c, j) in r.cells" :key="j">{{ c }}</td>
            <td>
              <div class="flex items-center gap-2">
                <div class="h-2 flex-1 overflow-hidden rounded-full bg-muted"><div class="h-full rounded-full bg-primary" :style="{ width: `${Math.max(0, Math.min(100, r.score))}%` }" /></div>
                <span class="w-7 text-right text-xs font-bold tabular-nums">{{ r.score }}</span>
              </div>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
    <p v-if="note" class="mt-2 text-xs text-muted-foreground">{{ note }}</p>
  </div>
</template>
