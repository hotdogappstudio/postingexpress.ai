<script lang="ts">
import type { VNodeChild } from 'vue'
import { NuxtLink } from '#components'

/**
 * Shows one piece of a page's text that can have formatting in it (see shared/utils/pageText.ts):
 * **bold**, [link text](address), line breaks, and with `marks` also {marked} and {{marked}} words.
 *
 * With `tag` it draws that element with the text inside (classes given to PageText land on it):
 *   <PageText tag="p" class="text-lg" :text="t('heroIntro')" />
 * Without `tag` it draws the text alone, to sit inside an element the page already has.
 *
 * The text is never treated as HTML: only the few signs above are understood, everything else is shown as typed.
 */
export default defineComponent({
  name: 'PageText',
  props: {
    text: { type: String, required: true },
    tag: { type: String, default: '' },
    /** Whether {words} and {{words}} are marks. Only for the fields that are listed with `marks` in shared/pages/. */
    marks: { type: Boolean, default: false },
    /** How bold words look. On a dark background pass '' so they keep the colour of the text around them. */
    bold: { type: String, default: 'text-foreground' },
    /** How {words} look, and which element they are. */
    mark: { type: String, default: 'squiggle' },
    markTag: { type: String, default: 'span' },
    /** How {{words}} look. */
    mark2: { type: String, default: 'text-primary' },
    link: { type: String, default: 'font-semibold underline underline-offset-2 hover:text-primary' }
  },
  setup(props) {
    // A link to a page of our own leads to that page in the language being read: /pricing becomes /jp/pricing.
    const localePath = useLocalePath()
    const draw = (nodes: RichNode[]): VNodeChild[] => nodes.map((n) => {
      if (n.type === 'text') return n.text
      if (n.type === 'break') return h('br')
      const inside = draw(n.nodes)
      if (n.type === 'link') {
        // A page that is switched off (shared/utils/seoFeatures.ts): the words stay, the link does not.
        if (n.href.startsWith('/') && seoPageClosed(n.href)) return inside
        // A page of our own opens without a full reload; another website opens in a new tab.
        if (n.href.startsWith('/')) return h(NuxtLink, { to: localePath(n.href) || n.href, class: props.link }, () => inside)
        if (/^https?:/i.test(n.href)) return h('a', { href: n.href, class: props.link, target: '_blank', rel: 'noopener' }, inside)
        return h('a', { href: n.href, class: props.link }, inside)
      }
      if (n.type === 'bold') return h('strong', props.bold ? { class: props.bold } : null, inside)
      if (n.type === 'mark') return h(props.markTag, props.mark ? { class: props.mark } : null, inside)
      return h('span', props.mark2 ? { class: props.mark2 } : null, inside)
    })
    return () => {
      const inside = draw(parseRichText(props.text, { marks: props.marks }))
      return props.tag ? h(props.tag, null, inside) : inside
    }
  }
})
</script>
