<script setup lang="ts">
/**
 * The box staff write the text (or the footer) of a broadcast email in. It works like the text box of a mail
 * program, and shows everything the way the email will: select words and press a button to make them bold,
 * italic, underlined, struck through, coloured, highlighted, bigger or smaller, or a link; put a paragraph on the
 * left, in the middle or on the right; make a list with dots or numbers; put in a dividing line, a picture from
 * the website's library, or the reader's own unsubscribe and email preferences links.
 *
 * What goes in and out is still plain text with a few signs in it (`**bold**`, `{red}…{/red}`, `{center}`,
 * `![what it shows](address){w300}`, …): the form, the limits, the translations and the email are all made from
 * that text. How the two are turned into each other is in shared/utils/broadcast.ts (`broadcastTextToDoc`,
 * `broadcastDocToText`); what the box can hold is in app/utils/broadcastEditor.ts.
 *
 * A picture is never the library file itself: the server makes the broadcast a copy every mail app can show
 * (POST /api/admin/broadcasts/<id>/pictures), also when the address of a library picture is pasted into the box.
 */
import { Editor, EditorContent } from '@tiptap/vue-3'

const props = defineProps<{
  /** What the box is, for screen readers: "Text" or "Footer". */
  label: string
  /** The broadcast the words belong to: its pictures are kept with it. */
  broadcastId: string
  disabled?: boolean
  /** The footer: small grey letters, and a picture starts as small as a logo. */
  footer?: boolean
  placeholder?: string
}>()
const text = defineModel<string>({ required: true })

/** Two texts that are saved as the same words (see tidyPageText): stray spaces and empty lines do not count. */
const same = (a: string, b: string) => tidyPageText(a, 'text') === tidyPageText(b, 'text')
/** What the box holds right now, as text. */
let held = text.value

const editor = shallowRef<Editor>()
/** Someone has clicked into this box. Until then a picture at its very start (a logo on top of the footer) is not treated as picked. */
const touched = ref(false)

/** Opens a text in the box. It is a new box each time, so Undo never reaches back into the words it had before. */
function open(words: string) {
  editor.value?.destroy()
  held = words
  touched.value = false
  editor.value = new Editor({
    content: broadcastTextToDoc(words),
    editable: !props.disabled,
    extensions: broadcastEditorExtensions(),
    editorProps: {
      attributes: { 'class': `broadcast-words px-4 py-3 outline-none ${props.footer ? 'broadcast-words-footer min-h-[8rem]' : 'min-h-[20rem]'}`, 'role': 'textbox', 'aria-multiline': 'true', 'aria-label': props.label },
      // The address of a library picture (Website → Files → "Copy address") is pasted: the picture itself goes in.
      handlePaste: (_view, event) => {
        const pasted = event.clipboardData?.getData('text/plain') ?? ''
        if (props.disabled || !broadcastLibraryPicture(pasted)) return false
        addPicture({ url: pasted.trim() })
        return true
      }
    },
    onFocus: () => { touched.value = true },
    onUpdate: ({ editor: e }) => {
      held = broadcastDocToText(e.getJSON())
      text.value = held
    }
  })
}
// Only in the browser: the box needs the page it stands on.
onMounted(() => open(text.value))

// The text was changed from outside (translated by AI, emptied, loaded again, or a pasted address became a picture
// when the draft was saved): the box shows the new words. Saving otherwise only tidies what was typed, so the box,
// the cursor and Undo are then left as they are.
watch(text, (now) => {
  if (editor.value && !same(now, held)) open(now)
})
watch(() => props.disabled, off => editor.value?.setEditable(!off))
onBeforeUnmount(() => editor.value?.destroy())

/** One thing at a time opens under the buttons: the address of a link, or the colours. */
const panel = ref<'' | 'link' | 'color'>('')

// ---------- A link ----------
const address = ref('')
const linkError = ref('')
const addressBox = ref<HTMLInputElement | null>(null)
const onLink = computed(() => !!editor.value?.isActive('link'))

