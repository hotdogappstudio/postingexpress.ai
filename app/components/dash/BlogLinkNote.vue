<script setup lang="ts">
/**
 * "Is your blog in your top menu and footer?" A platform makes the blog's own page by itself, but the website's
 * menus are the owner's: with no link there, visitors never find the articles we publish.
 *
 * Shown under a published article and under the connected blog on Integrations. We look at the website's home page
 * first: with a link to the blog on it, nothing is shown. Without one the note says so, and when we cannot tell it
 * only asks. "See how" opens the platform's own steps (see blogMenuHelp). It stays until the link is there or the
 * person hides it (remembered in this browser, per website).
 */
const props = defineProps<{ connection: BlogConnection; domain: string }>()

// The steps and labels come back in the reader's language, because tx() is handed over to put them into words.
const help = computed(() => blogMenuHelp(props.connection.platform, props.connection.blogName, tx))
const hiddenKey = computed(() => `postingexpress:blog-menu-note-hidden:${props.domain}`)

/** undefined: not looked yet. null: we could not tell. */
const linked = ref<boolean | null>()
/** The blog's own page. WordPress has no fixed one, so it comes back with the check. */
const foundUrl = ref<string | null>(null)
const blogUrl = computed(() => props.connection.blogUrl ?? foundUrl.value)
const hidden = ref(true)
const open = ref(false)
const checking = ref(false)
/** The person asked us to look again: 'found' or 'missing' is said back to them. */
const again = ref<'' | 'found' | 'missing'>('')

let latest = 0
async function look(asked = false) {
  const mine = ++latest
  checking.value = true
  again.value = ''
  let found: boolean | null = null
  let page: string | null = null
  try {
    const answer = await $fetch<{ linked: boolean | null; blogUrl: string | null }>('/api/connections/blog-link', { query: { domain: props.domain } })
    found = answer.linked
    page = answer.blogUrl
  } catch { /* we cannot tell */ }
  if (mine !== latest) return
  linked.value = found
  foundUrl.value = page
  checking.value = false
  if (asked) again.value = found ? 'found' : 'missing'
}

// Only in the browser: the answer depends on what this browser remembers, and no page should wait on the shop's website.
onMounted(() => watch(() => [props.domain, props.connection.blogUrl], () => {
  linked.value = undefined
  foundUrl.value = null
  open.value = false
  again.value = ''
  hidden.value = localStorage.getItem(hiddenKey.value) === '1'
  if (help.value && !hidden.value) look()
}, { immediate: true }))

function hide() {
  hidden.value = true
  localStorage.setItem(hiddenKey.value, '1')
}

const show = computed(() => !!help.value && !hidden.value && linked.value !== undefined && (linked.value !== true || again.value === 'found'))
</script>

<template>
  <p v-if="show && again === 'found'" role="status" class="flex items-center gap-2 rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
    <AppIcon name="check" class="h-4 w-4 shrink-0" />{{ tx('Your blog is now linked from your home page, so visitors can reach your articles.') }}
  </p>
  <aside v-else-if="show && help" :aria-label="tx('Add your blog to your menu')" class="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950">
    <p class="flex flex-wrap items-center gap-x-2 gap-y-1">
      <AppIcon name="alert" class="h-4 w-4 shrink-0" />
      <b>{{ tx('Is your blog in your top menu and footer?') }}</b>
      <span v-if="linked === false">{{ tx('We could not find a link to it on your home page, so visitors cannot reach your articles yet.') }}</span>
      <button type="button" class="font-bold underline" :aria-expanded="open" @click="open = !open">{{ open ? tx('Hide the steps') : tx('See how') }}</button>
      <button type="button" class="ml-auto text-xs font-semibold text-amber-950/70 underline hover:text-amber-950" @click="hide">{{ tx('Done, hide this') }}</button>
    </p>

    <div v-if="open" class="mt-3 border-t border-amber-200 pt-3">
      <ol class="list-decimal space-y-1 pl-5">
        <li v-for="step in help.steps" :key="step">{{ step }}</li>
      </ol>
      <TextParts v-if="blogUrl" tag="p" class="mt-2 text-xs text-amber-950/80" :text="tx('Your blog page is {link}')">
        <template #link><a :href="blogUrl ?? undefined" target="_blank" rel="noopener noreferrer" class="break-all font-bold underline">{{ blogUrl }}</a></template>
      </TextParts>
      <div class="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
        <a v-if="connection.menusUrl && help.openLabel" :href="connection.menusUrl" target="_blank" rel="noopener noreferrer" class="inline-flex h-9 items-center gap-1.5 rounded-full bg-primary px-4 text-xs font-bold text-white shadow-pop hover:brightness-110">{{ help.openLabel }}<AppIcon name="external" class="h-3.5 w-3.5" /></a>
        <button type="button" :disabled="checking" class="inline-flex h-9 items-center gap-1.5 rounded-full border border-amber-300 bg-white px-4 text-xs font-bold hover:bg-amber-100 disabled:opacity-60" @click="look(true)">
          <span v-if="checking" class="h-3.5 w-3.5 animate-spin rounded-full border-2 border-amber-300 border-t-amber-800" /><AppIcon v-else name="refresh" class="h-3.5 w-3.5" />{{ tx('Check again') }}
        </button>
        <a :href="help.guideUrl" target="_blank" rel="noopener noreferrer" class="text-xs font-bold underline">{{ help.guideLabel }}</a>
      </div>
      <p v-if="again === 'missing'" role="status" class="mt-2 text-xs font-semibold">
        {{ linked === false ? tx('We still could not find the link on your home page. If you just saved the menu, try again in a minute.') : tx('We could not load your home page just now. Please try again in a minute.') }}
      </p>
    </div>
  </aside>
</template>
