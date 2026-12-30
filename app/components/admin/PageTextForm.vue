<script setup lang="ts">
/**
 * The boxes of Website → Pages → Text: every piece of visible text of one public page, grouped by the page's
 * sections in the order the page shows them. A heading or button is one line, a paragraph is a taller box, and a
 * list (questions, bullet points, customers) has one small form per row.
 *
 * This component only edits: it is handed the whole text of the page (every field, changed or not) and hands back
 * the new whole. Checking, saving and publishing are done by the screen around it (pages/admin/website/text.vue).
 */
const props = defineProps<{
  sections: PageTextSection[]
  /** The fields that differ from the original, by id (what would be saved). */
  changed: PageTextValues
  /** What is wrong with what is typed now. */
  problems: PageTextProblem[]
  disabled?: boolean
}>()
const model = defineModel<PageTextValues>({ required: true })

// ---------- Reading and changing the text ----------
const str = (id: string) => { const v = model.value[id]; return typeof v === 'string' ? v : '' }
const list = (id: string) => { const v = model.value[id]; return Array.isArray(v) ? v : [] }
const set = (id: string, value: PageTextValue) => { model.value = { ...model.value, [id]: value } }
const setCell = (item: PageTextList, row: number, column: string, value: string) =>
  set(item.id, list(item.id).map((r, i) => (i === row ? { ...r, [column]: value } : r)))
function move(item: PageTextList, row: number, by: -1 | 1) {
  const rows = [...list(item.id)]
  const [taken] = rows.splice(row, 1)
  if (taken) rows.splice(row + by, 0, taken)
  set(item.id, rows)
}
const remove = (item: PageTextList, row: number) => set(item.id, list(item.id).filter((_, i) => i !== row))
const add = (item: PageTextList) => set(item.id, [...list(item.id), Object.fromEntries(item.columns.map(c => [c.id, '']))])
const reset = (item: PageTextItem) => set(item.id, item.kind === 'list' ? item.original.map(r => ({ ...r })) : item.original)

const isChanged = (id: string) => id in props.changed || props.problems.some(p => p.id === id)
const problemOf = (id: string, row?: number, column?: string) => props.problems.find(p => p.id === id && p.row === row && p.column === column)?.message
const rowChanged = (item: PageTextList, row: number) => {
  const now = list(item.id)[row]
  const was = item.original[row]
  return !now || !was || item.columns.some(c => tidyPageText(now[c.id] ?? '', c.kind) !== was[c.id])
}

// ---------- Which sections are open, and the search ----------
const q = ref('')
const open = ref<Record<string, boolean>>(props.sections[0] ? { [props.sections[0].id]: true } : {})
const term = computed(() => q.value.trim().toLowerCase())
const textOf = (item: PageTextItem) => (item.kind === 'list' ? list(item.id).flatMap(r => Object.values(r)).join(' ') : str(item.id))
const shown = computed(() => {
  if (!term.value) return props.sections
  return props.sections
    .map(s => ({ ...s, fields: s.name.toLowerCase().includes(term.value) ? s.fields : s.fields.filter(f => `${f.label} ${textOf(f)}`.toLowerCase().includes(term.value)) }))
    .filter(s => s.fields.length)
})
// While searching, every section that has a match is open.
const isOpen = (id: string) => !!term.value || !!open.value[id]
const toggle = (id: string) => { open.value = { ...open.value, [id]: !open.value[id] } }
const allOpen = computed(() => props.sections.every(s => open.value[s.id]))
const openAll = (yes: boolean) => { open.value = yes ? Object.fromEntries(props.sections.map(s => [s.id, true])) : {} }
const countChanged = (s: PageTextSection) => s.fields.filter(f => isChanged(f.id)).length
const countProblems = (s: PageTextSection) => props.problems.filter(p => s.fields.some(f => f.id === p.id)).length

