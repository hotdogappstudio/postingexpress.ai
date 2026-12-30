import type { Ref } from 'vue'

/**
 * True while the element is in the middle part of the screen, not at its very edge. The mascots use it: they move
 * only while a visitor can see them, and start from the beginning each time they come back into view.
 */
export function useOnScreen(el: Ref<HTMLElement | undefined>) {
  const on = ref(false)
  let watcher: IntersectionObserver | undefined
  onMounted(() => {
    if (!el.value) return
    watcher = new IntersectionObserver(([entry]) => { on.value = !!entry?.isIntersecting }, { rootMargin: '-10% 0px -10% 0px' })
    watcher.observe(el.value)
  })
  onBeforeUnmount(() => watcher?.disconnect())
  return on
}
