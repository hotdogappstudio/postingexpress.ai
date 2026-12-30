/**
 * The visible text of the public pages (headings, paragraphs, lists), which staff can change in the admin area under
 * Website → Pages → Text.
 *
 * Each page that can be edited has one file in shared/pages/ that lists its text, section by section, in the order
 * the page shows it. The text written there is "the original": the page shows it until staff publish something else,
 * and again after "Back to the original". The public page and the admin form are both built from that one list.
 *
 * Only words are stored, never HTML, so nothing typed in the admin can break a page. The little formatting there is:
 *   **bold**, [link text](address), and in some headings {underlined words} and {{coloured words}}.
 * Everything here is plain logic with no database in it, so it can be tested on its own.
 */

/** One row of a list, for example one question with its answer: { q: '…', a: '…' }. */
export type PageTextRow = Record<string, string>
export type PageTextValue = string | PageTextRow[]
/** The text of a page by field id. As it is stored, it only holds the fields that differ from the original. */
export type PageTextValues = Record<string, PageTextValue>

/** What one box of the form holds. A list has one of these per column. */
export interface PageTextBox {
  id: string
  /** What staff see above the box. */
  label: string
  /**
   * 'line': one line, such as a heading or a button. Shown exactly as typed.
   * 'text': a paragraph. It can have **bold** words and [links](address).
   */
  kind: 'line' | 'text'
  /** A line that can have **bold** words and [links](address) too. */
  rich?: boolean
  /** A line whose words can be marked: {like this} and {{like this}}. What the marks look like is up to the page. */
  marks?: boolean
  /** May be left empty: the page then leaves that bit out. */
  optional?: boolean
  /** One more line of explanation under the box. */
  help?: string
}

export interface PageTextField extends PageTextBox { original: string }

export interface PageTextList {
  id: string
  label: string
  kind: 'list'
  /** What one row is called: "question", "customer". */
  rowName: string
  columns: PageTextBox[]
  original: PageTextRow[]
  /**
   * The page's design depends on how many rows there are, or each row has a picture or an icon of its own:
   * staff can change the words, but not add, remove or reorder rows.
   */
  fixed?: boolean
  help?: string
}

export type PageTextItem = PageTextField | PageTextList

export interface PageTextSection {
  id: string
  /** What staff see as the section's heading: "Top of the page", "Questions and answers". */
  name: string
  fields: PageTextItem[]
}

export interface PageTextDef {
  /** The page's address, as in shared/utils/sitePages.ts. */
  path: string
  sections: PageTextSection[]
  /** Words in curly braces that the page fills in itself, each with what it stands for. */
  values?: Record<string, string>
}

// ---------- Writing a page's list of text (used by the files in shared/pages/) ----------

type BoxOptions = Pick<PageTextBox, 'rich' | 'marks' | 'optional' | 'help'>
export const pageLine = (id: string, label: string, original: string, opts: BoxOptions = {}): PageTextField => ({ id, label, kind: 'line', original, ...opts })
export const pageParagraph = (id: string, label: string, original: string, opts: BoxOptions = {}): PageTextField => ({ id, label, kind: 'text', original, ...opts })
/** A column of a list. */
export const pageColumn = (id: string, label: string, kind: 'line' | 'text' = 'line', opts: BoxOptions = {}): PageTextBox => ({ id, label, kind, ...opts })
export const pageList = (id: string, label: string, rowName: string, columns: PageTextBox[], original: PageTextRow[], opts: Pick<PageTextList, 'fixed' | 'help'> = {}): PageTextList =>
  ({ id, label, kind: 'list', rowName, columns, original, ...opts })
/** A list of single lines, such as bullet points. */
export const pageLines = (id: string, label: string, rowName: string, original: string[], opts: Pick<PageTextList, 'fixed' | 'help'> = {}): PageTextList =>
  pageList(id, label, rowName, [pageColumn('text', 'Text')], original.map(text => ({ text })), opts)

// ---------- Limits ----------

export const PAGE_TEXT_LIMITS = { line: 300, text: 4000, rows: 60 } as const

/** Whether the box's text is read for **bold** and [links](address). */
export const isRichBox = (box: Pick<PageTextBox, 'kind' | 'rich' | 'marks'>) => box.kind === 'text' || !!box.rich || !!box.marks

/** Where a link may lead: a page of our own, a place on the page, another website, an email address or a phone number. */
export const isSafeLink = (href: string) => /^(https?:\/\/[^\s/]|\/(?![/\\])|#|mailto:[^\s@]+@|tel:\+?\d)/i.test(href) && !/[\s<>"'`]/.test(href)

const LINK = /\[([^\]\n]+)\]\(([^)\s]*)\)/g