/** Opens the section a field is in and scrolls to it: used by the screen to show where a problem is. */
function reveal(id: string) {
  const section = props.sections.find(s => s.fields.some(f => f.id === id))
  if (!section) return
  q.value = ''
  open.value = { ...open.value, [section.id]: true }
  nextTick(() => document.getElementById(`pt-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }))
}
defineExpose({ reveal })

/** A taller box for a longer text. */
const boxRows = (text: string) => Math.min(10, Math.max(2, Math.ceil(text.length / 85) + (text.match(/\n/g)?.length ?? 0)))
const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)
/** What can be typed in a box besides plain words. */
const formatHint = (box: PageTextBox) => (box.kind === 'line' && box.rich ? 'You can use **bold** and [link text](address) here.' : '')

const field = 'mt-1 block w-full rounded-xl border bg-white px-3.5 py-2 text-sm outline-none focus:border-primary disabled:bg-muted/50 disabled:text-muted-foreground'
const label = 'block text-xs font-bold text-muted-foreground'
const small = 'rounded-full border border-border bg-white px-2.5 py-1 text-xs font-bold hover:border-primary/50 hover:text-primary disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:border-border disabled:hover:text-foreground'
const link = 'text-xs font-bold text-primary hover:underline'
</script>

<template>
  <div>
    <div class="mb-4 flex flex-wrap items-center gap-2">
      <label class="relative min-w-56 flex-1 sm:max-w-sm">
        <span class="sr-only">Search the text of this page</span>
        <AppIcon name="search" class="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-muted-foreground" />
        <input v-model="q" type="search" maxlength="100" placeholder="Search for words on this page" class="h-10 w-full rounded-full border border-border bg-white pl-10 pr-4 text-sm outline-none focus:border-primary" />
      </label>
      <button v-if="!term" type="button" :class="small" class="h-9 px-3.5" @click="openAll(!allOpen)">{{ allOpen ? 'Close all sections' : 'Open all sections' }}</button>
    </div>
    <p v-if="term && !shown.length" class="rounded-2xl border border-border bg-white px-4 py-6 text-center text-sm text-muted-foreground">No text on this page has these words.</p>

    <section v-for="s in shown" :key="s.id" class="mb-3 overflow-hidden rounded-2xl border border-border bg-white">
      <h2>
        <button type="button" class="flex w-full items-center justify-between gap-3 px-4 py-3 text-left hover:bg-muted/40" :aria-expanded="isOpen(s.id)" :disabled="!!term" @click="toggle(s.id)">
          <span class="font-extrabold">{{ s.name }}</span>
          <span class="flex shrink-0 items-center gap-2">
            <AdminBadge v-if="countProblems(s)" :tone="adminTones.bad">{{ countProblems(s) }} to fix</AdminBadge>
            <AdminBadge v-if="countChanged(s)" :tone="adminTones.brand">{{ countChanged(s) }} changed</AdminBadge>
            <span v-if="!term" class="grid h-7 w-7 place-items-center rounded-full bg-muted transition" :class="isOpen(s.id) ? 'rotate-45' : ''"><AppIcon name="plus" class="h-3.5 w-3.5" /></span>
          </span>
        </button>
      </h2>

      <fieldset v-if="isOpen(s.id)" :disabled="disabled" class="space-y-5 border-t border-border px-4 py-4">
        <div v-for="item in s.fields" :id="`pt-${item.id}`" :key="item.id" class="scroll-mt-24">
          <!-- One line or one paragraph -->
          <template v-if="item.kind !== 'list'">
            <label :class="label">
              <span class="flex flex-wrap items-center gap-2">{{ item.label }} <AdminBadge v-if="isChanged(item.id)" :tone="adminTones.brand">Changed</AdminBadge></span>
              <textarea v-if="item.kind === 'text'" :value="str(item.id)" :rows="boxRows(str(item.id))" :maxlength="PAGE_TEXT_LIMITS.text" :class="[field, problemOf(item.id) ? 'border-rose-400' : 'border-border']" class="font-normal text-foreground" @input="set(item.id, ($event.target as HTMLTextAreaElement).value)" />
              <input v-else :value="str(item.id)" type="text" :maxlength="PAGE_TEXT_LIMITS.line" :class="[field, problemOf(item.id) ? 'border-rose-400' : 'border-border']" class="font-normal text-foreground" @input="set(item.id, ($event.target as HTMLInputElement).value)" />
            </label>
            <p v-if="problemOf(item.id)" role="alert" class="mt-1 text-xs font-semibold text-rose-700">{{ problemOf(item.id) }}</p>
            <p v-if="item.help || formatHint(item)" class="mt-1 text-xs text-muted-foreground">{{ [item.help, formatHint(item)].filter(Boolean).join(' ') }}</p>
            <p v-if="isChanged(item.id)" class="mt-1 flex flex-wrap items-baseline gap-x-3 text-xs text-muted-foreground">
              <span class="min-w-0 [overflow-wrap:anywhere]">Original: {{ item.original || '(empty)' }}</span>
              <button v-if="!disabled" type="button" :class="link" @click="reset(item)">Back to the original</button>
            </p>
          </template>

          <!-- A list -->
          <template v-else>
            <div class="flex flex-wrap items-center justify-between gap-2">
              <p class="flex flex-wrap items-center gap-2 text-xs font-bold text-muted-foreground">{{ item.label }} <AdminBadge v-if="isChanged(item.id)" :tone="adminTones.brand">Changed</AdminBadge></p>
              <button v-if="isChanged(item.id) && !disabled" type="button" :class="link" @click="reset(item)">Whole list back to the original</button>
            </div>
            <p v-if="item.help" class="mt-1 text-xs text-muted-foreground">{{ item.help }}</p>
            <p v-if="problemOf(item.id)" role="alert" class="mt-1 text-xs font-semibold text-rose-700">{{ problemOf(item.id) }}</p>
            <ol class="mt-2 space-y-2">
              <li v-for="(row, ri) in list(item.id)" :key="ri" class="rounded-xl border border-border bg-muted/30 p-3">
                <div class="flex flex-wrap items-center justify-between gap-2">
                  <p class="text-xs font-extrabold">{{ capital(item.rowName) }} {{ ri + 1 }} <span v-if="rowChanged(item, ri)" class="ml-1 font-bold text-primary">changed</span></p>
                  <div v-if="!item.fixed && !disabled" class="flex gap-1.5">
                    <button type="button" :class="small" :disabled="ri === 0" :aria-label="`Move ${item.rowName} ${ri + 1} up`" @click="move(item, ri, -1)">Up</button>
                    <button type="button" :class="small" :disabled="ri === list(item.id).length - 1" :aria-label="`Move ${item.rowName} ${ri + 1} down`" @click="move(item, ri, 1)">Down</button>
                    <button type="button" :class="small" :disabled="list(item.id).length <= 1" :aria-label="`Remove ${item.rowName} ${ri + 1}`" @click="remove(item, ri)">Remove</button>
                  </div>
                </div>
                <div class="mt-2 grid gap-x-3 gap-y-2" :class="item.columns.length > 2 ? 'sm:grid-cols-2' : ''">
                  <div v-for="c in item.columns" :key="c.id" :class="c.kind === 'text' && item.columns.length > 2 ? 'sm:col-span-2' : ''">
                    <label :class="label">
                      <template v-if="item.columns.length > 1">{{ c.label }}</template><span v-else class="sr-only">{{ capital(item.rowName) }} {{ ri + 1 }}</span>
                      <textarea v-if="c.kind === 'text'" :value="row[c.id] ?? ''" :rows="boxRows(row[c.id] ?? '')" :maxlength="PAGE_TEXT_LIMITS.text" :class="[field, problemOf(item.id, ri, c.id) ? 'border-rose-400' : 'border-border']" class="font-normal text-foreground" @input="setCell(item, ri, c.id, ($event.target as HTMLTextAreaElement).value)" />
                      <input v-else :value="row[c.id] ?? ''" type="text" :maxlength="PAGE_TEXT_LIMITS.line" :class="[field, problemOf(item.id, ri, c.id) ? 'border-rose-400' : 'border-border']" class="font-normal text-foreground" @input="setCell(item, ri, c.id, ($event.target as HTMLInputElement).value)" />
                    </label>
                    <p v-if="problemOf(item.id, ri, c.id)" role="alert" class="mt-1 text-xs font-semibold text-rose-700">{{ problemOf(item.id, ri, c.id) }}</p>
                    <p v-if="ri === 0 && (c.help || formatHint(c))" class="mt-1 text-xs text-muted-foreground">{{ [c.help, formatHint(c)].filter(Boolean).join(' ') }}</p>
                  </div>
                </div>
              </li>
            </ol>
            <button v-if="!item.fixed && !disabled" type="button" :class="small" class="mt-2 inline-flex items-center gap-1.5" :disabled="list(item.id).length >= PAGE_TEXT_LIMITS.rows" @click="add(item)"><AppIcon name="plus" class="h-3 w-3" />Add another {{ item.rowName }}</button>
          </template>
        </div>
      </fieldset>
    </section>
  </div>
</template>