function openLink() {
  address.value = (editor.value?.getAttributes('link').href as string | undefined) ?? ''
  linkError.value = ''
  panel.value = 'link'
  nextTick(() => addressBox.value?.focus())
}
function closePanel() {
  panel.value = ''
  editor.value?.commands.focus()
}
/** What people usually type, made into a full address: "www.shop.com" and "hello@shop.com" are understood too. */
function fullAddress(typed: string): string {
  const a = typed.trim()
  if (/^[^\s@/:]+@[^\s@/]+\.[^\s@/]+$/.test(a)) return `mailto:${a}`
  if (/^[a-z0-9-]+(\.[a-z0-9-]+)+([/?#].*)?$/i.test(a)) return `https://${a}`
  return a
}
const LINK_HELP = 'This address cannot be used in an email. Start it with https:// for another website, or with / for one of our own pages (for example /pricing).'
function saveLink() {
  const e = editor.value
  if (!e) return
  const href = fullAddress(address.value)
  if (!href) return removeLink()
  if (!isBroadcastLink(href)) {
    linkError.value = LINK_HELP
    return
  }
  putLink(href, href)
  panel.value = ''
}
/** Makes the selected words a link. With nothing selected, `words` are put in as the link. */
function putLink(href: string, words: string) {
  const e = editor.value
  if (!e) return
  if (e.state.selection.empty && !e.isActive('link')) e.chain().focus().insertContent({ type: 'text', text: words, marks: [{ type: 'link', attrs: { href } }] }).run()
  else e.chain().focus().extendMarkRange('link').setLink({ href }).run()
}
function removeLink() {
  editor.value?.chain().focus().extendMarkRange('link').unsetLink().run()
  panel.value = ''
}

// ---------- Letters ----------
const SIZES: readonly { size: BroadcastSize | ''; name: string }[] = [
  { size: 'small', name: BROADCAST_SIZE_LABELS.small },
  { size: '', name: 'Normal' },
  { size: 'large', name: BROADCAST_SIZE_LABELS.large },
  { size: 'xlarge', name: BROADCAST_SIZE_LABELS.xlarge },
  { size: 'huge', name: BROADCAST_SIZE_LABELS.huge }
]
const sizeNow = computed(() => (editor.value?.getAttributes('size').size as string | undefined) ?? '')
function setSize(size: string) {
  const chain = editor.value?.chain().focus()
  if (size) chain?.setMark('size', { size }).run()
  else chain?.unsetMark('size').run()
}
const COLORS = Object.keys(BROADCAST_COLORS) as BroadcastColor[]
const colorNow = computed(() => (editor.value?.getAttributes('color').color as BroadcastColor | undefined) ?? '')
function setColor(color: BroadcastColor | '') {
  const chain = editor.value?.chain().focus()
  if (color) chain?.setMark('color', { color }).run()
  else chain?.unsetMark('color').run()
  panel.value = ''
}
/** Back to plain words on the left: every look of the selected words is taken off. */
const clearLooks = () => editor.value?.chain().focus().unsetAllMarks().updateAttributes('paragraph', { align: null }).run()

// ---------- Where a paragraph or a picture stands ----------
type Where = '' | 'center' | 'right'
const ALIGNS: readonly { where: Where; name: string; icon: string }[] = [
  { where: '', name: 'On the left', icon: 'M4 6h16M4 12h10M4 18h13' },
  { where: 'center', name: 'In the middle', icon: 'M4 6h16M7 12h10M5.5 18h13' },
  { where: 'right', name: 'On the right', icon: 'M4 6h16M10 12h10M7 18h13' }
]
const onPicture = computed(() => !!editor.value?.isActive('picture'))
const inList = computed(() => !!editor.value?.isActive('listItem'))
const whereNow = computed<Where>(() => {
  const e = editor.value
  if (!e) return ''
  const where = (onPicture.value ? e.getAttributes('picture') : e.getAttributes('paragraph')).align
  return where === 'center' || where === 'right' ? where : ''
})
const setWhere = (where: Where) => editor.value?.chain().focus().updateAttributes(onPicture.value ? 'picture' : 'paragraph', { align: where || null }).run()

// ---------- A picture ----------
/** How wide a picture starts in the footer, in pixels: the size of a logo. In the text it starts as wide as it is. */
const FOOTER_PICTURE = 160
/** The widths "Smaller" and "Bigger" step through, in pixels. */
const WIDTHS: readonly number[] = [32, 48, 64, 80, 96, 120, 160, 200, 240, 300, 360, 420, 480, BROADCAST_TEXT_WIDTH]
const picking = ref(false)
const pictureBusy = ref(false)
const pictureError = ref('')
async function addPicture(from: { mediaId: string } | { url: string }, alt = '') {
  if (pictureBusy.value) return
  pictureBusy.value = true
  pictureError.value = ''
  try {
    const made = await $fetch<{ url: string; alt: string; width: number }>(`/api/admin/broadcasts/${props.broadcastId}/pictures`, { method: 'POST', body: from })
    const width = Math.max(BROADCAST_PICTURE_MIN, Math.min(made.width, props.footer ? FOOTER_PICTURE : BROADCAST_TEXT_WIDTH))
    editor.value?.chain().focus().insertContent({ type: 'picture', attrs: { src: made.url, alt: alt.trim() || made.alt, width, href: null, align: null } }).run()
    picking.value = false
  } catch (err) {
    pictureError.value = apiErrorMessage(err)
  } finally {
    pictureBusy.value = false
  }
}
const picture = computed(() => {
  const a = editor.value?.getAttributes('picture') ?? {}
  return { alt: String(a.alt ?? ''), width: Number(a.width) || BROADCAST_TEXT_WIDTH, href: String(a.href ?? '') }
})
const setPicture = (attrs: Record<string, unknown>) => editor.value?.commands.updateAttributes('picture', attrs)
function resize(step: 1 | -1) {
  const now = picture.value.width
  const next = step > 0 ? WIDTHS.find(w => w > now) : [...WIDTHS].reverse().find(w => w < now)
  if (next) setPicture({ width: next })
}
const pictureLinkError = ref('')
function setPictureLink(typed: string) {
  const href = fullAddress(typed)
  pictureLinkError.value = href && !isBroadcastLink(href) ? LINK_HELP : ''
  if (!pictureLinkError.value) setPicture({ href: href || null })
}
const removePicture = () => editor.value?.chain().focus().deleteSelection().run()

// ---------- Things to put in ----------
function putIn(what: string) {
  const e = editor.value
  if (!e) return
  if (what === 'unsubscribe') putLink(BROADCAST_UNSUBSCRIBE_PAGE, 'Unsubscribe')
  else if (what === 'preferences') putLink(BROADCAST_PREFERENCES_PAGE, 'Email preferences')
  else if (what === 'line') e.chain().focus().setHorizontalRule().run()
  else if (what === 'name') e.chain().focus().insertContent({ type: 'text', text: BROADCAST_NAME_SIGN }).run()
}

const tool = 'inline-flex h-8 min-w-8 items-center justify-center rounded-lg px-2 text-xs font-bold transition disabled:cursor-not-allowed disabled:opacity-40'
const on = 'bg-primary text-white'
const off = 'text-foreground hover:bg-white'
const divider = 'mx-0.5 h-5 w-px self-center bg-border'
const choose = 'h-8 rounded-lg border border-border bg-white px-2 text-xs font-bold text-foreground outline-none focus:border-primary disabled:cursor-not-allowed disabled:opacity-40'
const smallButton = 'h-8 rounded-lg border border-border bg-white px-3 text-xs font-bold text-foreground hover:border-primary/50 hover:text-primary disabled:cursor-not-allowed disabled:opacity-40'
const smallBox = 'h-8 min-w-0 rounded-lg border border-border bg-white px-2.5 text-sm font-normal text-foreground outline-none focus:border-primary'
</script>

<template>
  <div class="mt-1 overflow-hidden rounded-xl border border-border bg-white focus-within:border-primary" :class="disabled ? 'opacity-70' : ''">
    <div v-if="editor" class="flex flex-wrap items-center gap-1 border-b border-border bg-muted/40 p-1.5" role="toolbar" :aria-label="`How the ${label.toLowerCase()} looks`">
      <button type="button" :class="[tool, off]" title="Undo (Ctrl+Z)" aria-label="Undo" :disabled="disabled || !editor.can().undo()" @mousedown.prevent @click="editor.chain().focus().undo().run()">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="h-4 w-4" aria-hidden="true"><path d="M9 14 4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3" /></svg>
      </button>
      <button type="button" :class="[tool, off]" title="Redo (Ctrl+Y)" aria-label="Redo" :disabled="disabled || !editor.can().redo()" @mousedown.prevent @click="editor.chain().focus().redo().run()">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="h-4 w-4" aria-hidden="true"><path d="m15 14 5-5-5-5M20 9H10a6 6 0 0 0 0 12h3" /></svg>
      </button>

      <span :class="divider" />
      <select :class="choose" :value="sizeNow" aria-label="Letter size" title="Letter size of the selected words" :disabled="disabled" @change="setSize(($event.target as HTMLSelectElement).value)">
        <option v-for="s in SIZES" :key="s.size" :value="s.size">{{ s.name }}</option>
      </select>

      <span :class="divider" />
      <button type="button" :class="[tool, 'font-extrabold', editor.isActive('bold') ? on : off]" title="Bold (Ctrl+B)" aria-label="Bold" :aria-pressed="editor.isActive('bold')" :disabled="disabled" @mousedown.prevent @click="editor.chain().focus().toggleBold().run()">B</button>
      <button type="button" :class="[tool, 'font-serif italic', editor.isActive('italic') ? on : off]" title="Italic (Ctrl+I)" aria-label="Italic" :aria-pressed="editor.isActive('italic')" :disabled="disabled" @mousedown.prevent @click="editor.chain().focus().toggleItalic().run()">I</button>
      <button type="button" :class="[tool, 'underline', editor.isActive('underline') ? on : off]" title="Underline (Ctrl+U)" aria-label="Underline" :aria-pressed="editor.isActive('underline')" :disabled="disabled" @mousedown.prevent @click="editor.chain().focus().toggleUnderline().run()">U</button>
      <button type="button" :class="[tool, 'line-through', editor.isActive('strike') ? on : off]" title="Strike through" aria-label="Strike through" :aria-pressed="editor.isActive('strike')" :disabled="disabled" @mousedown.prevent @click="editor.chain().focus().toggleStrike().run()">S</button>
      <button type="button" :class="[tool, 'flex-col gap-0.5', panel === 'color' ? on : off]" title="Colour of the selected words" aria-label="Colour" :aria-expanded="panel === 'color'" :disabled="disabled" @mousedown.prevent @click="panel = panel === 'color' ? '' : 'color'">
        <span class="leading-none">A</span><span class="h-1 w-4 rounded-full" :style="{ background: colorNow ? BROADCAST_COLORS[colorNow] : '#1f2430' }" />
      </button>
      <button type="button" :class="[tool, editor.isActive('highlight') ? on : off]" title="Highlight the selected words in yellow" aria-label="Highlight" :aria-pressed="editor.isActive('highlight')" :disabled="disabled" @mousedown.prevent @click="editor.chain().focus().toggleMark('highlight').run()">
        <span class="rounded px-1 text-foreground" :style="{ background: BROADCAST_HIGHLIGHT }">ab</span>
      </button>

      <span :class="divider" />
      <span class="inline-flex" role="group" aria-label="Where the paragraph or picture stands">
        <button v-for="a in ALIGNS" :key="a.where" type="button" :class="[tool, !inList && whereNow === a.where ? on : off]" :title="inList ? 'A list always stands on the left' : a.name" :aria-label="a.name" :aria-pressed="whereNow === a.where" :disabled="disabled || inList" @mousedown.prevent @click="setWhere(a.where)">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" class="h-4 w-4" aria-hidden="true"><path :d="a.icon" /></svg>
        </button>
      </span>

      <span :class="divider" />
      <button type="button" :class="[tool, editor.isActive('bulletList') ? on : off]" title="List with dots" aria-label="List with dots" :aria-pressed="editor.isActive('bulletList')" :disabled="disabled" @mousedown.prevent @click="editor.chain().focus().toggleBulletList().run()">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" class="h-4 w-4" aria-hidden="true"><path d="M9 6h11M9 12h11M9 18h11" /><path d="M4.5 6h.01M4.5 12h.01M4.5 18h.01" stroke-width="3" /></svg>
      </button>
      <button type="button" :class="[tool, editor.isActive('orderedList') ? on : off]" title="Numbered list" aria-label="Numbered list" :aria-pressed="editor.isActive('orderedList')" :disabled="disabled" @mousedown.prevent @click="editor.chain().focus().toggleOrderedList().run()">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="h-4 w-4" aria-hidden="true"><path d="M10 6h10M10 12h10M10 18h10" /><path d="M4 4.5 5.5 4v4.5M4 14.5c.3-1.3 3-1.3 3 .2 0 1.3-3 1.8-3 3.3h3" stroke-width="1.5" /></svg>
      </button>

      <span :class="divider" />
      <button type="button" :class="[tool, 'gap-1.5', onLink || panel === 'link' ? on : off]" :title="onLink ? 'Change or remove this link' : 'Make the selected words a link'" :aria-pressed="onLink" :disabled="disabled" @mousedown.prevent @click="panel === 'link' ? closePanel() : openLink()"><AppIcon name="link" class="h-3.5 w-3.5" />Link</button>
      <button type="button" :class="[tool, 'gap-1.5', off]" title="Put in a picture from Website → Files (a photo, or your logo)" :disabled="disabled || pictureBusy" @mousedown.prevent @click="pictureError = ''; picking = true">
        <span v-if="pictureBusy" class="h-3.5 w-3.5 animate-spin rounded-full border-2 border-primary/30 border-t-primary" /><AppIcon v-else name="image" class="h-3.5 w-3.5" />Picture
      </button>
      <select :class="choose" value="" aria-label="Put in" title="Put in the reader's first name, their own unsubscribe link, the link to their email preferences, or a dividing line" :disabled="disabled" @change="putIn(($event.target as HTMLSelectElement).value); ($event.target as HTMLSelectElement).value = ''">
        <option value="" disabled>Put in…</option>
        <option value="name">Reader's first name</option>
        <option value="unsubscribe">Unsubscribe link</option>
        <option value="preferences">Email preferences link</option>
        <option value="line">Dividing line</option>
      </select>

      <span class="grow" />
      <button type="button" :class="[tool, off]" title="Take every look off the selected words: plain letters, on the left" :disabled="disabled" @mousedown.prevent @click="clearLooks">Clear</button>
    </div>

    <div v-if="panel === 'link'" class="border-b border-border bg-secondary/40 px-3 py-2.5">
      <div class="flex flex-wrap items-center gap-2">
        <input ref="addressBox" v-model="address" type="text" inputmode="url" aria-label="Link address" placeholder="https://… or /pricing" :class="[smallBox, 'grow']" @keydown.enter.prevent="saveLink" @keydown.esc.prevent="closePanel" />
        <button type="button" class="h-8 rounded-lg bg-primary px-3 text-xs font-bold text-white hover:brightness-110" @click="saveLink">{{ onLink ? 'Change link' : 'Add link' }}</button>
        <button v-if="onLink" type="button" :class="[smallButton, 'hover:!border-rose-300 hover:!text-rose-700']" @click="removeLink">Remove link</button>
        <button type="button" class="h-8 rounded-lg px-2 text-xs font-bold text-muted-foreground hover:text-foreground" @click="closePanel">Cancel</button>
      </div>
      <p v-if="linkError" role="alert" class="mt-1.5 text-xs font-semibold text-rose-700">{{ linkError }}</p>
      <p v-else class="mt-1.5 text-xs font-normal text-muted-foreground">The address of another website, /pricing for one of our own pages, or an email address. Select the words first; with nothing selected, the address itself is put in as the link.</p>
    </div>

    <div v-if="panel === 'color'" class="flex flex-wrap items-center gap-1.5 border-b border-border bg-secondary/40 px-3 py-2.5" role="group" aria-label="Colour of the selected words">
      <button v-for="c in COLORS" :key="c" type="button" class="h-7 w-7 rounded-full border-2 transition hover:scale-110" :class="colorNow === c ? 'border-primary ring-2 ring-primary/30' : 'border-white'" :style="{ background: BROADCAST_COLORS[c] }" :title="BROADCAST_COLOR_LABELS[c]" :aria-label="BROADCAST_COLOR_LABELS[c]" :aria-pressed="colorNow === c" @mousedown.prevent @click="setColor(c)" />
      <button type="button" :class="[smallButton, 'ml-1']" title="Back to the usual colour of the email" @mousedown.prevent @click="setColor('')">Usual colour</button>
    </div>

    <!-- A picture is selected: how wide it is, what it shows, where a click on it leads. -->
    <div v-if="onPicture && touched && !disabled" class="border-b border-border bg-secondary/40 px-3 py-2.5">
      <div class="flex flex-wrap items-center gap-2 text-xs font-bold text-foreground">
        <span>Picture</span>
        <button type="button" :class="smallButton" :disabled="picture.width <= WIDTHS[0]!" @click="resize(-1)">Smaller</button>
        <span class="tabular-nums font-normal text-muted-foreground">{{ picture.width }} px wide</span>
        <button type="button" :class="smallButton" :disabled="picture.width >= BROADCAST_TEXT_WIDTH" @click="resize(1)">Bigger</button>
        <span class="grow" />
        <button type="button" :class="[smallButton, 'hover:!border-rose-300 hover:!text-rose-700']" @click="removePicture">Take out</button>
      </div>
      <div class="mt-2 grid gap-2 sm:grid-cols-2">
        <input type="text" :value="picture.alt" :maxlength="SITE_MEDIA_ALT_MAX" aria-label="What the picture shows" placeholder="What the picture shows (for screen readers)" :class="smallBox" @change="setPicture({ alt: ($event.target as HTMLInputElement).value.trim() })" />
        <input type="text" inputmode="url" :value="picture.href" aria-label="Where a click on the picture leads" placeholder="Opens when clicked: https://… or /pricing (optional)" :class="smallBox" @change="setPictureLink(($event.target as HTMLInputElement).value)" />
      </div>
      <p v-if="pictureLinkError" role="alert" class="mt-1.5 text-xs font-semibold text-rose-700">{{ pictureLinkError }}</p>
      <p v-else class="mt-1.5 text-xs font-normal text-muted-foreground">The three buttons above put it on the left, in the middle or on the right. A picture wider than it was made looks blurred: go back a step if it does.</p>
    </div>

    <p v-if="pictureError && !picking" role="alert" class="border-b border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-800">{{ pictureError }}</p>

    <div class="relative">
      <p v-if="placeholder && !text.trim()" aria-hidden="true" class="broadcast-words pointer-events-none absolute inset-x-0 top-0 px-4 py-3 !text-muted-foreground/70" :class="footer ? 'broadcast-words-footer' : ''">{{ placeholder }}</p>
      <EditorContent :editor="editor" />
    </div>

    <AdminMediaPicker v-if="picking" :title="footer ? 'Choose a picture for the footer' : 'Choose a picture for the text'" confirm-label="Put in the email" :types="BROADCAST_PICTURE_TYPES" :types-words="BROADCAST_PICTURE_TYPE_WORDS" :busy="pictureBusy" :error="pictureError" @close="picking = false" @pick="addPicture({ mediaId: $event.file.id }, $event.alt)" />
  </div>
</template>

<style>
/* The words as the email shows them: the same letters, sizes and spacing as in shared/utils/broadcast.ts. */
.broadcast-words { font-family: Arial, Helvetica, sans-serif; font-size: 16px; font-weight: 400; line-height: 1.65; color: #1f2430; overflow-wrap: anywhere; }
.broadcast-words p { margin: 0 0 16px; }
.broadcast-words > :last-child { margin-bottom: 0; }
.broadcast-words a { color: #6c47ff; text-decoration: underline; cursor: text; }
.broadcast-words ul, .broadcast-words ol { margin: 0 0 16px; padding: 0 0 0 24px; }
.broadcast-words ul { list-style: disc; }
.broadcast-words ol { list-style: decimal; }
.broadcast-words li { margin: 0 0 4px; }
/* A list always stands on the left in the email, whatever its paragraphs were before. */
.broadcast-words li p { margin: 0; text-align: left !important; }
.broadcast-words hr { margin: 0 0 16px; border: 0; border-top: 1px solid #e5e7eb; }
.broadcast-words [data-broadcast-picture] { margin: 0 0 16px; line-height: 0; }
.broadcast-words [data-broadcast-picture] img { display: inline-block; max-width: 100%; height: auto; cursor: pointer; }
.broadcast-words .ProseMirror-selectednode img, .broadcast-words hr.ProseMirror-selectednode { outline: 2px solid #6c47ff; outline-offset: 3px; }
.broadcast-words-footer { font-size: 12px; line-height: 1.6; color: #6b7280; }
.broadcast-words-footer p, .broadcast-words-footer ul, .broadcast-words-footer ol, .broadcast-words-footer hr, .broadcast-words-footer [data-broadcast-picture] { margin-bottom: 10px; }
.broadcast-words-footer li p { margin-bottom: 0; }
.broadcast-words-footer a { color: #6b7280; }
/* Bigger and smaller letters keep their proportion to the footer's small ones (broadcastSizePx with a base of 12). */
.broadcast-words-footer [data-size="small"] { font-size: 11px !important; }
.broadcast-words-footer [data-size="large"] { font-size: 15px !important; }
.broadcast-words-footer [data-size="xlarge"] { font-size: 21px !important; }
.broadcast-words-footer [data-size="huge"] { font-size: 27px !important; }
</style>
