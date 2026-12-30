import { NodeType, parse, type HTMLElement, type Node, type TextNode } from 'node-html-parser'

// Article bodies come from the AI and from the editor in the browser. Before they are saved or sent to a
// blog, only plain article markup survives: no scripts, styles, frames, event handlers or inline images.
const ALLOWED = new Set(['p', 'h2', 'h3', 'h4', 'ul', 'ol', 'li', 'strong', 'em', 'b', 'i', 'u', 's', 'a', 'blockquote', 'table', 'thead', 'tbody', 'tr', 'th', 'td', 'br', 'hr', 'code', 'pre'])
const VOID = new Set(['br', 'hr'])
// Removed with everything inside them. Any other unknown tag is dropped but its text is kept.
const DROP = new Set(['script', 'style', 'iframe', 'object', 'embed', 'form', 'input', 'button', 'select', 'textarea', 'svg', 'math', 'noscript', 'template', 'img', 'picture', 'video', 'audio', 'source', 'link', 'meta', 'head', 'title'])

const escapeText = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const escapeAttr = (s: string) => escapeText(s).replace(/"/g, '&quot;')
const SAFE_HREF = /^(https?:\/\/|\/|#|mailto:)/i

function render(node: Node): string {
  if (node.nodeType === NodeType.TEXT_NODE) return escapeText((node as TextNode).text)
  if (node.nodeType !== NodeType.ELEMENT_NODE) return ''
  const el = node as HTMLElement
  let tag = (el.rawTagName ?? '').toLowerCase()
  if (DROP.has(tag)) return ''
  const inner = el.childNodes.map(render).join('')
  // The article title is the page's main heading, so headings in the body start at h2.
  if (tag === 'h1') tag = 'h2'
  if (!ALLOWED.has(tag)) return inner
  if (VOID.has(tag)) return `<${tag}>`
  if (tag === 'a') {
    const href = (el.getAttribute('href') ?? '').trim()
    return SAFE_HREF.test(href) ? `<a href="${escapeAttr(href)}">${inner}</a>` : inner
  }
  return `<${tag}>${inner}</${tag}>`
}

export function sanitizeArticleHtml(html: string): string {
  return parse(html, { comment: false }).childNodes.map(render).join('').trim()
}

/** The article as plain text, for word counts and emails. */
export const htmlToText = (html: string) => parse(html).text.replace(/\s+/g, ' ').trim()
