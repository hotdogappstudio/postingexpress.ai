<script setup lang="ts">
// The OK and the day for several posts at once (CampaignPosts.vue): for the whole campaign, or for one network.
const props = defineProps<{
  /** The posts that are not out yet. */
  posts: CampaignPost[]
  /** Those of them that "Approve all" may take: nothing to look at (see cleanPost). */
  clean: CampaignPost[]
  approveText: string
  planText: string
  mayPost: boolean
  /** The smaller look, inside a card. */
  small?: boolean
  busy: string
  run: (key: string, fn: () => Promise<unknown>, done: string) => Promise<boolean>
}>()
const emit = defineEmits<{ fail: [text: string] }>()
const { can } = useCan()
const open = ref(false)
const time = ref('')
async function plan() {
  const at = new Date(time.value).getTime()
  const problem = scheduleProblem(at, Date.now(), tx)
  if (problem) return emit('fail', problem)
  if (await props.run('plan-all', () => $fetch('/api/posts/plan', { method: 'PUT', body: { posts: props.posts.map(p => p.id), at: new Date(at).toISOString() } }), tx('The day and time are saved.'))) open.value = false
}
const size = computed(() => props.small ? 'h-9 px-4 text-xs' : 'h-11 px-5 text-sm')
const button = 'inline-flex items-center gap-2 rounded-full font-bold disabled:opacity-50'
</script>

<template>
  <div class="flex flex-wrap items-center gap-2">
    <button v-if="can('posts.approve') && clean.length > 1" type="button" :disabled="!!busy" :class="[button, size, 'bg-primary text-white']" @click="approveAll(run, clean, t => emit('fail', t))"><AppIcon name="check" class="h-4 w-4" />{{ approveText }}</button>
    <button v-if="mayPost && !open" type="button" :disabled="!!busy" :class="[button, size, 'border border-border bg-white hover:border-primary hover:text-primary']" @click="open = true"><AppIcon name="calendar" class="h-4 w-4" />{{ planText }}</button>
    <form v-if="open" class="flex flex-wrap items-center gap-2" novalidate @submit.prevent="plan">
      <input v-model="time" type="datetime-local" :disabled="!!busy" :aria-label="tx('Day and time')" class="h-11 rounded-xl border border-border bg-white px-3 text-sm outline-none focus:border-primary">
      <button type="submit" :disabled="!!busy" :class="[button, size, 'bg-primary text-white']">{{ tx('Save') }}</button>
      <button type="button" :disabled="!!busy" :class="[button, size, 'text-muted-foreground hover:bg-muted']" @click="open = false">{{ tx('Cancel') }}</button>
    </form>
  </div>
</template>
