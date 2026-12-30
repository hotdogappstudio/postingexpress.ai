<script setup lang="ts">
// The check boxes the super admin ticks to decide what one person can do.
const model = defineModel<Permission[]>({ required: true })
defineProps<{ disabled?: boolean }>()

function toggle(id: Permission) {
  model.value = model.value.includes(id) ? model.value.filter(p => p !== id) : [...model.value, id]
}
function setGroup(ids: readonly Permission[], on: boolean) {
  const rest = model.value.filter(p => !ids.includes(p))
  model.value = on ? [...rest, ...ids] : rest
}
</script>

<template>
  <div class="grid gap-3 md:grid-cols-2">
    <fieldset v-for="g in PERMISSION_GROUPS" :key="g.id" :disabled="disabled" class="rounded-2xl border border-border p-3.5 disabled:opacity-60">
      <legend class="sr-only">{{ tx(g.label) }}</legend>
      <div class="flex items-start justify-between gap-2">
        <div>
          <p class="text-sm font-extrabold">{{ tx(g.label) }}</p>
          <p class="text-xs text-muted-foreground">{{ tx(g.blurb) }}</p>
        </div>
        <button v-if="!disabled" type="button" class="shrink-0 text-xs font-bold text-primary hover:underline" @click="setGroup(g.items.map(i => i.id), !g.items.every(i => model.includes(i.id)))">
          {{ g.items.every(i => model.includes(i.id)) ? tx('Clear') : tx('Tick all') }}
        </button>
      </div>
      <label v-for="i in g.items" :key="i.id" class="mt-2.5 flex cursor-pointer items-start gap-2.5 text-sm">
        <input type="checkbox" class="mt-0.5 h-4 w-4 shrink-0 rounded border-border accent-[#6c47ff]" :checked="model.includes(i.id)" @change="toggle(i.id)" />
        <span class="leading-snug">{{ tx(i.label) }}</span>
      </label>
    </fieldset>
  </div>
</template>
