/**
 * Derive frozen summary.json (+ sample CSVs) for each of the 10 benchmark studies
 * from research/benchmarks-2026/pool/results.jsonl
 *
 *   node scripts/summarize-studies.mjs
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'

const ROOT = process.cwd()
const POOL = resolve(ROOT, 'research/benchmarks-2026/pool')
const STUDIES = resolve(ROOT, 'research/benchmarks-2026/studies')
const resultsPath = join(POOL, 'results.jsonl')

if (!existsSync(resultsPath)) {
  console.error('Missing pool results. Run scripts/benchmark-studies.mjs first.')
  process.exit(1)
}

const results = readFileSync(resultsPath, 'utf8').split(/\r?\n/).filter(Boolean).map(l => {
  try { return JSON.parse(l) } catch { return null }
}).filter(Boolean)

const live = results.filter(r => r.ok && r.fullCheck !== false)
const pct = (n, d) => (d ? Math.round((n / d) * 1000) / 10 : 0)
const take = (arr, n) => arr.slice(0, n)
const byPlatform = (name) => live.filter(r => {
  if (name === 'Shopify') return r.shopify || r.platform === 'Shopify'
  if (name === 'WordPress') return r.wordpress || r.platform === 'WordPress' || r.platform === 'WooCommerce'
  if (name === 'Wix') return r.wix || r.platform === 'Wix'
  return r.platform === name
})

// Markets with public StoreDetector country lists in this crawl.
const ASIA = ['Hong Kong', 'Singapore', 'Malaysia', 'Philippines', 'India']
const VERTICALS = ['beauty', 'fashion', 'electronics', 'food', 'b2b']
const day = new Date().toISOString()

function metric(count, n) {
  return { count, pct: pct(count, n) }
}

function writeStudy(slug, payload) {
  const dir = join(STUDIES, slug)
  mkdirSync(dir, { recursive: true })
  writeFileSync(join(dir, 'summary.json'), JSON.stringify(payload, null, 2) + '\n')
  if (payload.sampleDomains?.length) {
    writeFileSync(join(dir, 'sample-domains.txt'), payload.sampleDomains.join('\n') + '\n')
  }
  console.log(`${slug}: n=${payload.sampleSize ?? payload.n ?? '?'} → ${dir}`)
}

// ---------- 1 Multi-platform ----------
{
  const shopify = take(byPlatform('Shopify'), 100)
  const wp = take(byPlatform('WordPress'), 50)
  const wix = take(byPlatform('Wix'), 50)
  const groups = { Shopify: shopify, WordPress: wp, Wix: wix }
  const byGroup = {}
  for (const [name, sample] of Object.entries(groups)) {
    const n = sample.length
    byGroup[name] = {
      n,
      oaiSearchBotBlocked: metric(sample.filter(r => r.bots?.['OAI-SearchBot'] === false).length, n),
      gptBotBlocked: metric(sample.filter(r => r.bots?.GPTBot === false).length, n),
      missingLlmsTxt: metric(sample.filter(r => !r.llmsTxt).length, n),
      noSchema: metric(sample.filter(r => !r.schema).length, n)
    }
  }
  writeStudy('multi-platform-ai-readiness', {
    slug: 'multi-platform-ai-readiness',
    title: 'Multi-platform AI readiness: Shopify vs WordPress vs Wix',
    generatedAt: day,
    definitions: {
      sample: 'First N platform-confirmed live sites from the shared crawl pool (Shopify 100, WordPress/Wix up to 50 each).'
    },
    byGroup,
    sampleSize: shopify.length + wp.length + wix.length,
    sampleDomains: [...shopify, ...wp, ...wix].map(r => r.domain)
  })
}

// ---------- 2 Asia markets ----------
{
  const markets = {}
  const domains = []
  for (const tag of ASIA) {
    const sample = take(live.filter(r => r.region_tag === tag && (r.shopify || r.frame === 'shopify' || r.platform === 'Shopify')), tag === 'Hong Kong' ? 100 : 50)
    const n = sample.length
    markets[tag] = {
      n,
      oaiSearchBotBlocked: metric(sample.filter(r => r.bots?.['OAI-SearchBot'] === false).length, n),
      gptBotBlocked: metric(sample.filter(r => r.bots?.GPTBot === false).length, n),
      claudeBotBlocked: metric(sample.filter(r => r.bots?.ClaudeBot === false).length, n),
      perplexityBotBlocked: metric(sample.filter(r => r.bots?.PerplexityBot === false).length, n),
      missingLlmsTxt: metric(sample.filter(r => !r.llmsTxt).length, n),
      noSchema: metric(sample.filter(r => !r.schema).length, n)
    }
    domains.push(...sample.map(r => r.domain))
  }
  writeStudy('asia-ai-crawler-readiness', {
    slug: 'asia-ai-crawler-readiness',
    title: 'Asia AI crawler readiness: HK, SG, MY, TW, KR',
    generatedAt: day,
    markets,
    sampleSize: domains.length,
    sampleDomains: domains
  })
}

// ---------- 3 GPTBot vs OAI-SearchBot ----------
{
  const sample = take(live, 500)
  const n = sample.length
  writeStudy('gptbot-vs-oai-searchbot', {
    slug: 'gptbot-vs-oai-searchbot',
    title: 'GPTBot vs OAI-SearchBot: do sites confuse training and search?',
    generatedAt: day,
    sampleSize: n,
    metrics: {
      gptBotBlocked: metric(sample.filter(r => r.bots?.GPTBot === false).length, n),
      oaiSearchBotBlocked: metric(sample.filter(r => r.bots?.['OAI-SearchBot'] === false).length, n),
      chatGptUserBlocked: metric(sample.filter(r => r.bots?.['ChatGPT-User'] === false).length, n),
      gptBlocksSearchAllows: metric(sample.filter(r => r.gptBlocksSearchAllows).length, n),
      searchBlocksGptAllows: metric(sample.filter(r => r.searchBlocksGptAllows).length, n),
      bothBlocked: metric(sample.filter(r => r.bots?.GPTBot === false && r.bots?.['OAI-SearchBot'] === false).length, n),
      bothAllowed: metric(sample.filter(r => r.bots?.GPTBot !== false && r.bots?.['OAI-SearchBot'] !== false).length, n)
    },
    sampleDomains: sample.map(r => r.domain)
  })
}

// ---------- 4 llms.txt quality ----------
{
  const withLlms = live.filter(r => r.llmsTxt)
  const sample = take(withLlms, 200)
  const n = sample.length
  const classes = {}
  for (const c of ['shopify-agent', 'brand-map', 'short-boilerplate', 'other']) {
    classes[c] = metric(sample.filter(r => r.llmsClass === c).length, n)
  }
  const missingPool = live.filter(r => !r.llmsTxt)
  writeStudy('llms-txt-quality-audit', {
    slug: 'llms-txt-quality-audit',
    title: 'llms.txt quality audit: present is not the same as useful',
    generatedAt: day,
    sampleSize: n,
    poolLive: live.length,
    missingInPool: metric(missingPool.length, live.length),
    classes,
    sampleDomains: sample.map(r => r.domain)
  })
}

// ---------- 5 Schema by vertical ----------
{
  const byVertical = {}
  const domains = []
  for (const v of VERTICALS) {
    const sample = take(live.filter(r => (r.vertical || '').toLowerCase() === v), 50)
    const n = sample.length
    byVertical[v] = {
      n,
      noSchema: metric(sample.filter(r => !r.schema).length, n),
      hasOrganization: metric(sample.filter(r => (r.schemaTypes || []).some(t => /Organization|LocalBusiness/i.test(t))).length, n),
      hasProduct: metric(sample.filter(r => r.hasProductHome || (r.schemaTypes || []).some(t => /Product/i.test(t))).length, n),
      hasFaq: metric(sample.filter(r => r.hasFaqHome).length, n),
      hasHowTo: metric(sample.filter(r => r.hasHowToHome).length, n)
    }
    domains.push(...sample.map(r => r.domain))
  }
  writeStudy('schema-readiness-by-vertical', {
    slug: 'schema-readiness-by-vertical',
    title: 'Homepage schema readiness by vertical',
    generatedAt: day,
    byVertical,
    sampleSize: domains.length,
    sampleDomains: domains
  })
}

// ---------- 6 Publishers vs SMB ----------
{
  const pubs = take(live.filter(r => r.frame === 'publisher'), 100)
  const smb = take(live.filter(r => r.shopify || r.wordpress || r.wix || ['shopify', 'wordpress', 'wix'].includes(r.frame)), 100)
  const summarizeBots = (sample) => {
    const n = sample.length
    const bot = (token) => metric(sample.filter(r => r.bots?.[token] === false).length, n)
    return {
      n,
      GPTBot: bot('GPTBot'),
      'OAI-SearchBot': bot('OAI-SearchBot'),
      ClaudeBot: bot('ClaudeBot'),
      PerplexityBot: bot('PerplexityBot'),
      'Google-Extended': bot('Google-Extended'),
      CCBot: bot('CCBot'),
      blocksAnyAi: metric(sample.filter(r => r.blocksAnyAi).length, n)
    }
  }
  writeStudy('publishers-vs-smb-ai-bots', {
    slug: 'publishers-vs-smb-ai-bots',
    title: 'AI crawler blocks: publishers vs SMB shops',
    generatedAt: day,
    publishers: summarizeBots(pubs),
    smb: summarizeBots(smb),
    sampleSize: pubs.length + smb.length,
    sampleDomains: [...pubs, ...smb].map(r => r.domain)
  })
}

// ---------- 7 Sitemap coherence ----------
{
  const sample = take(live.filter(r => r.shopify || r.wordpress || r.wix || r.frame === 'shopify' || r.frame === 'wordpress' || r.frame === 'wix'), 300)
  const n = sample.length
  writeStudy('sitemap-robots-coherence', {
    slug: 'sitemap-robots-coherence',
    title: 'robots.txt and sitemap.xml coherence on SMB sites',
    generatedAt: day,
    sampleSize: n,
    metrics: {
      missingRobotsTxt: metric(sample.filter(r => !r.robotsTxt).length, n),
      sitemapDeclared: metric(sample.filter(r => r.sitemapDeclared).length, n),
      sitemapOk: metric(sample.filter(r => r.sitemapOk).length, n),
      declaredButBroken: metric(sample.filter(r => r.sitemapDeclared && !r.sitemapOk).length, n),
      robotsWithoutSitemap: metric(sample.filter(r => r.robotsTxt && !r.sitemapDeclared).length, n)
    },
    sampleDomains: sample.map(r => r.domain)
  })
}

// ---------- 8 FAQ/HowTo schema ----------
{
  const wp = take(byPlatform('WordPress'), 150)
  const shopify = take(byPlatform('Shopify'), 150)
  const summarize = (sample, label) => {
    const n = sample.length
    const withBlog = sample.filter(r => r.blog)
    return {
      label,
      n,
      blogFound: metric(withBlog.length, n),
      faqOnHome: metric(sample.filter(r => r.hasFaqHome).length, n),
      howToOnHome: metric(sample.filter(r => r.hasHowToHome).length, n),
      faqOnBlog: metric(withBlog.filter(r => r.blog?.hasFaq).length, n),
      howToOnBlog: metric(withBlog.filter(r => r.blog?.hasHowTo).length, n),
      articleOnBlog: metric(withBlog.filter(r => r.blog?.hasArticle).length, n)
    }
  }
  writeStudy('faq-howto-schema-adoption', {
    slug: 'faq-howto-schema-adoption',
    title: 'FAQ and HowTo schema adoption on blogs',
    generatedAt: day,
    wordpress: summarize(wp, 'WordPress'),
    shopify: summarize(shopify, 'Shopify'),
    sampleSize: wp.length + shopify.length,
    sampleDomains: [...wp, ...shopify].map(r => r.domain)
  })
}

// ---------- 9 Language mismatch ----------
{
  const markets = {}
  const domains = []
  const expectedLang = {
    'Hong Kong': ['zh', 'zh-hk', 'zh-hant', 'en'],
    Singapore: ['en', 'zh', 'ms', 'ta'],
    Malaysia: ['ms', 'en', 'zh'],
    Philippines: ['en', 'tl', 'fil'],
    India: ['en', 'hi', 'ta', 'te', 'bn', 'mr', 'gu', 'kn', 'ml']
  }
  for (const tag of ASIA) {
    const sample = take(live.filter(r => r.region_tag === tag), tag === 'Hong Kong' ? 100 : 50)
    const n = sample.length
    const expect = expectedLang[tag] || ['en']
    const mismatch = sample.filter(r => {
      const lang = (r.htmlLang || '').toLowerCase()
      if (!lang) return true
      return !expect.some(e => lang === e || lang.startsWith(e + '-') || (e === 'zh' && lang.startsWith('zh')))
    })
    markets[tag] = {
      n,
      missingHtmlLang: metric(sample.filter(r => !r.htmlLang).length, n),
      hasHreflang: metric(sample.filter(r => r.hreflang).length, n),
      langMismatchVsMarket: metric(mismatch.length, n),
      englishOnlyLang: metric(sample.filter(r => /^en\b/i.test(r.htmlLang || '')).length, n)
    }
    domains.push(...sample.map(r => r.domain))
  }
  writeStudy('asia-language-mismatch', {
    slug: 'asia-language-mismatch',
    title: 'Brand language signals vs Asia market tags',
    generatedAt: day,
    markets,
    sampleSize: domains.length,
    sampleDomains: domains,
    note: 'Market tags come from directory/country lists, not proof the merchant sells only locally. Mismatch means html lang is empty or outside the expected set for that market tag.'
  })
}

// ---------- 10 CDN/template blocks ----------
{
  const blockers = live.filter(r => r.blocksAnyAi)
  const sample = take(blockers, 200)
  const n = sample.length
  writeStudy('ai-bot-block-templates', {
    slug: 'ai-bot-block-templates',
    title: 'Default-block templates: how AI bot blocks cluster',
    generatedAt: day,
    poolLive: live.length,
    blockersInPool: blockers.length,
    sampleSize: n,
    metrics: {
      looksTemplate: metric(sample.filter(r => r.template?.looksTemplate).length, n),
      coBlockGptAndGoogleExtended: metric(sample.filter(r => r.template?.coBlockGptAndGoogleExtended).length, n),
      multiTrainingBlocks: metric(sample.filter(r => r.template?.multiTrainingBlocks).length, n),
      namedAiRules4plus: metric(sample.filter(r => (r.template?.namedAiRules || 0) >= 4).length, n),
      blocksOaiSearchBot: metric(sample.filter(r => r.bots?.['OAI-SearchBot'] === false).length, n),
      blocksGptOnlyKeepsSearch: metric(sample.filter(r => r.gptBlocksSearchAllows).length, n)
    },
    sampleDomains: sample.map(r => r.domain)
  })
}

writeFileSync(join(POOL, 'live-count.json'), JSON.stringify({
  generatedAt: day,
  results: results.length,
  live: live.length,
  shopify: byPlatform('Shopify').length,
  wordpress: byPlatform('WordPress').length,
  wix: byPlatform('Wix').length,
  publisher: live.filter(r => r.frame === 'publisher').length
}, null, 2) + '\n')

console.log(`\nLive OK in pool: ${live.length}`)
