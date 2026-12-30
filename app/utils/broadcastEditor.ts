import { Extension, Mark, Node } from '@tiptap/vue-3'
import StarterKit from '@tiptap/starter-kit'
import { BROADCAST_COLORS, BROADCAST_HIGHLIGHT, BROADCAST_SIZES, isBroadcastLink, isBroadcastPictureAddress } from '../../shared/utils/broadcast'
import type { BroadcastColor, BroadcastSize } from '../../shared/utils/broadcast'

/**
 * What the text box of a broadcast (app/components/admin/BroadcastTextEditor.vue) can hold: paragraphs on the
 * left, in the middle or on the right, lists with dots or numbers, dividing lines, pictures, and words that are
 * bold, italic, underlined, struck through, highlighted, coloured, bigger or smaller, or a link. Exactly what
 * shared/utils/broadcast.ts can write down as text, and nothing else: whatever is pasted in from Word or a web
 * page loses every other look (fonts, tables, headings, other people's pictures) the moment it lands.
 *
 * Kept apart from the component so that it can be tested without a browser (scripts/test-broadcast.mjs).
 */

/** Bigger or smaller letters. The words carry the name of the size; the pixels come from BROADCAST_SIZES. */
const Size = Mark.create({
  name: 'size',
  addAttributes() {
    return {
      size: {
        default: 'large',
        parseHTML: (el: HTMLElement) => el.getAttribute('data-size'),
        renderHTML: (attrs: Record<string, unknown>) => {
          const px = BROADCAST_SIZES[attrs.size as BroadcastSize]
          return px ? { 'data-size': attrs.size, 'style': `font-size:${px}px;line-height:1.35` } : {}
        }
      }
    }
  },
  parseHTML() {
    return [{ tag: 'span[data-size]', getAttrs: (el: HTMLElement) => ((el.getAttribute('data-size') ?? '') in BROADCAST_SIZES ? null : false) }]
  },
  renderHTML({ HTMLAttributes }) {
    return ['span', HTMLAttributes, 0]
  }
})

/** Words in one of the email's colours. The words carry the name of the colour (BROADCAST_COLORS). */
const Color = Mark.create({
  name: 'color',
  addAttributes() {
    return {
      color: {
        default: 'purple',
        parseHTML: (el: HTMLElement) => el.getAttribute('data-color'),
        renderHTML: (attrs: Record<string, unknown>) => {
          const hex = BROADCAST_COLORS[attrs.color as BroadcastColor]
          return hex ? { 'data-color': attrs.color, 'style': `color:${hex}` } : {}
        }
      }
    }
  },
  parseHTML() {
    return [{ tag: 'span[data-color]', getAttrs: (el: HTMLElement) => ((el.getAttribute('data-color') ?? '') in BROADCAST_COLORS ? null : false) }]
  },
  renderHTML({ HTMLAttributes }) {
    return ['span', HTMLAttributes, 0]
  }
})

/** Words marked with the yellow highlighter. */
const Highlight = Mark.create({
  name: 'highlight',
  parseHTML() {
    return [{ tag: 'mark' }]
  },
  renderHTML() {
    return ['mark', { style: `background-color:${BROADCAST_HIGHLIGHT};color:inherit` }, 0]
  }
})

/** Where a paragraph or a picture stands: on the left (nothing said), in the middle or on the right. */
const Align = Extension.create({
  name: 'align',
  addGlobalAttributes() {
    return [{
      types: ['paragraph', 'picture'],
      attributes: {
        align: {
          default: null,
          parseHTML: (el: HTMLElement) => {
            const where = el.style.textAlign || el.getAttribute('align')
            return where === 'center' || where === 'right' ? where : null
          },
          renderHTML: (attrs: Record<string, unknown>) => (attrs.align === 'center' || attrs.align === 'right' ? { style: `text-align:${attrs.align}` } : {})
        }
      }
    }]
  }
})

/**
 * One item of a list: words only. (The usual item of the editor can hold a list inside a list, which an email of
 * ours cannot show, so this one takes its place.) Enter starts the next item, and on an empty item it leaves the
 * list. It is "one paragraph or more" only so that several selected paragraphs can be made a list in one go (each
 * becomes its own item); an item pasted in with two paragraphs is written as one item with a line break.
 */
const ListItem = Node.create({
  name: 'listItem',
  content: 'paragraph+',
  defining: true,
  parseHTML() {
    return [{ tag: 'li' }]
  },
  renderHTML({ HTMLAttributes }) {
    return ['li', HTMLAttributes, 0]
  },
  addKeyboardShortcuts() {
    return {
      'Enter': () => this.editor.commands.splitListItem(this.name),
      'Shift-Tab': () => this.editor.commands.liftListItem(this.name)
    }
  }
})

/**
 * A picture between two paragraphs: a photo in the text, a logo in the footer. It is always one of the
 * broadcast's own copies (made by the Picture button, see server/services/admin/broadcasts.ts); a picture that is
 * pasted in from somewhere else does not land. `width` is how wide the email shows it, in pixels; `href` where a
 * click on it leads.
 */
const Picture = Node.create({
  name: 'picture',
  group: 'block',
  atom: true,
  selectable: true,
  draggable: true,
  addAttributes() {
    const img = (el: HTMLElement) => el.querySelector('img')
    return {
      src: { default: '', rendered: false, parseHTML: (el: HTMLElement) => img(el)?.getAttribute('src') ?? '' },
      alt: { default: '', rendered: false, parseHTML: (el: HTMLElement) => img(el)?.getAttribute('alt') ?? '' },
      width: { default: 0, rendered: false, parseHTML: (el: HTMLElement) => Number(img(el)?.getAttribute('width')) || 0 },
      href: { default: null, rendered: false, parseHTML: (el: HTMLElement) => el.getAttribute('data-href') }
    }
  },
  parseHTML() {
    return [{ tag: 'div[data-broadcast-picture]', getAttrs: (el: HTMLElement) => (isBroadcastPictureAddress(el.querySelector('img')?.getAttribute('src') ?? '') ? null : false) }]
  },
  renderHTML({ node, HTMLAttributes }) {
    const { src, alt, width, href } = node.attrs as { src: string; alt: string; width: number; href: string | null }
    return ['div', { ...HTMLAttributes, 'data-broadcast-picture': '', ...(href ? { 'data-href': href } : {}) },
      ['img', { src, alt, ...(width ? { width: String(width) } : {}), draggable: 'false' }]]
  }
})

export const broadcastEditorExtensions = () => [
  StarterKit.configure({
    // Only what an email of ours can show.
    blockquote: false, heading: false, code: false, codeBlock: false,
    // Our own item, above: one line of words, no list inside a list.
    listItem: false,
    link: {
      openOnClick: false,
      // Off, because with it on, whatever is typed right after a link becomes part of the link. A web address that
      // is pasted in still becomes a link by itself.
      autolink: false,
      defaultProtocol: 'https',
      // The same rule as the server's: another website, a page of our own (/pricing), an email address or a phone number.
      isAllowedUri: (url: string) => isBroadcastLink(url),
      HTMLAttributes: { rel: null, target: null }
    }
  }),
  ListItem,
  Size,
  Color,
  Highlight,
  Align,
  Picture
]
