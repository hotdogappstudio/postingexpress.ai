<script setup lang="ts">
// Cafe24 only. A Cafe24 shop has no blog: articles are published as posts in one of the shop's boards (게시판).
// Shown on the Integrations page once the shop is connected: it reads the shop's boards and saves the one chosen.
// `current` is the board's name when one is chosen already (the person is changing it).
const props = defineProps<{ domain: string; current?: string | null }>()
const emit = defineEmits<{ chosen: [] }>()

const boards = ref<Cafe24Board[]>([])
const boardNo = ref<number | null>(null)
const loading = ref(true)
const busy = ref(false)
const error = ref('')

async function load() {
  loading.value = true
  error.value = ''
  try {
    const res = await $fetch<{ boards?: Cafe24Board[] }>('/api/connections/cafe24/board', { method: 'POST', body: { domain: props.domain } })
    boards.value = res.boards ?? []
    boardNo.value = (boards.value.find(b => b.name === props.current) ?? boards.value[0])?.no ?? null
  } catch (err) {
    boards.value = []
    error.value = apiErrorMessage(err)
  } finally {
    loading.value = false
  }
}
// Only in the browser: the boards are asked from Cafe24, and no page should wait on that.
onMounted(() => watch(() => props.domain, load, { immediate: true }))

async function save() {
  if (boardNo.value === null) return
  busy.value = true
  error.value = ''
  try {
    await $fetch('/api/connections/cafe24/board', { method: 'POST', body: { domain: props.domain, boardNo: boardNo.value } })
    emit('chosen')
  } catch (err) {
    error.value = apiErrorMessage(err)
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <form class="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950" novalidate @submit.prevent="save">
    <p class="font-bold">{{ tx('Which board should your articles go in?') }}</p>
    <p class="mt-0.5 text-xs text-amber-950/80">{{ tx('A Cafe24 shop has no blog, so each article is published as a post in one of your boards. Choose one your visitors can read, such as a news or magazine board.') }}</p>
    <p v-if="error" role="alert" class="mt-2 text-xs font-semibold text-rose-700">{{ error }}</p>

    <p v-if="loading" class="mt-3 flex items-center gap-2 text-xs"><span class="h-3.5 w-3.5 animate-spin rounded-full border-2 border-amber-300 border-t-amber-800" />{{ tx('Reading your shop\'s boards…') }}</p>
    <div v-else-if="boards.length" class="mt-3 flex flex-wrap items-center gap-2">
      <select v-model="boardNo" :aria-label="tx('Board')" class="h-9 min-w-0 max-w-full rounded-xl border border-amber-300 bg-white px-3 text-sm outline-none focus:border-primary">
        <option v-for="b in boards" :key="b.no" :value="b.no">{{ b.name }}</option>
      </select>
      <button type="submit" :disabled="busy" class="inline-flex h-9 items-center gap-1.5 rounded-full bg-primary px-4 text-xs font-bold text-white shadow-pop hover:brightness-110 disabled:opacity-60">
        <span v-if="busy" class="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white/40 border-t-white" />{{ tx('Use this board') }}
      </button>
    </div>
    <template v-else>
      <p v-if="!error" class="mt-3 text-xs font-semibold">{{ tx('We found no board that is switched on and open for everyone to read. Add one in your Cafe24 admin under Boards (게시판), then Board management (게시판 관리), and try again.') }}</p>
      <button type="button" class="mt-2 inline-flex h-8 items-center gap-1.5 rounded-full border border-amber-300 bg-white px-3 text-xs font-bold hover:bg-amber-100" @click="load"><AppIcon name="refresh" class="h-3.5 w-3.5" />{{ tx('Check again') }}</button>
    </template>
  </form>
</template>
