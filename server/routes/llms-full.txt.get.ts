import { queryCollection } from '@nuxt/content/server'
import { publishedEditorSummaries } from '../services/editor/articles'

// Longer version of llms.txt: for every guide, its summary, key takeaways and FAQ in plain text.
export default defineEventHandler(async (event) => {
  // It holds nothing but the SEO guides, which are switched off (shared/utils/seoFeatures.ts).
  if (seoPageClosed('/learn')) throw createError({ statusCode: 404 })
  const site = publicSiteUrl(event)
  const files = await queryCollection(event, 'learn').all()
  // Guides published from the admin area (Editor articles) are listed with the ones in content/learn.
  const made = (await publishedEditorSummaries(event)).filter(a => !files.some(f => f.path === a.path))
  const articles = [...files, ...made]

  const blocks = articles.map((a) => {
    const faq = (a.faq ?? []).map(f => `Q: ${f.q}\nA: ${f.a}`).join('\n\n')
    return `## ${a.title}\nURL: ${site}${a.path}\nLevel: ${a.level} | Last updated: ${a.updated}\n\n${a.description ?? ''}\n\nKey takeaways:\n${a.takeaways.map(t => `- ${t}`).join('\n')}${faq ? `\n\nFAQ:\n${faq}` : ''}`
  })

  const body = `# PostingExpress.ai: guides on SEO and GEO (full summaries)\n\nSource: ${site}/learn\n\n${blocks.join('\n\n---\n\n')}\n`
  setResponseHeaders(event, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'public, max-age=300, s-maxage=3600' })
  return body
})
