<script setup lang="ts">
const props = defineProps<{ page: number; pageSize: number; total: number }>()
defineEmits<{ 'update:page': [page: number] }>()

const first = computed(() => (props.total ? (props.page - 1) * props.pageSize + 1 : 0))
const last = computed(() => Math.min(props.total, props.page * props.pageSize))
const pages = computed(() => Math.max(1, Math.ceil(props.total / props.pageSize)))
</script>

<template>
  <div class="mt-3 flex items-center justify-between gap-3 text-xs font-semibold text-muted-foreground">
    <p class="tabular-nums">{{ total ? `${first.toLocaleString('en')}–${last.toLocaleString('en')} of ${total.toLocaleString('en')}` : '0 results' }}</p>
    <div v-if="pages > 1" class="flex items-center gap-2">
      <button type="button" class="h-8 rounded-full border border-border bg-white px-3 font-bold text-foreground hover:border-primary/50 disabled:cursor-not-allowed disabled:opacity-40" :disabled="page <= 1" @click="$emit('update:page', page - 1)">Previous</button>
      <span class="tabular-nums">Page {{ page }} of {{ pages }}</span>
      <button type="button" class="h-8 rounded-full border border-border bg-white px-3 font-bold text-foreground hover:border-primary/50 disabled:cursor-not-allowed disabled:opacity-40" :disabled="page >= pages" @click="$emit('update:page', page + 1)">Next</button>
    </div>
  </div>
</template>
