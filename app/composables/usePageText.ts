/**
 * The visible text of one public page: what is written in its list in shared/pages/, with what staff changed in the
 * admin area (Website → Pages → Text) on top. The saved text arrives with the page (see the `site-content` route
 * middleware), so it is there before the page is drawn.
 *
 *   const { t, rows } = usePageText(homeText, { aiChecks })
 *   t('heroTitle')   one line or paragraph
 *   rows('faqs')     the rows of a list: [{ q: '…', a: '…' }, …]
 *
 * `values` are the words in curly braces the page fills in itself ("{aiChecks}").
 *
 * Every piece of text is shown in the reader's language (how is explained at pageTextInLanguage in useSeoPage.ts):
 * the translation is looked up for the English that is published now, and the page's values are filled in after.
 */
export function usePageText(def: PageTextDef, values?: Record<string, string | number>) {
  const saved = useSitePageSaved(def.path)
  // The English that is published now: the original of every field, with what staff changed on top.
  const published = computed(() => resolvePageText(def, saved.value?.text))
  // The same in the reader's language: every line, paragraph and column of every row. In English nothing changes.
  const say = usePageTextInLanguage(saved, () => Object.values(published.value).flatMap(value => (typeof value === 'string' ? [value] : value.flatMap(row => Object.values(row)))))
  const all = computed<PageTextValues>(() => Object.fromEntries(Object.entries(published.value).map(([id, value]) =>
    [id, typeof value === 'string' ? say(value) : value.map(row => Object.fromEntries(Object.entries(row).map(([column, text]) => [column, say(text)])))])))
  const fill = (text: string) => (values ? fillPageText(text, values) : text)

  const t = (id: string): string => {
    const value = all.value[id]
    if (typeof value === 'string') return fill(value)
    if (import.meta.dev) console.warn(`[page text] "${id}" is not a line or paragraph of ${def.path}`)
    return ''
  }
  /** `K` names the columns, so the page can use them without checking each one: rows<'q' | 'a'>('faqs'). */
  const rows = <K extends string = string>(id: string): Record<K, string>[] => {
    const value = all.value[id]
    if (Array.isArray(value)) {
      const filled = values ? value.map(row => Object.fromEntries(Object.entries(row).map(([k, v]) => [k, fill(v)]))) : value
      return filled as Record<K, string>[]
    }
    if (import.meta.dev) console.warn(`[page text] "${id}" is not a list of ${def.path}`)
    return []
  }
  /** A list of single lines (bullet points) as plain strings. */
  const lines = (id: string): string[] => rows<'text'>(id).map(row => row.text)

  return { t, rows, lines }
}
