// Builds an llms.txt file (https://llmstxt.org): a title, a one-paragraph summary, then sections of links.

export interface LlmsLink { title: string; url: string; note: string }
export interface LlmsSection { heading: string; links: LlmsLink[] }
export interface LlmsInput { name: string; summary: string; details: string; sections: LlmsSection[] }

export function buildLlmsTxt(i: LlmsInput): string {
  const out: string[] = [`# ${i.name.trim() || 'Your site name'}`]
  if (i.summary.trim()) out.push('', `> ${i.summary.trim().replace(/\s*\n\s*/g, ' ')}`)
  if (i.details.trim()) out.push('', i.details.trim())

  for (const s of i.sections) {
    const links = s.links.filter(l => l.title.trim() && l.url.trim())
    if (!s.heading.trim() || !links.length) continue
    out.push('', `## ${s.heading.trim()}`)
    for (const l of links) out.push(`- [${l.title.trim()}](${l.url.trim()})${l.note.trim() ? `: ${l.note.trim()}` : ''}`)
  }
  return out.join('\n') + '\n'
}
