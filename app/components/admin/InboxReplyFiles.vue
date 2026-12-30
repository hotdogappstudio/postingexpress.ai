<script setup lang="ts">
// The files of a reply in the admin Inbox: the "Attach files" button and the list of what goes out with the reply.
// A file starts uploading the moment it is chosen (see app/utils/inboxAttach.ts); the reply can be sent once every
// file in the list has arrived. The page can hand over files too (dropped on the conversation, or pasted): `add`.
const props = defineProps<{ ticketId: string; disabled?: boolean }>()
const files = defineModel<ReplyFile[]>({ required: true })

const picker = ref<HTMLInputElement>()
/** Why a chosen file was not added to the list. */
const refused = ref('')
watch(() => props.ticketId, () => { refused.value = '' })

/** The files that count for the limits: one that failed does not go out, so it takes no room. */
const going = computed(() => files.value.filter(f => f.state !== 'failed'))
const full = computed(() => going.value.length >= INBOX_ATTACH_MAX_FILES)
const failed = computed(() => files.value.filter(f => f.state === 'failed'))
const rules = `Up to ${INBOX_ATTACH_MAX_FILES} files, ${fileSizeText(INBOX_ATTACH_MAX_BYTES)} each and ${fileSizeText(INBOX_ATTACH_TOTAL_BYTES)} together: ${INBOX_ATTACH_TYPE_WORDS}. You can also drop files on the conversation, or paste a picture into your reply.`

function add(list: FileList | File[] | null | undefined) {
  const chosen = [...(list ?? [])]
  if (!chosen.length || props.disabled) return
  const problems: string[] = []
  for (const file of chosen) {
    const problem = attachFileProblem(file.name, file.size, file.type) || attachListProblem([...going.value.map(f => f.sizeBytes), file.size])
    if (problem) problems.push(problem)
    else files.value = [...files.value, attachReplyFile(props.ticketId, file)]
  }
  // The same reason is said once ("5 files at most"), however many files it stopped.
  refused.value = [...new Set(problems)].join(' ')
}
function picked(e: Event) {
  const input = e.target as HTMLInputElement
  add(input.files)
  // So the same file can be chosen again after it was taken off.
  input.value = ''
}
function remove(file: ReplyFile) {
  removeReplyFile(props.ticketId, file)
  files.value = files.value.filter(f => f.key !== file.key)
  refused.value = ''
}

defineExpose({ add })
</script>

<template>
  <div class="mt-2 text-xs">
    <input ref="picker" type="file" multiple :accept="INBOX_ATTACH_ACCEPT" class="hidden" @change="picked" />
    <div class="flex flex-wrap items-center gap-2">
      <button
        type="button"
        class="inline-flex h-8 items-center gap-1.5 rounded-full border border-border bg-white px-3.5 font-bold hover:border-primary/50 hover:text-primary disabled:opacity-60"
        :disabled="disabled || full"
        :title="full ? `One reply can carry ${INBOX_ATTACH_MAX_FILES} files at most.` : rules"
        @click="picker?.click()"
      >
        <AppIcon name="paperclip" class="h-3.5 w-3.5" />Attach files
      </button>
      <ul v-if="files.length" class="contents" aria-label="Files attached to your reply">
        <li
          v-for="f in files"
          :key="f.key"
          class="inline-flex h-8 min-w-0 max-w-full items-center gap-1.5 rounded-full border pl-3 pr-1 font-semibold"
          :class="f.state === 'failed' ? 'border-rose-200 bg-rose-50 text-rose-700' : 'border-border bg-white'"
        >
          <span v-if="f.state === 'sending'" class="h-3.5 w-3.5 shrink-0 animate-spin rounded-full border-2 border-primary/30 border-t-primary" />
          <AppIcon v-else :name="f.state === 'failed' ? 'alert' : 'file'" class="h-3.5 w-3.5 shrink-0" :class="f.state === 'failed' ? '' : 'text-muted-foreground'" />
          <span class="min-w-0 max-w-48 truncate" :title="f.name">{{ f.name }}</span>
          <span class="shrink-0 font-normal" :class="f.state === 'failed' ? '' : 'text-muted-foreground'">
            {{ f.state === 'sending' ? `${Math.round(f.progress * 100)}%` : f.state === 'failed' ? 'not attached' : fileSizeText(f.sizeBytes) }}
          </span>
          <button type="button" class="grid h-6 w-6 shrink-0 place-items-center rounded-full hover:bg-muted disabled:opacity-60" :disabled="disabled" :aria-label="`Take ${f.name} off the reply`" title="Take it off the reply" @click="remove(f)">
            <AppIcon name="x" class="h-3 w-3" />
          </button>
        </li>
      </ul>
    </div>
    <p v-for="f in failed" :key="f.key" role="alert" class="mt-1.5 font-semibold text-rose-700 [overflow-wrap:anywhere]">{{ f.name }} could not be attached: {{ f.problem }} Take it off the reply, then attach it again.</p>
    <p v-if="refused" role="alert" class="mt-1.5 font-semibold text-amber-800 [overflow-wrap:anywhere]">{{ refused }}</p>
  </div>
</template>
