<script lang="ts">
import type { VNodeChild } from 'vue'

/**
 * A sentence with something in the middle that is not plain text: a link, a button, a coloured word.
 *
 * The sentence is translated as a whole, with a {name} where each such part goes, so every language can put the part
 * where it belongs. The part itself is given under that name:
 *
 *   <TextParts :text="tx('By signing up you agree to the {terms}.')">
 *     <template #terms><NuxtLinkLocale to="/terms" class="underline">{{ tx('Terms of Service') }}</NuxtLinkLocale></template>
 *   </TextParts>
 *
 * With `tag` it draws that element around the sentence (classes given to TextParts land on it); without, the
 * sentence alone. A {name} without a part is shown as typed. For plain **bold** and [links](/page) use PageText.
 */
export default defineComponent({
  name: 'TextParts',
  props: {
    text: { type: String, required: true },
    tag: { type: String, default: '' }
  },
  setup(props, { slots }) {
    return () => {
      const inside: VNodeChild[] = props.text.split(/(\{\w+\})/).map((piece) => {
        const name = /^\{(\w+)\}$/.exec(piece)?.[1]
        const part = name ? slots[name] : undefined
        return part ? part() : piece
      }).filter(piece => piece !== '')
      return props.tag ? h(props.tag, null, inside) : inside
    }
  }
})
</script>
