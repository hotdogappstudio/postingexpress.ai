<script setup lang="ts">
// Where one post is (needs an OK, approved, time to post, posted) and the buttons for the next step. Shown under a
// post on its campaign's page, in Approvals and in the calendar. Nothing is sent from here: a person posts by hand.
const props = defineProps<{
  post: CampaignPost
  /** Why it cannot be approved as it is (see approvalStops). The reasons themselves are shown with the text. */
  stops: string[]
  busy: string
  run: (key: string, fn: () => Promise<unknown>, done: string) => Promise<boolean>
}>()
const { can } = useCan()
const mayPost = computed(() => can('social.post'))
const mayApprove = computed(() => can('posts.approve'))
const now = useNow()
const state = computed(() => postState(props.post, now.value))
const at = computed(() => `/api/posts/${props.post.id}`)
const { when } = usePostTime()

const approve = () => props.run(props.post.id, () => $fetch('/api/posts/approve', { method: 'POST', body: { posts: [{ id: props.post.id, version: props.post.version }] } }), tx('The post is approved.'))
const withdraw = () => props.run(props.post.id, () => $fetch(`${at.value}/approval`, { method: 'DELETE' }), tx('The post needs an OK again.'))

const open = ref<'' | 'time' | 'posted'>('')
const time = ref('')
const link = ref('')
function openTime() {
  time.value = props.post.plannedAt ? fieldTime(props.post.plannedAt) : ''
  open.value = 'time'
}
const setTime = (value: string | null, done: string) => props.run(props.post.id, () => $fetch('/api/posts/plan', { method: 'PUT', body: { posts: [props.post.id], at: value } }), done)
async function saveTime() {
  const chosen = new Date(time.value).getTime()
  const problem = scheduleProblem(chosen, Date.now(), tx)
  if (problem) return props.run(props.post.id, () => Promise.reject(new UploadProblem(problem)), '')
  if (await setTime(new Date(chosen).toISOString(), tx('The day and time are saved.'))) open.value = ''
}
async function clearTime() { if (await setTime(null, tx('The post has no day now.'))) open.value = '' }

async function savePosted() {
  const parsed = postedSchema.safeParse({ link: link.value })
  if (!parsed.success) return props.run(props.post.id, () => Promise.reject(new UploadProblem(tx(parsed.error.issues[0]!.message))), '')
  if (await props.run(props.post.id, () => $fetch(`${at.value}/posted`, { method: 'POST', body: parsed.data }), tx('Marked as posted.'))) { open.value = ''; link.value = '' }
}
const undoPosted = () => props.run(props.post.id, () => $fetch(`${at.value}/posted`, { method: 'DELETE' }), tx('Marked as not posted.'))

const small = 'inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-xs font-bold hover:bg-muted disabled:opacity-60'
const main = 'inline-flex h-9 items-center gap-1.5 rounded-full bg-primary px-4 text-xs font-bold text-white disabled:opacity-50'
const input = 'h-10 min-w-0 rounded-xl border border-border bg-white px-3 text-sm outline-none focus:border-primary'
</script>

<template>
  <div class="border-t border-border pt-3">
    <p class="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
      <span class="rounded-full px-2 py-0.5 text-[11px] font-bold" :class="POST_STATES[state].tone">{{ tx(POST_STATES[state].label) }}</span>
      <!-- In the browser only: the server does not know the reader's time zone. -->
      <ClientOnly>
        <span v-if="post.postedAt">{{ when(post.postedAt) }}</span>
        <span v-else-if="post.plannedAt">{{ tx('Planned for {time}', { time: when(post.plannedAt) }) }}</span>
        <span v-else>{{ tx('No day yet') }}</span>
      </ClientOnly>
      <a v-if="post.postedLink" :href="post.postedLink" target="_blank" rel="noopener noreferrer nofollow" class="font-bold text-primary hover:underline">{{ tx('See the post') }}</a>
    </p>

    <form v-if="open === 'time'" class="mt-3 flex flex-wrap items-center gap-2 rounded-xl bg-muted/40 p-3" novalidate @submit.prevent="saveTime">
      <input v-model="time" type="datetime-local" :min="fieldTime(now)" :disabled="!!busy" :aria-label="tx('Day and time')" :class="input">
      <button type="submit" :disabled="!!busy" :class="main">{{ tx('Save') }}</button>
      <button v-if="post.plannedAt" type="button" :disabled="!!busy" :class="small" @click="clearTime">{{ tx('No day') }}</button>
      <button type="button" :disabled="!!busy" :class="small" class="text-muted-foreground" @click="open = ''">{{ tx('Cancel') }}</button>
    </form>
    <form v-else-if="open === 'posted'" class="mt-3 flex flex-wrap items-center gap-2 rounded-xl bg-muted/40 p-3" novalidate @submit.prevent="savePosted">
      <input v-model="link" type="text" inputmode="url" autocapitalize="none" spellcheck="false" maxlength="500" :disabled="!!busy" :placeholder="tx('Link to the post (optional)')" :aria-label="tx('Link to the post (optional)')" :class="input" class="flex-1 basis-48">
      <button type="submit" :disabled="!!busy" :class="main">{{ tx('Save') }}</button>
      <button type="button" :disabled="!!busy" :class="small" class="text-muted-foreground" @click="open = ''">{{ tx('Cancel') }}</button>
    </form>

    <div v-else-if="mayPost || mayApprove" class="mt-2 flex flex-wrap items-center gap-1">
      <template v-if="state === 'posted'">
        <button v-if="mayPost" type="button" :disabled="!!busy" :class="small" class="text-muted-foreground" @click="undoPosted">{{ tx('Not posted after all') }}</button>
      </template>
      <template v-else>
        <button v-if="state === 'waiting' && mayApprove" type="button" :disabled="!!busy || stops.length > 0" :class="main" @click="approve"><AppIcon name="check" class="h-3.5 w-3.5" />{{ tx('Approve') }}</button>
        <button v-if="state !== 'waiting' && mayPost" type="button" :disabled="!!busy" :class="state === 'due' ? main : small" @click="open = 'posted'"><AppIcon name="check" class="h-3.5 w-3.5" />{{ tx('I posted it') }}</button>
        <button v-if="mayPost" type="button" :disabled="!!busy" :class="small" @click="openTime"><AppIcon name="calendar" class="h-3.5 w-3.5" />{{ post.plannedAt ? tx('Change the time') : tx('Choose a day') }}</button>
        <button v-if="state !== 'waiting' && mayApprove" type="button" :disabled="!!busy" :class="small" class="text-muted-foreground" @click="withdraw">{{ tx('Take back the OK') }}</button>
      </template>
    </div>
    <p v-if="state === 'waiting' && mayPost && !mayApprove" class="mt-1 text-xs text-muted-foreground">{{ tx('Someone who may approve posts has to OK it.') }}</p>
  </div>
</template>