// ---------- Checking what staff typed ----------

/** The text as it is kept: a line has no line breaks, a paragraph no stray spaces. Null when it is not text at all. */
export function tidyPageText(value: unknown, kind: 'line' | 'text'): string | null {
  if (typeof value !== 'string') return null
  if (kind === 'line') return value.replace(/\s+/g, ' ').trim()
  return value.replace(/\r\n?/g, '\n').replace(/[^\S\n]+/g, ' ').replace(/ ?\n ?/g, '\n').replace(/\n{3,}/g, '\n\n').trim()
}

/** Why the text of one box cannot be saved, in words for the person, or null when it can. `text` is already tidied. */
export function pageBoxProblem(box: PageTextBox, text: string): string | null {
  if (!text) return box.optional ? null : 'This box cannot be empty. To get the old text back, press "Back to the original".'
  const limit = PAGE_TEXT_LIMITS[box.kind]
  if (text.length > limit) return `This text is too long (${text.length.toLocaleString('en')} characters). Keep it to ${limit.toLocaleString('en')}.`
  // Characters that cannot be shown (they come along when text is pasted from some programs).
  if (/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(text)) return 'This text has a hidden character in it that cannot be shown. Please type it again instead of pasting it.'
  if (isRichBox(box)) {
    for (const [, , href] of text.matchAll(LINK)) {
      if (!isSafeLink(href!)) return `The link address "${href!.slice(0, 60)}" cannot be used. Start it with https:// for another website, or with / for one of our own pages (for example /pricing).`
    }
  }
  // In a box where curly braces mark words, a brace without its partner would show up on the page as a stray sign.
  if (box.marks && /[{}]/.test(text.replace(/\{\{[^{}\n]+\}\}|\{[^{}\n]+\}/g, ''))) {
    return 'A curly brace is missing its partner. Put { before and } after the words that get the special look, or take the brace out.'
  }
  return null
}

/** Why a list cannot be saved as a whole, or null. The boxes inside it are checked one by one with pageBoxProblem. */
export function pageListProblem(list: PageTextList, rows: readonly PageTextRow[]): string | null {
  if (list.fixed && rows.length !== list.original.length) return `This list always has ${list.original.length} rows.`
  if (!rows.length) return `Keep at least one ${list.rowName}.`
  if (rows.length > PAGE_TEXT_LIMITS.rows) return `This list can have ${PAGE_TEXT_LIMITS.rows} rows at most.`
  return null
}

export const pageTextItems = (def: Pick<PageTextDef, 'sections'>): PageTextItem[] => def.sections.flatMap(s => s.fields)

const tidyRow = (list: PageTextList, row: unknown): PageTextRow | null => {
  if (!row || typeof row !== 'object' || Array.isArray(row)) return null
  const out: PageTextRow = {}
  for (const c of list.columns) {
    const text = tidyPageText((row as Record<string, unknown>)[c.id] ?? '', c.kind)
    if (text === null) return null
    out[c.id] = text
  }
  return out
}
const sameRows = (a: readonly PageTextRow[], b: readonly PageTextRow[], columns: readonly PageTextBox[]) =>
  a.length === b.length && a.every((row, i) => columns.every(c => row[c.id] === b[i]![c.id]))

export interface PageTextProblem {
  /** The field's id, and for a list the row (counted from 0) and column the problem is in. */
  id: string
  row?: number
  column?: string
  /** Where it is, for the person: "Questions and answers, question 3, Answer". */
  where: string
  message: string
}

/**
 * Goes through everything typed for a page. Returns the text worth keeping (tidied, known fields only, and only the
 * fields that differ from the original, in the order of the page's list) and every problem found. A field with a
 * problem is left out of `text`.
 */
export function checkPageText(def: Pick<PageTextDef, 'sections'>, input: unknown): { text: PageTextValues; problems: PageTextProblem[] } {
  const given = (input && typeof input === 'object' && !Array.isArray(input) ? input : {}) as Record<string, unknown>
  const text: PageTextValues = {}
  const problems: PageTextProblem[] = []
  for (const section of def.sections) {
    for (const item of section.fields) {
      const value = given[item.id]
      if (value === undefined || value === null) continue
      const where = `${section.name}, ${item.label}`
      if (item.kind !== 'list') {
        const tidy = tidyPageText(value, item.kind)
        if (tidy === null) { problems.push({ id: item.id, where, message: 'This is not text.' }); continue }
        if (tidy === item.original) continue
        const message = pageBoxProblem(item, tidy)
        if (message) problems.push({ id: item.id, where, message })
        else text[item.id] = tidy
        continue
      }
      const rows = Array.isArray(value) ? value.map(r => tidyRow(item, r)) : null
      if (!rows || rows.some(r => !r)) { problems.push({ id: item.id, where, message: 'This is not a list.' }); continue }
      const tidy = rows as PageTextRow[]
      if (sameRows(tidy, item.original, item.columns)) continue
      const before = problems.length
      const whole = pageListProblem(item, tidy)
      if (whole) problems.push({ id: item.id, where, message: whole })
      tidy.forEach((row, i) => {
        for (const c of item.columns) {
          const message = pageBoxProblem(c, row[c.id]!)
          if (message) problems.push({ id: item.id, row: i, column: c.id, where: `${where}, ${item.rowName} ${i + 1}, ${c.label}`, message })
        }
      })
      if (problems.length === before) text[item.id] = tidy
    }
  }
  return { text, problems }
}

