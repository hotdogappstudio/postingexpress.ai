<script setup lang="ts">
/**
 * Shown after someone taps Google inside an in-app browser (Instagram, Facebook, KakaoTalk…), where Google refuses
 * to log people in. The page has already tried to open itself in the phone's own browser; this says so, and how to
 * do it by hand when nothing opened. `url` is the address to carry on at: it goes straight on to Google login.
 */
const props = defineProps<{ url: string }>()

const link = computed(() => externalBrowserLink(props.url))
const copied = ref(false)

function open() {
  if (link.value) window.location.href = link.value
}

async function copy() {
  try {
    await navigator.clipboard.writeText(props.url)
    copied.value = true
    setTimeout(() => { copied.value = false }, 2500)
  } catch { /* the in-app browser does not allow it: the menu still works */ }
}
</script>

<template>
  <div class="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950" role="status">
    <p class="font-bold">{{ tx('Google login opens in your phone\'s browser') }}</p>
    <p class="mt-1 text-amber-900/90">{{ tx('Google does not allow login inside apps like Instagram, Facebook or KakaoTalk.') }}</p>
    <p class="mt-1 text-amber-900/90">
      {{ link
        ? tx('We are opening this page in your browser, where you can continue with Google. If nothing opens, tap the menu at the top of this screen and choose Open in browser, or copy the link and paste it into Chrome or Safari.')
        : tx('To continue with Google, tap the menu at the top of this screen and choose Open in browser, or copy the link and paste it into Chrome or Safari.') }}
    </p>
    <div class="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1">
      <button v-if="link" type="button" class="text-sm font-bold text-primary underline" @click="open">{{ tx('Open in my browser') }}</button>
      <button type="button" class="text-sm font-bold text-primary underline" @click="copy">{{ copied ? tx('Link copied') : tx('Copy page link') }}</button>
    </div>
    <p class="mt-2 text-amber-900/90">{{ tx('You can also continue right here with your email or another login.') }}</p>
  </div>
</template>
