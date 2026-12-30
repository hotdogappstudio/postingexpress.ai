/**
 * Publish all benchmark study articles as Editor Learn guides.
 * HTTP/DB only — no OpenRouter.
 *
 *   node --env-file=.env scripts/publish-benchmark-studies.mjs
 *   node --env-file=.env scripts/publish-benchmark-studies.mjs --only multi-platform-ai-readiness
 */
import { createClient } from '@supabase/supabase-js'
import { existsSync, mkdtempSync, readFileSync, readdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { build } from 'esbuild'
import { pathToFileURL } from 'node:url'

const { NUXT_SUPABASE_URL: url, NUXT_SUPABASE_SERVICE_KEY: serviceKey } = process.env
if (!url || !serviceKey || serviceKey.includes('paste-')) {
  console.error('Set NUXT_SUPABASE_URL and NUXT_SUPABASE_SERVICE_KEY in .env first.')
  process.exit(1)
}

const ROOT = process.cwd()
const STUDIES = resolve(ROOT, 'research/benchmarks-2026/studies')
const only = (() => {
  const i = process.argv.indexOf('--only')
  return i >= 0 ? process.argv[i + 1] : null
})()

const META = {
  'multi-platform-ai-readiness': {
    title: 'Shopify vs WordPress vs Wix: which platforms look AI-search ready?',
    description: 'Pilot benchmark comparing Shopify, WordPress and Wix sites on OAI-SearchBot, GPTBot, llms.txt and homepage schema.',
    topic: 'ecommerce',
    keyword: 'Shopify WordPress Wix AI readiness',
    related: ['ai-crawlers-robots-txt', 'llms-txt-explained', 'schema-markup-guide', 'shopify-guide', 'wordpress-guide', 'wix-guide'],
    cta: { text: 'Check whether AI crawlers can read your site.', button: 'Open the free robots.txt checker', to: '/tools/robots-checker' }
  },
  'asia-ai-crawler-readiness': {
    title: 'AI crawler readiness across Asia Shopify markets',
    description: 'Pilot comparison of Hong Kong, Singapore, Malaysia, Philippines and India–tagged Shopify stores for AI crawler access, llms.txt and schema.',
    topic: 'ecommerce',
    keyword: 'Asia Shopify AI crawler readiness',
    related: ['asian-language-seo', 'ai-crawlers-robots-txt', 'shopify-guide', 'measure-ai-visibility'],
    cta: { text: 'See which AI crawlers your robots.txt allows.', button: 'Open the free robots.txt checker', to: '/tools/robots-checker' }
  },
  'gptbot-vs-oai-searchbot': {
    title: 'GPTBot vs OAI-SearchBot: how often sites confuse training and search',
    description: 'Original pilot measuring how often sites block GPTBot while allowing OAI-SearchBot — and the reverse.',
    topic: 'technical',
    keyword: 'GPTBot OAI-SearchBot robots.txt',
    related: ['ai-crawlers-robots-txt', 'llms-txt-explained', 'measure-ai-visibility'],
    cta: { text: 'See GPTBot and OAI-SearchBot verdicts for your domain.', button: 'Open the free robots.txt checker', to: '/tools/robots-checker' }
  },
  'llms-txt-quality-audit': {
    title: 'llms.txt quality audit: present is not the same as useful',
    description: 'Pilot classifying live /llms.txt files into Shopify agent instructions, brand maps, short boilerplate and other.',
    topic: 'technical',
    keyword: 'llms.txt quality audit',
    related: ['llms-txt-explained', 'ai-crawlers-robots-txt', 'schema-markup-guide'],
    cta: { text: 'Build a clearer llms.txt for your important pages.', button: 'Open the free llms.txt generator', to: '/tools/llms-txt-generator' }
  },
  'schema-readiness-by-vertical': {
    title: 'Homepage schema readiness by vertical',
    description: 'Pilot of beauty, fashion, electronics, food and B2B sites for Organization, Product, FAQ and HowTo schema on the homepage.',
    topic: 'technical',
    keyword: 'schema markup by industry',
    related: ['schema-markup-guide', 'eeat-explained', 'how-ai-assistants-choose-who-to-recommend'],
    cta: { text: 'Generate JSON-LD for your business type.', button: 'Open the free schema generator', to: '/tools/schema-generator' }
  },
  'publishers-vs-smb-ai-bots': {
    title: 'Who blocks AI crawlers more: publishers or SMB shops?',
    description: 'Pilot comparing news/publisher domains with Shopify, WordPress and Wix SMB sites on GPTBot, ClaudeBot, PerplexityBot and Google-Extended.',
    topic: 'technical',
    keyword: 'AI crawler blocks publishers vs SMB',
    related: ['ai-crawlers-robots-txt', 'which-sources-ai-cites', 'measure-ai-visibility'],
    cta: { text: 'Check your allow and block rules for AI crawlers.', button: 'Open the free robots.txt checker', to: '/tools/robots-checker' }
  },
  'sitemap-robots-coherence': {
    title: 'robots.txt and sitemap.xml coherence on SMB sites',
    description: 'Pilot measuring whether SMB sites declare a sitemap in robots.txt and whether that sitemap URL actually responds.',
    topic: 'technical',
    keyword: 'robots.txt sitemap coherence',
    related: ['ai-crawlers-robots-txt', 'google-search-console-setup', 'what-is-seo'],
    cta: { text: 'See what your robots.txt declares for crawlers and sitemaps.', button: 'Open the free robots.txt checker', to: '/tools/robots-checker' }
  },
  'faq-howto-schema-adoption': {
    title: 'FAQ and HowTo schema adoption on WordPress and Shopify blogs',
    description: 'Pilot checking homepage and discoverable blog URLs for FAQPage, HowTo and Article structured data.',
    topic: 'content',
    keyword: 'FAQ HowTo schema blogs',
    related: ['schema-markup-guide', 'query-fan-out-ai-overviews', 'how-ai-assistants-choose-who-to-recommend'],
    cta: { text: 'Add FAQ or HowTo JSON-LD where it fits your pages.', button: 'Open the free schema generator', to: '/tools/schema-generator' }
  },
  'asia-language-mismatch': {
    title: 'Language signals vs Asia market tags on Shopify stores',
    description: 'Pilot of html lang and hreflang on Hong Kong, Singapore, Malaysia, Philippines and India–tagged stores.',
    topic: 'content',
    keyword: 'Asia multilingual SEO html lang',
    related: ['asian-language-seo', 'seo-vs-geo', 'what-is-seo'],
    cta: { text: 'Start with a free check of how search and AI see your site.', button: 'Check my website free', to: '/scan' }
  },
  'ai-bot-block-templates': {
    title: 'Do AI bot blocks look like copy-paste security templates?',
    description: 'Among sites that block at least one AI crawler, how often rules cluster like template packs (named bot lists, GPTBot + Google-Extended together).',
    topic: 'technical',
    keyword: 'AI bot block robots.txt templates',
    related: ['ai-crawlers-robots-txt', 'llms-txt-explained', 'measure-ai-visibility'],
    cta: { text: 'See whether a template is blocking ChatGPT search or only training.', button: 'Open the free robots.txt checker', to: '/tools/robots-checker' }
  }
}

const bundleOut = join(mkdtempSync(join(tmpdir(), 'editor-')), 'editor.mjs')
await build({
  stdin: {
    contents: "export { checkGuide, guideOutline, readMinutesFor } from './shared/utils/editor.ts'",
    resolveDir: ROOT,
    loader: 'ts'
  },
  bundle: true, format: 'esm', platform: 'node', outfile: bundleOut, logLevel: 'error'
})
const { checkGuide, guideOutline, readMinutesFor } = await import(pathToFileURL(bundleOut).href)
const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } })

