<script setup lang="ts">
/**
 * The text of a broadcast for reading, with its looks (bold, italic, colours, links, letter sizes, lists, dividing
 * lines, pictures, paragraphs in the middle or on the right) instead of the signs it is kept with. Built piece by
 * piece from the words, never from HTML.
 */
import { h } from 'vue'
import type { VNode } from 'vue'

const props = withDefaults(defineProps<{
  text: string
  /** The size of the normal letters here, in pixels, so bigger and smaller letters keep their proportion. */
  base?: number
}>(), { base: 14 })

const site = useRequestURL().origin
const link = (href: string | null, inside: (VNode | string)[]) =>
  (href ? h('a', { href, target: '_blank', rel: 'noopener noreferrer', class: 'underline' }, inside) : h('span', inside))

const words = (nodes: BroadcastNode[]): (VNode | string)[] => nodes.map((n) => {
  if (n.type === 'text') return n.text
  if (n.type === 'break') return h('br')
  const inside = words(n.nodes)
  if (n.type === 'bold') return h('strong', inside)
  if (n.type === 'italic') return h('em', inside)
  if (n.type === 'underline') return h('u', inside)
  if (n.type === 'strike') return h('s', inside)
  if (n.type === 'mark') return h('mark', { style: { background: BROADCAST_HIGHLIGHT, color: 'inherit' } }, inside)
  if (n.type === 'color') return h('span', { style: { color: BROADCAST_COLORS[n.color] } }, inside)
  if (n.type === 'size') return h('span', { style: { fontSize: `${broadcastSizePx(n.size, props.base)}px`, lineHeight: '1.35' } }, inside)
  return link(broadcastHref(n.href, site), inside)
})
const where = (align: BroadcastAlign) => (align ? { textAlign: align } : undefined)
const Blocks = () => broadcastBlocks(props.text).map((b) => {
  if (b.type === 'paragraph') return h('p', { style: where(b.align) }, words(b.nodes))
  if (b.type === 'line') return h('hr', { class: 'border-border' })
  if (b.type === 'list') return h(b.ordered ? 'ol' : 'ul', { class: b.ordered ? 'list-decimal space-y-1 pl-6' : 'list-disc space-y-1 pl-6' }, b.items.map(nodes => h('li', words(nodes))))
  const img = h('img', { src: b.src, alt: b.alt, width: b.width, class: 'inline-block h-auto max-w-full' })
  return h('p', { style: where(b.align) }, [b.href ? link(broadcastHref(b.href, site), [img]) : img])
})
</script>

<template>
  <div class="space-y-2.5 [overflow-wrap:anywhere]"><Blocks /></div>
</template>
