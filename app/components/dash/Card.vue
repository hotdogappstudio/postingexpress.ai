<script setup lang="ts">
/**
 * A white box with a title. With `collapsible` the title becomes a button that folds the box away, which keeps long pages
 * (like the full report) short. `open` is the starting state. A link to #this-box opens it, and the page-wide
 * "Expand all / Collapse all" (see useFoldAll) opens or closes every collapsible box at once.
 * Slots: `action` for buttons beside the title (they drop under it on a phone), `badge` for a small label that stays
 * at the top right on every width.
 * `alert`: the subtitle says that something did not work, so it is red (see .cursor/rules/red-notices.mdc).
 */
const props = withDefaults(defineProps<{ title?: string; subtitle?: string; id?: string; collapsible?: boolean; open?: boolean; dense?: boolean; alert?: boolean }>(), { open: true })

const isOpen = ref(!props.collapsible || props.open)
const bodyId = `${useId()}-body`
const fold = useFoldAll()

watch(() => fold.value.tick, () => { if (props.collapsible) isOpen.value = fold.value.open })

// Following a link to this box (the report's section bar, "Open report", a shared link) must show what it points at.
// Also when the link points at something around this box (a group of boxes) or inside it.
const root = ref<HTMLElement | null>(null)
function openIfTargeted(hash: string | null | undefined) {
  if (!props.collapsible || !root.value || !hash || hash.length < 2) return
  const target = document.getElementById(decodeURIComponent(hash.slice(1)))
  if (target && (target.contains(root.value) || root.value.contains(target))) isOpen.value = true
}
const showIfTargeted = () => openIfTargeted(location.hash)
const onDocumentClick = (e: MouseEvent) => openIfTargeted((e.target as Element | null)?.closest?.('a[href^="#"]')?.getAttribute('href'))
onMounted(() => {
  showIfTargeted()
  window.addEventListener('hashchange', showIfTargeted)
  document.addEventListener('click', onDocumentClick)
})
onBeforeUnmount(() => {
  window.removeEventListener('hashchange', showIfTargeted)
  document.removeEventListener('click', onDocumentClick)
})
</script>

<template>
  <section :id="id" ref="root" class="scroll-mt-24 rounded-3xl border border-border bg-white shadow-soft" :class="dense ? 'p-3.5 sm:p-4' : 'p-5 sm:p-6'">
    <header v-if="title || $slots.action || $slots.badge" class="flex flex-wrap items-start justify-between gap-3" :class="isOpen ? (dense ? 'mb-2.5' : 'mb-4') : ''">
      <div class="min-w-0" :class="$slots.badge ? 'flex-1' : ''">
        <h2 v-if="title" class="text-base font-extrabold tracking-tight [overflow-wrap:anywhere]">
          <button v-if="collapsible" type="button" class="group -m-1 flex items-center gap-2 rounded-lg p-1 text-left hover:text-primary" :aria-expanded="isOpen" :aria-controls="bodyId" @click="isOpen = !isOpen">
            <span class="min-w-0">{{ title }}</span>
            <span class="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-muted text-muted-foreground group-hover:bg-secondary group-hover:text-primary" aria-hidden="true"><AppIcon name="chevron" class="h-3.5 w-3.5 transition-transform" :class="isOpen ? 'rotate-180' : ''" /></span>
            <span class="sr-only">{{ isOpen ? tx('Collapse') : tx('Expand') }}</span>
          </button>
          <template v-else>{{ title }}</template>
        </h2>
        <p v-if="subtitle && isOpen" class="mt-0.5 text-sm [overflow-wrap:anywhere]" :class="alert ? 'font-semibold text-rose-600' : 'text-muted-foreground'">{{ subtitle }}</p>
      </div>
      <!-- A small label such as "Beta". Unlike the buttons of `action`, it stays at the top right on a phone too:
           the title gives way to it instead of pushing it onto a line of its own. -->
      <span v-if="$slots.badge" class="shrink-0"><slot name="badge" /></span>
      <slot name="action" />
    </header>
    <!-- Printing a report shows every box, folded or not. -->
    <div v-if="collapsible" :id="bodyId" v-show="isOpen" class="print:!block">
      <slot />
    </div>
    <slot v-else />
  </section>
</template>
