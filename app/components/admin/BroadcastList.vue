<script setup lang="ts">
/**
 * Every broadcast email: the drafts being written, the ones going out right now, and the record of what was sent.
 * "New broadcast" makes an empty draft and opens it.
 */
const { say } = useAdminNotice()

const status = ref<BroadcastStatus | ''>('')
const page = ref(1)
watch(status, () => { page.value = 1 })
const query = computed(() => ({ status: status.value || undefined, page: page.value, pageSize: 25 }))
const { data, status: state, error, refresh } = useLazyFetch<AdminPage<AdminBroadcastRow>>('/api/admin/broadcasts', { query })

// While a broadcast is going out its numbers move, so the list is read again every few seconds.
const sending = computed(() => !!data.value?.rows.some(b => b.status === 'sending'))
let timer: ReturnType<typeof setInterval> | undefined
onMounted(() => { timer = setInterval(() => { if (sending.value && !document.hidden) refresh() }, 8000) })
onBeforeUnmount(() => clearInterval(timer))

const creating = ref(false)
const createError = ref('')
async function create() {
  creating.value = true
  createError.value = ''
  try {
    const made = await $fetch<AdminBroadcast>('/api/admin/broadcasts', { method: 'POST' })
    say('Draft made. Nothing is sent until you press Send.')
    await navigateTo(`/admin/inbox/broadcasts/${made.id}`)
  } catch (err) {
    createError.value = apiErrorMessage(err)
  } finally {
    creating.value = false
  }
}

const n = (value: number) => value.toLocaleString('en')
/** What is still to go: waiting in line, or with the mail service right now. */
const toGo = (b: AdminBroadcastRow) => Math.max(0, b.progress.total - b.progress.sent - b.progress.failed)
const languagesTitle = (b: AdminBroadcastRow) => b.languages.map(code => uiLanguage(code)?.name ?? code).join(', ')
const select = 'h-10 rounded-full border border-border bg-white px-3 text-sm font-semibold outline-none focus:border-primary'
</script>

<template>
  <div>
    <div class="mb-4 flex flex-wrap items-center gap-2">
      <select v-model="status" :class="select" aria-label="Status">
        <option value="">Every status</option>
        <option v-for="s in BROADCAST_STATUSES" :key="s" :value="s">{{ broadcastStatuses[s].label }}</option>
      </select>
      <span class="grow" />
      <button type="button" class="inline-flex h-10 items-center gap-2 rounded-full bg-primary px-5 text-sm font-bold text-white hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50" :disabled="creating" @click="create">
        <span v-if="creating" class="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />
        <AppIcon v-else name="plus" class="h-4 w-4" />New broadcast
      </button>
    </div>
    <p v-if="createError" role="alert" class="mb-4 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-800">{{ createError }}</p>

    <AdminTable :loading="state === 'pending'" :empty="!data?.rows.length" :error="error ? apiErrorMessage(error) : null"
      :empty-text="status ? 'No broadcast has this status.' : 'No broadcast yet. Press “New broadcast” to write the first one.'">
      <template #head>
        <tr>
          <th>Subject</th>
          <th>Status</th>
          <th>Languages</th>
          <th>By</th>
          <th>Sent on</th>
          <th class="num">Sent</th>
          <th class="num">Failed</th>
          <th class="num">Not sent</th>
          <th><span class="sr-only">Open</span></th>
        </tr>
      </template>
      <tr v-for="b in data?.rows ?? []" :key="b.id">
        <td class="max-w-xs">
          <NuxtLink :to="`/admin/inbox/broadcasts/${b.id}`" class="flex items-center gap-3 font-bold hover:text-primary">
            <img v-if="b.coverUrl" :src="b.coverUrl" alt="" loading="lazy" decoding="async" class="h-9 w-14 shrink-0 rounded-lg object-cover" />
            <span v-else class="grid h-9 w-14 shrink-0 place-items-center rounded-lg bg-muted text-muted-foreground"><AppIcon name="mail" class="h-4 w-4" /></span>
            <span class="min-w-0 truncate" :class="b.subject ? '' : 'font-semibold italic text-muted-foreground'">{{ b.subject || 'No subject yet' }}</span>
          </NuxtLink>
        </td>
        <td>
          <AdminBadge :tone="broadcastStatuses[b.status].tone">{{ broadcastStatuses[b.status].label }}</AdminBadge>
          <p v-if="b.note && b.status === 'sending'" class="mt-1 max-w-[14rem] text-xs font-semibold text-amber-800">On hold: open it to see why</p>
        </td>
        <td class="whitespace-nowrap" :title="languagesTitle(b)">{{ b.languages.length === 1 ? 'English only' : `${b.languages.length} languages` }}</td>
        <td class="max-w-[12rem] truncate text-muted-foreground" :title="b.sentBy ?? b.createdBy">{{ b.sentBy ?? b.createdBy }}</td>
        <td class="whitespace-nowrap text-muted-foreground">{{ b.sentAt ? fmtDateTime(b.sentAt) : '–' }}</td>
        <template v-if="b.status === 'draft'">
          <td class="num text-muted-foreground">–</td>
          <td class="num text-muted-foreground">–</td>
          <td class="num text-muted-foreground">–</td>
        </template>
        <template v-else>
          <td class="num font-semibold">{{ n(b.progress.sent) }} <span class="font-normal text-muted-foreground">of {{ n(b.progress.total) }}</span></td>
          <td class="num" :class="b.progress.failed ? 'font-bold text-rose-700' : 'text-muted-foreground'">{{ n(b.progress.failed) }}</td>
          <td class="num" :class="toGo(b) ? 'font-semibold' : 'text-muted-foreground'">{{ n(toGo(b)) }}<span v-if="b.status === 'sending' && toGo(b)" class="font-normal text-muted-foreground"> waiting</span></td>
        </template>
        <td class="text-right">
          <NuxtLink :to="`/admin/inbox/broadcasts/${b.id}`" class="rounded-full border border-border bg-white px-2.5 py-1 text-xs font-bold hover:border-primary/50 hover:text-primary">{{ b.status === 'draft' ? 'Edit' : 'Open' }}</NuxtLink>
        </td>
      </tr>
    </AdminTable>
    <AdminPager v-if="data" v-model:page="page" :page-size="data.pageSize" :total="data.total" />
  </div>
</template>