/** What a page may show of what is stored for it. Anything unknown or broken is dropped: that part shows the original. */
export const cleanPageText = (def: Pick<PageTextDef, 'sections'>, input: unknown): PageTextValues => checkPageText(def, input).text

/** The whole text of a page: the original of every field, with what staff changed on top. */
export function resolvePageText(def: Pick<PageTextDef, 'sections'>, saved?: unknown): PageTextValues {
  const changed = cleanPageText(def, saved)
  const out: PageTextValues = {}
  for (const item of pageTextItems(def)) {
    const value = changed[item.id]
    if (item.kind === 'list') out[item.id] = ((value as PageTextRow[] | undefined) ?? item.original).map(row => ({ ...row }))
    else out[item.id] = (value as string | undefined) ?? item.original
  }
  return out
}

/** Whether two texts of the same page are the same, whatever order their fields were stored in. */
export const samePageText = (def: Pick<PageTextDef, 'sections'>, a: unknown, b: unknown) =>
  JSON.stringify(cleanPageText(def, a)) === JSON.stringify(cleanPageText(def, b))

// ---------- Reading the formatting ----------

export type RichNode =
  | { type: 'text'; text: string }
  | { type: 'break' }
  | { type: 'bold' | 'mark' | 'mark2'; nodes: RichNode[] }
  | { type: 'link'; href: string; nodes: RichNode[] }

/**
 * Splits a text into plain words, **bold** words, [links](address) and line breaks, and with `marks` also
 * {marked words} and {{marked words of the second kind}}. Anything that is not exactly one of those stays as it was
 * typed, and a link with an address that is not allowed is shown as plain words.
 */
export function parseRichText(text: string, opts: { marks?: boolean } = {}, depth = 0): RichNode[] {
  // Bold needs a letter (not a space) right inside the stars, so "5 ** 2" stays as typed.
  const pattern = new RegExp(`\\*\\*([^*\\s](?:[^\\n]*?[^*\\s])?)\\*\\*|\\[([^\\]\\n]+)\\]\\(([^)\\s]*)\\)|(\\n)${opts.marks ? '|\\{\\{([^{}\\n]+)\\}\\}|\\{([^{}\\n]+)\\}' : ''}`, 'g')
  const nodes: RichNode[] = []
  const plain = (s: string) => {
    if (!s) return
    const last = nodes[nodes.length - 1]
    if (last?.type === 'text') last.text += s
    else nodes.push({ type: 'text', text: s })
  }
  const inside = (s: string): RichNode[] => (depth < 2 ? parseRichText(s, opts, depth + 1) : [{ type: 'text', text: s }])
  let at = 0
  for (const m of text.matchAll(pattern)) {
    plain(text.slice(at, m.index))
    at = m.index + m[0].length
    const [whole, bold, linkText, href, lineBreak, second, first] = m
    if (bold !== undefined) nodes.push({ type: 'bold', nodes: inside(bold) })
    else if (linkText !== undefined) {
      if (isSafeLink(href ?? '')) nodes.push({ type: 'link', href: href!, nodes: inside(linkText) })
      else plain(whole)
    } else if (lineBreak !== undefined) nodes.push({ type: 'break' })
    else if (second !== undefined) nodes.push({ type: 'mark2', nodes: inside(second) })
    else if (first !== undefined) nodes.push({ type: 'mark', nodes: inside(first) })
  }
  plain(text.slice(at))
  return nodes
}

/** The words alone, without the formatting signs: for structured data and for labels that are read aloud. */
export function plainPageText(text: string, opts: { marks?: boolean } = {}): string {
  const words = (nodes: RichNode[]): string => nodes.map(n => (n.type === 'text' ? n.text : n.type === 'break' ? ' ' : words(n.nodes))).join('')
  return words(parseRichText(text, opts)).replace(/\s+/g, ' ').trim()
}
