<script setup lang="ts">
/**
 * The cohort grid: one row per month people joined, one column per month since, and in each box the share of them
 * who had a paid plan in that month. Darker is more. It answers "do the customers we win stay?".
 */
const props = defineProps<{
  /** The months shown, oldest first. The last one is still running. */
  months: string[]
  rows: AdminCohortRow[]
  /** What a row's "people" are: everyone who signed up that month, or everyone who first paid that month. */
  basis: 'signup' | 'paid'
}>()

const average = computed(() => cohortAverage(props.rows))
const share = (row: AdminCohortRow, k: number) => (row.size > 0 && k < row.kept.length ? row.kept[k]! / row.size * 100 : null)
// The darkest box is the highest share in the grid: among sign-ups only a few percent ever pay, and those should
// still be readable.
const highest = computed(() => Math.max(0, ...props.rows.flatMap(r => r.kept.map((_, k) => share(r, k) ?? 0))))
function tint(pct: number | null) {
  if (pct === null || highest.value <= 0) return {}
  const strength = pct / highest.value
  return { backgroundColor: `rgba(108, 71, 255, ${(0.06 + strength * 0.8).toFixed(2)})`, color: strength > 0.55 ? '#fff' : undefined }
}
const people = computed(() => (props.basis === 'paid' ? 'new paying customers' : 'sign-ups'))
const isEmpty = computed(() => average.value.size === 0)
/** The last box of every row is the month that is running now, so its number can still go up. */
const running = (row: AdminCohortRow, k: number) => k === row.kept.length - 1
const cellTitle = (row: AdminCohortRow, k: number) =>
  `${row.kept[k]!.toLocaleString('en')} of ${row.size.toLocaleString('en')} ${people.value} from ${spendMonthName(row.cohort)} had a paid plan ${k === 0 ? 'in that month' : `${k} ${k === 1 ? 'month' : 'months'} later`}${running(row, k) ? ' (this month is not over yet)' : ''}`
</script>

<template>
  <div>
    <div class="-mx-2 overflow-x-auto">
      <table class="w-full min-w-[720px] border-separate border-spacing-1 text-xs">
        <thead>
          <tr class="text-[11px] font-bold uppercase tracking-wide text-muted-foreground">
            <th class="px-2 py-1 text-left font-bold">Joined in</th>
            <th class="px-2 py-1 text-right font-bold">{{ basis === 'paid' ? 'New paying' : 'Sign-ups' }}</th>
            <th v-for="(_, k) in months" :key="k" class="px-1 py-1 text-center font-bold">{{ k === 0 ? 'Month 0' : `+${k}` }}</th>
          </tr>
        </thead>
        <tbody class="tabular-nums">
          <tr class="font-extrabold">
            <th scope="row" class="whitespace-nowrap px-2 py-1.5 text-left">All months</th>
            <td class="px-2 py-1.5 text-right">{{ average.size.toLocaleString('en') }}</td>
            <td v-for="(pct, k) in average.kept" :key="k" class="rounded-md px-1 py-1.5 text-center" :style="tint(pct)">{{ pct === null ? '–' : pctText(pct, pct < 10 && pct > 0 ? 1 : 0) }}</td>
          </tr>
          <tr v-for="row in rows" :key="row.cohort" :class="row.size ? '' : 'text-muted-foreground'">
            <th scope="row" class="whitespace-nowrap px-2 py-1.5 text-left font-semibold">{{ spendMonthShort(row.cohort) }}</th>
            <td class="px-2 py-1.5 text-right font-semibold">{{ row.size.toLocaleString('en') }}</td>
            <template v-for="(_, k) in months" :key="k">
              <td v-if="k < row.kept.length && row.size" class="rounded-md px-1 py-1.5 text-center font-semibold" :class="running(row, k) ? 'italic' : ''" :style="tint(share(row, k))" :title="cellTitle(row, k)">{{ pctText(share(row, k), share(row, k)! < 10 && share(row, k)! > 0 ? 1 : 0) }}{{ running(row, k) ? '*' : '' }}</td>
              <td v-else-if="k < row.kept.length" class="px-1 py-1.5 text-center">–</td>
              <td v-else />
            </template>
          </tr>
        </tbody>
      </table>
    </div>
    <p v-if="isEmpty" class="py-4 text-center text-sm text-muted-foreground">{{ basis === 'paid' ? 'Nobody made a first plan payment in these months.' : 'Nobody signed up in these months.' }}</p>
    <p class="mt-2 text-xs text-muted-foreground">
      Each box is the share of that month's {{ people }} who had a paid plan running at some time in the month shown. "Month 0" is the month they joined, "+1" the month after.
      * This month is not over yet, so its number can still go up.
    </p>
  </div>
</template>
