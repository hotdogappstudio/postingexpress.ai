import { NodeType, parse, type HTMLElement, type Node } from 'node-html-parser'
import { ACCOUNT_NAME, ENOUGH_TEXT, FRAME_NAME, HIDDEN, HOUSEKEEPING, NOT_TEXT, POPUP_NAME, SOME_TEXT, named } from './homepageMaterial'

/**
 * A page cut into the passages an AI assistant's retrieval step would take from it.
 *
 * An assistant that answers from the web does not read a whole page. It cuts the page into short pieces, usually at
 * the headings, and picks the few pieces that best answer the question. So what matters is not the page but each
 * piece by itself. This file does the cutting, from the page's raw HTML: the same thing an AI crawler gets, since
 * most of them do not run JavaScript. How the passages are judged is in rag.ts.
 */
export interface Passage {
  /** The headings the passage sits under, outermost first: ["Delivery", "Same-day delivery"]. Empty for text above the first heading. */
  trail: string[]
  /** The passage's text, without its heading. Cut off at PASSAGE_CHARS. */
  text: string
  /** How many words the whole passage has, also past where `text` was cut off. */
  words: number
}

export interface PagePassages {
  /** Words of content in the raw HTML, all passages together. A page drawn by JavaScript has next to none. */
  words: number
  passages: Passage[]
}

/** The most text kept of one passage: about 200 English words, which is what a retriever's piece holds. */
export const PASSAGE_CHARS = 1200
/** The most passages kept of one page, from the top. A page of 200 product cards is not read to the end. */
export const PASSAGES_PER_PAGE = 60

const clean = (s: string) => s.replace(/<!doctype[^>]*>/gi, ' ').replace(/\s+/g, ' ').trim()

/** Words in a text. Chinese, Japanese and Thai are written without spaces, so their letters are counted (as the crawl does). */
export const countWords = (text: string) =>
  text ? (text.match(/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}]/gu)?.length ?? 0) + text.split(/\s+/).length : 0

/** Tags that sit inside a line of text. Every other tag starts a new block, so its text does not run into its neighbour's. */
const INLINE = new Set(['a', 'abbr', 'b', 'bdi', 'bdo', 'cite', 'code', 'data', 'dfn', 'em', 'font', 'i', 'kbd', 'label', 'mark', 'q', 's', 'samp', 'small', 'span', 'strong', 'sub', 'sup', 'time', 'u', 'var', 'wbr'])

/** Cuts one part of a page at its headings. `chars` is how much text there was, to tell a page with too little to read. */
function cut(part: HTMLElement): { passages: Passage[]; chars: number } {
  const passages: Passage[] = []
  let chars = 0
  let trail: { level: number; text: string }[] = []
  let buffer = ''
  const flush = () => {
    const text = clean(buffer)
    buffer = ''
    if (!text) return
    chars += text.length
    passages.push({ trail: trail.map(t => t.text), text: text.slice(0, PASSAGE_CHARS), words: countWords(text) })
  }
  const visit = (node: Node) => {
    if (node.nodeType === NodeType.TEXT_NODE) { buffer += node.textContent; return }
    if (node.nodeType !== NodeType.ELEMENT_NODE) return
    const el = node as HTMLElement
    const tag = (el.tagName ?? '').toLowerCase()
    const level = Number(tag.match(/^h([1-6])$/)?.[1] ?? 0)
    if (level) {
      const text = clean(el.textContent).slice(0, 160)
      if (!text) return
      flush()
      trail = [...trail.filter(t => t.level < level), { level, text }]
      return
    }
    const block = !INLINE.has(tag)
    if (block) buffer += ' '
    for (const child of el.childNodes) visit(child)
    if (block) buffer += ' '
  }
  visit(part)
  flush()
  return { passages, chars }
}

/**
 * The page's passages, from the strictest reading that still leaves enough to read. The three readings are the ones
 * the free check's sample writer uses (see homepageMaterial.ts):
 * 1. without pop-ups, header, menu, footer, forms and the account, cart and search boxes: what the page is about;
 * 2. without pop-ups and switched-off parts only, for a page that keeps its content inside a part taken out in 1;
 * 3. everything, for a page that stays switched off until its JavaScript has run.
 */
export function pagePassages(html: string): PagePassages {
  const root = parse(html, { comment: false, blockTextElements: { script: true, style: true, noscript: false } })
  for (const el of root.querySelectorAll(NOT_TEXT)) el.remove()
  const reading = () => cut(root.querySelector('main') ?? root)
  const everything = reading()

  for (const el of root.querySelectorAll(HIDDEN)) el.remove()
  for (const el of root.querySelectorAll('[class], [id]')) if (named(el, POPUP_NAME)) el.remove()
  const visible = reading()

  for (const el of root.querySelectorAll(HOUSEKEEPING)) el.remove()
  for (const el of root.querySelectorAll('header, footer')) if (!el.closest('main, article')) el.remove()
  for (const el of root.querySelectorAll('[class], [id]')) if (named(el, ACCOUNT_NAME, FRAME_NAME)) el.remove()
  const content = reading()

  const best = [content, visible].find(r => r.chars >= ENOUGH_TEXT) ?? (visible.chars >= SOME_TEXT ? visible : everything)
  return { words: best.passages.reduce((n, p) => n + p.words, 0), passages: best.passages.slice(0, PASSAGES_PER_PAGE) }
}
