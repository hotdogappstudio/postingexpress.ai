<script setup lang="ts">
/**
 * The boxes of Website → Pages → Text in another language than English: every piece of visible text of one public
 * page, grouped by the page's sections like the English form. Each box shows the English that is on the website
 * now and, under it, what visitors read in the other language (see AdminTranslateBox).
 *
 * This component only lays the boxes out. Reading and saving the translations is done by the screen around it
 * (pages/admin/website/text.vue, with useSiteTranslations).
 */
const props = defineProps<{
  sections: PageTextSection[]
  /** The whole English text that is on the website now: every field, changed or not. */
  text: PageTextValues
  /** The translation of one English text, or null when there is none. */
  of: (english: string) => SiteTranslation | null
  /** The language, as staff call it and as browsers name it. */
  language: string
  tag: string
  /** The English text of the box that is being saved now, if any. */
  busy: string
  /** Why the translation typed in a box could not be saved, by the box's English text. */
  problems: Record<string, string>
  disabled?: boolean
}>()
const emit = defineEmits<{ save: [english: string, text: string]; back: [english: string] }>()

interface Box { key: string; english: string; kind: 'line' | 'text'; label: string }
interface Group { id: string; label: string; help?: string; rows: { name: string; boxes: Box[] }[] }

const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

/** The boxes of one field: one for a line or paragraph, one per row and column for a list. Empty boxes are left out. */
function groupOf(item: PageTextItem): Group {
  const value = props.text[item.id]
  if (item.kind !== 'list') {
    const english = typeof value === 'string' ? value : ''
    return { id: item.id, label: item.label, rows: english ? [{ name: '', boxes: [{ key: item.id, english, kind: item.kind, label: '' }] }] : [] }
  }
  const rows = (Array.isArray(value) ? value : []).map((row, i) => ({
    name: `${capital(item.rowName)} ${i + 1}`,
    boxes: item.columns.filter(c => row[c.id]).map(c => ({ key: `${item.id}.${i}.${c.id}`, english: row[c.id]!, kind: c.kind, label: item.columns.length > 1 ? c.label : '' }))
  })).filter(r => r.boxes.length)
  return { id: item.id, label: item.label, rows }
}

const fromOf = (english: string): SiteTranslationFrom => props.of(english)?.from ?? 'none'
/** A box that has work in it: no translation, or one that should be checked. */
const needsWork = (b: Box) => fromOf(b.english) === 'none' || fromOf(b.english) === 'look'

const onlyWork = ref(false)
const all = computed(() => props.sections.map(s => ({ id: s.id, name: s.name, groups: s.fields.map(groupOf).filter(g => g.rows.length) })))
const shown = computed(() => {
  if (!onlyWork.value) return all.value
  return all.value
    .map(s => ({ ...s, groups: s.groups.map(g => ({ ...g, rows: g.rows.map(r => ({ ...r, boxes: r.boxes.filter(needsWork) })).filter(r => r.boxes.length) })).filter(g => g.rows.length) }))
    .filter(s => s.groups.length)
})
const boxesOf = (s: { groups: Group[] }) => s.groups.flatMap(g => g.rows.flatMap(r => r.boxes))
const count = (s: { groups: Group[] }, from: SiteTranslationFrom) => boxesOf(s).filter(b => fromOf(b.english) === from).length

// ---------- Which sections are open ----------
const open = ref<Record<string, boolean>>(props.sections[0] ? { [props.sections[0].id]: true } : {})
// With "only what needs work" on, every section that is left is open.
const isOpen = (id: string) => onlyWork.value || !!open.value[id]
const toggle = (id: string) => { open.value = { ...open.value, [id]: !open.value[id] } }
const allOpen = computed(() => props.sections.every(s => open.value[s.id]))
const openAll = (yes: boolean) => { open.value = yes ? Object.fromEntries(props.sections.map(s => [s.id, true])) : {} }

const small = 'h-9 rounded-full border px-3.5 text-xs font-bold transition'
</script>

<template>
  <div>
    <div class="mb-4 flex flex-wrap items-center gap-2">
      <button type="button" :class="[small, onlyWork ? 'border-primary bg-secondary text-primary' : 'border-border bg-white hover:border-primary/50']" :aria-pressed="onlyWork" @click="onlyWork = !onlyWork">Only boxes with no translation or that need a look</button>
      <button v-if="!onlyWork" type="button" :class="small" class="border-border bg-white hover:border-primary/50" @click="openAll(!allOpen)">{{ allOpen ? 'Close all sections' : 'Open all sections' }}</button>
    </div>
    <p v-if="onlyWork && !shown.length" class="rounded-2xl border border-border bg-white px-4 py-6 text-center text-sm text-muted-foreground">Every box of this page has a translation in {{ language }}, and none needs a look.</p>

    <section v-for="s in shown" :key="s.id" class="mb-3 overflow-hidden rounded-2xl border border-border bg-white">
      <h2>
        <button type="button" class="flex w-full items-center justify-between gap-3 px-4 py-3 text-left hover:bg-muted/40" :aria-expanded="isOpen(s.id)" :disabled="onlyWork" @click="toggle(s.id)">
          <span class="font-extrabold">{{ s.name }}</span>
          <span class="flex shrink-0 items-center gap-2">
            <AdminBadge v-if="count(s, 'look')" :tone="adminTones.warn">{{ count(s, 'look') }} to check</AdminBadge>
            <AdminBadge v-if="count(s, 'none')" :tone="adminTones.off">{{ count(s, 'none') }} in English</AdminBadge>
            <AdminBadge v-if="count(s, 'manual')" :tone="adminTones.brand">{{ count(s, 'manual') }} by hand</AdminBadge>
            <span v-if="!onlyWork" class="grid h-7 w-7 place-items-center rounded-full bg-muted transition" :class="isOpen(s.id) ? 'rotate-45' : ''"><AppIcon name="plus" class="h-3.5 w-3.5" /></span>
          </span>
        </button>
      </h2>

      <div v-if="isOpen(s.id)" class="space-y-5 border-t border-border px-4 py-4">
        <div v-for="g in s.groups" :key="g.id">
          <p class="text-xs font-bold text-muted-foreground">{{ g.label }}</p>
          <div class="mt-1 space-y-2">
            <div v-for="(r, ri) in g.rows" :key="ri" :class="r.name ? 'rounded-xl border border-border p-3' : ''">
              <p v-if="r.name" class="mb-2 text-xs font-extrabold">{{ r.name }}</p>
              <div class="space-y-2">
                <AdminTranslateBox v-for="b in r.boxes" :key="`${b.key} ${b.english}`" :english="b.english" :kind="b.kind" :max="PAGE_TEXT_LIMITS[b.kind]" :label="b.label" :language="language" :tag="tag"
                  :saved="of(b.english)" :problem="problems[b.english]" :busy="busy === b.english" :disabled="disabled || (!!busy && busy !== b.english)"
                  @save="emit('save', b.english, $event)" @back="emit('back', b.english)" />
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  </div>
</template>
