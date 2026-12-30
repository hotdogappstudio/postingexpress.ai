<script setup lang="ts">
/**
 * The accounts sold in modules, by module and size: how many paying and trial accounts hold each module at each
 * size, and what the modules bring in per month. Shown on the Subscriptions and the Sales page. `money` is whether
 * this staff member may see company revenue: without it only the counts show.
 */
const props = defineProps<{ report: AdminModuleReport | null | undefined; money: boolean }>()

const count = (n: number) => n.toLocaleString('en')
const anyone = computed(() => !!props.report && props.report.paying + props.report.trialing > 0)
/** The first row of each module carries the module's name, so the eye finds where one ends and the next begins. */
const rows = computed(() => (props.report?.rows ?? []).map((r, i, all) => ({ ...r, first: all[i - 1]?.module !== r.module })))
const th = 'py-2 font-bold'
</script>

<template>
  <DashCard title="By module and size" subtitle="Accounts sold in modules, right now. An account that holds two modules is counted in each of them.">
    <p v-if="!report" class="py-4 text-sm text-muted-foreground">Loading…</p>
    <p v-else-if="!anyone" class="py-4 text-sm text-muted-foreground">
      No account is sold in modules yet. Once one is, this lists how many paying and trial accounts hold each module at each size{{ money ? ', and what the modules bring in per month' : '' }}.
    </p>
    <template v-else>
      <div class="-mx-2 overflow-x-auto">
        <table class="w-full min-w-[420px] text-sm">
          <thead><tr class="text-left text-[11px] uppercase tracking-wide text-muted-foreground">
            <th :class="[th, 'px-2']">Module</th><th :class="[th, 'px-2']">Size</th><th :class="[th, 'px-2 text-right']">Paying</th><th :class="[th, 'px-2 text-right']">On free trial</th><th v-if="money" :class="[th, 'px-2 text-right']">MRR</th>
          </tr></thead>
          <tbody class="tabular-nums">
            <tr v-for="r in rows" :key="`${r.module}/${r.size}`" :class="[r.first ? 'border-t border-border' : '', r.paying || r.trialing ? '' : 'text-muted-foreground']">
              <td class="px-2 py-1.5 font-semibold text-foreground">{{ r.first ? MODULES[r.module].name : '' }}</td>
              <td class="px-2 py-1.5">{{ PLANS[r.size].name }}</td>
              <td class="px-2 py-1.5 text-right font-bold">{{ count(r.paying) }}</td>
              <td class="px-2 py-1.5 text-right">{{ count(r.trialing) }}</td>
              <td v-if="money" class="px-2 py-1.5 text-right font-bold">{{ adminUsdShort(r.mrrCents) }}</td>
            </tr>
          </tbody>
          <tfoot>
            <tr class="border-t-2 border-border font-extrabold tabular-nums">
              <td class="px-2 py-2" colspan="2">Accounts sold in modules</td>
              <td class="px-2 py-2 text-right">{{ count(report.paying) }}</td>
              <td class="px-2 py-2 text-right">{{ count(report.trialing) }}</td>
              <td v-if="money" class="px-2 py-2 text-right">{{ adminUsdShort(report.mrrCents) }}</td>
            </tr>
          </tfoot>
        </table>
      </div>
      <p class="mt-2 text-xs text-muted-foreground">
        The last row counts each account once. <template v-if="money">MRR is what each account pays per month before any discount (a yearly payer pays 12 of them at once), shared between its modules in proportion to their list prices. Free trials have not paid yet and add nothing to it.</template>
      </p>
    </template>
  </DashCard>
</template>
