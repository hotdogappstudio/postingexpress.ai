<script setup lang="ts">
import { EditorContent, useEditor } from '@tiptap/vue-3'
import StarterKit from '@tiptap/starter-kit'
import { TableKit } from '@tiptap/extension-table'

const props = defineProps<{ disabled?: boolean }>()
const html = defineModel<string>({ required: true })

const editor = useEditor({
  content: html.value,
  editable: !props.disabled,
  extensions: [StarterKit.configure({ heading: { levels: [2, 3, 4] }, link: { openOnClick: false, autolink: true } }), TableKit.configure({ table: { resizable: false } })],
  editorProps: { attributes: { class: 'article-body min-h-[22rem] px-4 py-3 outline-none', 'aria-label': tx('Article text') } },
  onUpdate: ({ editor: e }) => { html.value = e.getHTML() }
})

watch(html, (v) => {
  if (editor.value && v !== editor.value.getHTML()) editor.value.commands.setContent(v, { emitUpdate: false })
})
watch(() => props.disabled, d => editor.value?.setEditable(!d))
onBeforeUnmount(() => editor.value?.destroy())

function setLink() {
  const e = editor.value
  if (!e) return
  const previous = e.getAttributes('link').href as string | undefined
  const url = window.prompt(tx('Link address (leave empty to remove the link)'), previous ?? 'https://')
  if (url === null) return
  if (!url.trim() || url.trim() === 'https://') e.chain().focus().extendMarkRange('link').unsetLink().run()
  else e.chain().focus().extendMarkRange('link').setLink({ href: url.trim() }).run()
}

const tools = computed(() => {
  const e = editor.value
  if (!e) return []
  return [
    // B, I, H2 and H3 are signs every editor uses, so they are not translated.
    { label: 'B', title: tx('Bold'), cls: 'font-extrabold', active: e.isActive('bold'), run: () => e.chain().focus().toggleBold().run() },
    { label: 'I', title: tx('Italic'), cls: 'italic font-serif', active: e.isActive('italic'), run: () => e.chain().focus().toggleItalic().run() },
    { label: 'H2', title: tx('Heading'), cls: '', active: e.isActive('heading', { level: 2 }), run: () => e.chain().focus().toggleHeading({ level: 2 }).run() },
    { label: 'H3', title: tx('Small heading'), cls: '', active: e.isActive('heading', { level: 3 }), run: () => e.chain().focus().toggleHeading({ level: 3 }).run() },
    { label: tx('• List'), title: tx('Bullet list'), cls: '', active: e.isActive('bulletList'), run: () => e.chain().focus().toggleBulletList().run() },
    { label: tx('1. List'), title: tx('Numbered list'), cls: '', active: e.isActive('orderedList'), run: () => e.chain().focus().toggleOrderedList().run() },
    { label: tx('“ Quote'), title: tx('Quote'), cls: '', active: e.isActive('blockquote'), run: () => e.chain().focus().toggleBlockquote().run() },
    { label: tx('Link'), title: tx('Add or remove a link'), cls: 'underline', active: e.isActive('link'), run: setLink },
    { label: tx('Undo'), title: tx('Undo'), cls: '', active: false, run: () => e.chain().focus().undo().run() },
    { label: tx('Redo'), title: tx('Redo'), cls: '', active: false, run: () => e.chain().focus().redo().run() }
  ]
})
</script>

<template>
  <div class="overflow-hidden rounded-2xl border border-border bg-white focus-within:border-primary">
    <div class="flex flex-wrap gap-1 border-b border-border bg-cream/50 p-1.5" role="toolbar" :aria-label="tx('Formatting')">
      <button
        v-for="t in tools"
        :key="t.title"
        type="button"
        :title="t.title"
        :aria-pressed="t.active"
        :disabled="disabled"
        class="h-8 rounded-lg px-2.5 text-xs font-bold transition disabled:opacity-50"
        :class="[t.cls, t.active ? 'bg-primary text-white' : 'text-foreground hover:bg-white']"
        @mousedown.prevent
        @click="t.run()"
      >{{ t.label }}</button>
    </div>
    <EditorContent :editor="editor" />
  </div>
</template>

<style>
.article-body { font-size: 15px; line-height: 1.7; color: #1f2430; }
.article-body > * + * { margin-top: 0.75em; }
.article-body h2 { font-size: 1.3em; font-weight: 800; margin-top: 1.4em; line-height: 1.3; }
.article-body h3 { font-size: 1.1em; font-weight: 800; margin-top: 1.2em; line-height: 1.3; }
.article-body ul { list-style: disc; padding-left: 1.4em; }
.article-body ol { list-style: decimal; padding-left: 1.4em; }
.article-body li + li { margin-top: 0.25em; }
.article-body li p { margin: 0; }
.article-body a { color: #6c47ff; text-decoration: underline; }
.article-body blockquote { border-left: 3px solid #e5e1ff; padding-left: 1em; color: #555b6e; }
.article-body table { width: 100%; border-collapse: collapse; font-size: 0.92em; }
.article-body th, .article-body td { border: 1px solid #e5e7eb; padding: 6px 8px; text-align: left; }
.article-body p.is-editor-empty:first-child::before { content: 'Start writing…'; color: #9ca3af; float: left; height: 0; pointer-events: none; }
</style>
