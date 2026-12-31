import { queryCollection } from '@nuxt/content/server'
import { publishedEditorCards, translatedEditorPaths } from '../services/editor/articles'
import { sitemapXml } from '../../shared/utils/languageLinks'
import { learnCollectionName, learnProbeLanguage } from '../../shared/utils/learnGuides'

export default defineEventHandler(async (event) => {
  const site = publicSiteUrl(event)
  const files = await queryCollection(event, 'learn').select('path', 'updated').all()
  // Guides published from the admin area (Editor articles) are listed with the ones in content/learn.
  const made = (await publishedEditorCards(event)).filter(a => !files.some(f => f.path === a.path))
  const articles = [...files, ...made]

  // The guides that can be read in every language (content/learn/<language>/, see shared/utils/learnGuides.ts). A guide
  // is translated into every language or into none, so looking at one other language is enough.
  const probe = learnProbeLanguage()
  const [ownFiles, ownMade] = probe
    ? await Promise.all([queryCollection(event, learnCollectionName(probe) as 'learn').select('path').all().catch(() => []), translatedEditorPaths(event)])
    : [[], new Set<string>()]
  const translated = new Set([...ownFiles.map(f => f.path).filter(p => files.some(f => f.path === p)), ...ownMade])

  // Only articles carry a lastmod: it is the date in their frontmatter. Static pages have no reliable date, and a wrong one is worse than none.
  // The public pages are listed once per language that is switched on (shared/utils/uiLanguages.ts), each naming its
  // other language versions, and so is a guide that is translated; a guide that is not is listed once, in English.
  // How it is written out is in shared/utils/languageLinks.ts.
  const xml = sitemapXml(
    site,
    PUBLIC_PAGES.map(p => ({ path: p.path, priority: p.priority })),
    // The guides are about SEO: switched off with the rest (shared/utils/seoFeatures.ts).
    (seoPageClosed('/learn') ? [] : articles).map(a => ({ path: a.path, lastmod: a.updated, priority: 0.7, everyLanguage: translated.has(a.path) }))
  )

  setResponseHeaders(event, { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'public, max-age=300, s-maxage=3600' })
  return xml
})
