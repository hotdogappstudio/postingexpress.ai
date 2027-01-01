<script setup lang="ts">
// The buttons that copy a post, to publish it by hand. Pinterest has a box of its own for the title, the text and the
// link of a pin, so there each part has its own button.
const props = defineProps<{ network: PostNetwork; text: string; link: string | null }>()
const parts = computed(() => {
  if (props.network !== 'pinterest') return [{ id: 'all', label: tx('Copy the text'), text: props.text }]
  const { title, body } = pinParts(props.text)
  return [{ id: 'title', label: tx('Copy the title'), text: title }, { id: 'text', label: tx('Copy the text'), text: body }, { id: 'link', label: tx('Copy the link'), text: props.link ?? '' }].filter(p => p.text)
})
const copied = ref('')
const failed = ref(false)
async function copy(part: { id: string; text: string }) {
  failed.value = false
  try {
    await navigator.clipboard.writeText(part.text)
    copied.value = part.id
    setTimeout(() => { if (copied.value === part.id) copied.value = '' }, 2500)
  } catch { failed.value = true }
}
</script>

<template>
  <div class="contents">
    <button v-for="p in parts" :key="p.id" type="button" class="inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-xs font-bold hover:bg-muted" @click="copy(p)"><AppIcon :name="copied === p.id ? 'check' : 'copy'" class="h-3.5 w-3.5" />{{ copied === p.id ? tx('Copied') : p.label }}</button>
    <p v-if="failed" role="alert" class="order-last w-full text-xs font-semibold text-rose-600">{{ tx('Your browser did not allow copying. Select the text and copy it yourself.') }}</p>
  </div>
</template>