const { data: published, error: liveError } = await admin.from('editor_articles').select('slug').eq('status', 'published')
if (liveError) throw liveError
const live = new Set((published || []).map(r => r.slug))

const slugs = readdirSync(STUDIES).filter(name => {
  if (only && name !== only) return false
  return existsSync(join(STUDIES, name, 'article.md')) && existsSync(join(STUDIES, name, 'meta.json'))
})

if (!slugs.length) {
  console.error('No studies with article.md + meta.json found.')
  process.exit(1)
}

const day = new Date().toISOString().slice(0, 10)

for (const slug of slugs) {
  const metaPath = join(STUDIES, slug, 'meta.json')
  const bodyRaw = readFileSync(join(STUDIES, slug, 'article.md'), 'utf8')
  const studyMeta = JSON.parse(readFileSync(metaPath, 'utf8'))
  const defaults = META[slug] || {}
  const title = studyMeta.title || defaults.title
  const description = studyMeta.description || defaults.description
  const takeaways = studyMeta.takeaways
  const faq = studyMeta.faq
  const related = studyMeta.related || defaults.related || []
  const cta = studyMeta.cta || defaults.cta
  for (const s of related) live.add(s)

  const checked = checkGuide(bodyRaw, live)
  if (checked.problems.length) {
    console.error(`Guide ${slug} failed checks:`)
    for (const p of checked.problems) console.error(' -', p)
    process.exitCode = 1
    continue
  }

  const row = {
    slug,
    origin: 'admin',
    status: 'published',
    title,
    description,
    level: studyMeta.level || 'intermediate',
    topic: studyMeta.topic || defaults.topic || 'technical',
    keyword: studyMeta.keyword || defaults.keyword || slug,
    brief: studyMeta.brief || description,
    read_minutes: readMinutesFor(checked.body),
    takeaways,
    faq,
    cta,
    related,
    outline: guideOutline(checked.body),
    body: checked.body,
    error: null,
    cost_usd: 0,
    published_on: day,
    updated_on: day,
    updated_at: new Date().toISOString()
  }

  const { data: existing, error: findError } = await admin.from('editor_articles').select('id, status').eq('slug', slug).maybeSingle()
  if (findError) throw findError
  if (existing?.id) {
    const { error } = await admin.from('editor_articles').update(row).eq('id', existing.id)
    if (error) throw error
    console.log(`Updated /learn/${slug} (${existing.id})`)
  } else {
    const { data, error } = await admin.from('editor_articles').insert(row).select('id, slug').single()
    if (error) throw error
    console.log(`Published /learn/${data.slug} (${data.id})`)
  }
  live.add(slug)
}

console.log(`Done. ${slugs.length} study guide(s).`)
