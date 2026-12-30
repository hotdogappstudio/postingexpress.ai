import { parse } from 'node-html-parser'

// Small text helpers for articles, shared by the server (writer, embed, export) and the browser (live SEO score).

const CJK = /[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uac00-\ud7af]/g

/** The article's visible text. */
export const articleText = (html: string) => parse(html || '').text.replace(/\s+/g, ' ').trim()

/** Words in Latin text, plus one for every Chinese, Japanese or Korean character. */
export function wordCount(text: string): number {
  const cjk = text.match(CJK)?.length ?? 0
  const latin = text.replace(CJK, ' ').split(/\s+/).filter(w => /[\p{L}\p{N}]/u.test(w)).length
  return cjk + latin
}

/** Most of the text is Chinese, Japanese or Korean. */
export const isCjkText = (text: string) => (text.match(CJK)?.length ?? 0) > text.length * 0.25

/** How long a good article is in the language it is written in: `min` is acceptable, `ideal` is where full marks start. */
export const lengthTargets = (cjk: boolean) => cjk ? { min: 1400, ideal: 2000, max: 5000 } : { min: 1200, ideal: 1800, max: 3500 }

/** Lowercase words joined by hyphens, in English letters. Empty when nothing is left (e.g. all Chinese). */
export const slugify = (s: string, max = 70) => s.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
  .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, max).replace(/-+$/, '')

/** A readable picture file name: the article's slug, else its keyword, else its title. */
export function imageFileBase(a: { slug?: string | null; keyword?: string | null; title?: string | null }, n: number) {
  const base = slugify(a.slug || '') || slugify(a.keyword || '') || slugify(a.title || '') || 'article'
  return `${base}-${n}`
}

const escapeMd = (s: string) => s.replace(/\|/g, '\\|')

/** The article body as Markdown. The body only uses the tags `sanitizeArticleHtml` allows. */
export function htmlToMarkdown(html: string): string {
  const root = parse(html || '', { comment: false })
  const inline = (n: import('node-html-parser').Node): string => {
    if (n.nodeType === 3) return n.text.replace(/\s+/g, ' ')
    const el = n as import('node-html-parser').HTMLElement
    const tag = (el.rawTagName ?? '').toLowerCase()
    const inner = el.childNodes.map(inline).join('')
    if (tag === 'strong' || tag === 'b') return inner.trim() ? `**${inner.trim()}**` : ''
    if (tag === 'em' || tag === 'i') return inner.trim() ? `*${inner.trim()}*` : ''
    if (tag === 'code') return `\`${inner}\``
    if (tag === 'a') return `[${inner.trim()}](${el.getAttribute('href') ?? ''})`
    if (tag === 'br') return '  \n'
    return inner
  }
  const block = (n: import('node-html-parser').Node): string => {
    if (n.nodeType === 3) return n.text.trim() ? `${n.text.trim()}\n\n` : ''
    const el = n as import('node-html-parser').HTMLElement
    const tag = (el.rawTagName ?? '').toLowerCase()
    const text = () => el.childNodes.map(inline).join('').replace(/[ \t]+/g, ' ').trim()
    if (tag === 'h2') return `## ${text()}\n\n`
    if (tag === 'h3') return `### ${text()}\n\n`
    if (tag === 'h4') return `#### ${text()}\n\n`
    if (tag === 'p') return text() ? `${text()}\n\n` : ''
    if (tag === 'ul' || tag === 'ol') {
      const items = el.childNodes.filter(c => (c as import('node-html-parser').HTMLElement).rawTagName?.toLowerCase() === 'li')
      return `${items.map((li, i) => `${tag === 'ol' ? `${i + 1}.` : '-'} ${(li as import('node-html-parser').HTMLElement).childNodes.map(inline).join('').replace(/\s+/g, ' ').trim()}`).join('\n')}\n\n`
    }
    if (tag === 'blockquote') return `${text().split('\n').map(l => `> ${l}`).join('\n')}\n\n`
    if (tag === 'hr') return '---\n\n'
    if (tag === 'pre') return `\`\`\`\n${el.text}\n\`\`\`\n\n`
    if (tag === 'table') {
      const rows = el.querySelectorAll('tr').map(tr => tr.querySelectorAll('th,td').map(c => escapeMd(c.text.replace(/\s+/g, ' ').trim())))
      if (!rows.length) return ''
      const width = Math.max(...rows.map(r => r.length))
      const pad = (r: string[]) => `| ${Array.from({ length: width }, (_, i) => r[i] ?? '').join(' | ')} |`
      return `${[pad(rows[0]!), `| ${Array(width).fill('---').join(' | ')} |`, ...rows.slice(1).map(pad)].join('\n')}\n\n`
    }
    return el.childNodes.map(block).join('')
  }
  return root.childNodes.map(block).join('').replace(/\n{3,}/g, '\n\n').trim()
}
