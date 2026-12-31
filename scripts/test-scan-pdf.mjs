// Builds a scan-report PDF from a small stand-in report and checks the bytes look like a real PDF
// with our footer. Also builds one PDF per UI language that needs a Noto font, plus Latin ones on Helvetica.
// No database, no auth. Run: npm run test:scan-pdf
import { build } from 'esbuild'
import { pathToFileURL } from 'node:url'
import { existsSync, mkdirSync, unlinkSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import assert from 'node:assert/strict'

const root = process.cwd()
// Keep the bundle under the project so `import 'pdfkit'` resolves to node_modules.
const cache = join(root, 'node_modules', '.cache')
mkdirSync(cache, { recursive: true })
const out = join(cache, 'scan-pdf-test.mjs')
await build({
  stdin: { contents: "export * from './server/services/scan/pdf.ts'\nexport { PDF_FONT_LANGUAGES, pdfFontFileFor } from './server/services/scan/pdfFonts.ts'\nexport { readInternalLink, internalLinksExample } from './shared/utils/reportSections.ts'\nexport { lockView } from './server/services/scan/lock.ts'\nexport { visibleCount } from './shared/utils/lock.ts'", resolveDir: root, loader: 'ts' },
  bundle: true,
  format: 'esm',
  platform: 'node',
  outfile: out,
  logLevel: 'error',
  // pdfFonts loads Nitro storage only on Vercel; locally it reads server/assets/fonts from disk.
  external: ['pdfkit', 'nitropack', 'nitropack/runtime', 'nitropack/*'],
  alias: { '~~': root }
})
const mod = await import(`${pathToFileURL(out).href}?t=${Date.now()}`)
const { buildScanPdf, scanPdfFilename, PDF_FONT_LANGUAGES, pdfFontFileFor, readInternalLink, internalLinksExample, lockView, visibleCount } = mod
try { unlinkSync(out) } catch { /* ignore */ }
// lock.ts gets this from Nuxt's auto-imports.
globalThis.visibleCount = visibleCount

const say = (english, values) => {
  if (!values) return english
  return english.replace(/\{(\w+)\}/g, (whole, name) => (name in values ? String(values[name]) : whole))
}

const check = (id, name, score = 8, status = 'good') => ({
  id, name, checks: name, icon: 'check', score, status, detail: `${name} looks fine.`
})

const report = {
  level: 'full',
  host: 'example.com',
  brand: 'Example',
  facts: {
    https: true,
    httpToHttps: true,
    robotsTxt: true,
    aiBots: [{ bot: 'GPTBot', allowed: true }],
    sitemap: { found: true, urls: 12 },
    llmsTxt: false,
    brokenLinks: [],
    checkedLinks: 40,
    lang: 'en',
    platform: 'WordPress',
    market: { country: 'HK', language: 'en', confirmed: true }
  },
  checks: {
    seo: [check('title', 'Title tag'), check('https', 'HTTPS')],
    geo: [check('schema', 'Schema markup', 5, 'fair')]
  },
  performance: [{
    url: 'https://example.com/',
    strategy: 'mobile',
    performance: 72,
    accessibility: 90,
    bestPractices: 88,
    seo: 95,
    lcpMs: 2100,
    cls: 0.05,
    tbtMs: 120,
    fcpMs: 900,
    speedIndexMs: 1800,
    opportunities: [{ title: 'Compress images', savingsMs: 400 }]
  }],
  keywords: { available: true, ranked: [{ keyword: 'example shop', volume: 100, difficulty: 20, intent: 'commercial', rank: 8, url: '/' }], ideas: [] },
  backlinks: { available: false, reason: 'Not measured in this fixture.', backlinks: null, referringDomains: null, rank: null, brokenBacklinks: null, nofollowShare: null, anchors: [], topDomains: [] },
  visibility: null,
  analysis: {
    summary: 'Example.com is in fair shape. Fix titles first.',
    topFixes: [{
      title: 'Improve the homepage title',
      why: 'Searchers need a clearer promise.',
      how: 'Rewrite the title to name the product and city.',
      impact: 'high',
      effort: 'easy',
      area: 'seo'
    }],
    seo: null,
    geo: null
  },
  platforms: [{
    name: 'ChatGPT',
    owner: 'OpenAI',
    engine: 'chatgpt',
    sources: 'Live web search plus what it learned in training',
    crawlers: ['GPTBot'],
    fees: 'Free plan, paid plans for more use',
    tip: 'Allow OAI-SearchBot so ChatGPT search can read and cite your pages.'
  }],
  lockedEngines: [],
  lockedQuestions: 0,
  notices: []
}

const scan = {
  id: '00000000-0000-4000-8000-000000000001',
  domain: 'example.com',
  level: 'full',
  locked: false,
  status: 'done',
  queuePosition: null,
  progress: 100,
  stage: null,
  live: null,
  scores: { seo: 78, geo: 64, issues: 9, pagesCrawled: 12, aiMeasured: false },
  report,
  error: null,
  createdAt: '2026-12-15T10:00:00.000Z',
  finishedAt: '2026-12-15T10:05:00.000Z',
  pages: [{ url: 'https://example.com/', status: 200, depth: 0, title: 'Example', description: 'Hi', h1: 1, words: 400, imagesMissingAlt: 0, internalLinks: 8 }],
  mentions: []
}

assert.equal(scanPdfFilename(scan), 'PostingExpress-example.com-full-2026-12-15.pdf')

/** pdfkit stores body text as hex `<48656c6c6f>` fragments; glue them for asserts. */
function pdfText(buf) {
  let out = ''
  for (const m of buf.toString('latin1').matchAll(/<([0-9a-fA-F]+)>/g)) {
    if (m[1].length % 2) continue
    out += Buffer.from(m[1], 'hex').toString('latin1')
  }
  return out
}

const pdf = await buildScanPdf(scan, { say, locale: 'en-GB', language: 'en', compress: false })
assert.ok(Buffer.isBuffer(pdf))
assert.ok(pdf.length > 2000, `PDF too small (${pdf.length})`)
assert.equal(pdf.subarray(0, 5).toString('utf8'), '%PDF-')
const text = pdfText(pdf)
assert.ok(text.includes('PostingExpress.ai') || pdf.toString('latin1').includes('PostingExpress'), 'brand name should appear')
assert.ok(text.includes('Full analysis'), 'scan type should appear')
assert.ok(text.includes('This report is generated by PostingExpress.ai'), 'footer should appear')
assert.ok(text.includes('Improve the homepage title'), 'top fix should appear')
assert.ok(text.includes('example.com'), 'domain should appear')
// Footer stamping must not add blank pages (a past bug tripled page count via LineWrapper).
function pdfPageCount(buf) {
  return (buf.toString('latin1').match(/\/Type\s*\/Page\b/g) || []).length
}
const pages = pdfPageCount(pdf)
assert.ok(pages >= 1 && pages <= 8, `fixture PDF should be a few pages, not tripled blanks (got ${pages})`)
assert.ok(text.includes(`1 / ${pages}`) || text.includes(`1/${pages}`), `page label should match page count (${pages})`)

// The five parts, in the order of the report page: the facts, the three levels, the reference.
const order = ['How Google and AI see your website', 'Level 1: Fix today from your WordPress dashboard', 'Level 2: Needs a code change', 'Level 3: Keep working on it', 'Mainstream AI platforms']
const at = order.map(part => text.indexOf(part))
assert.ok(at.every(i => i >= 0), `every part has its heading (${at.join(', ')})`)
assert.deepEqual(at, [...at].sort((a, b) => a - b), 'the parts come in the order of the report page')
// Level 1 holds the fix with its text to paste and the clicks for the platform the scan found.
const between = (from, to) => text.slice(text.indexOf(from), text.indexOf(to))
const level1 = between('Level 1: Fix today', 'Level 2: Needs a code change')
for (const part of ['Add an llms.txt file (optional)', 'about 10 minutes', '# Example', 'Where to paste this on WordPress / WooCommerce', 'Some SEO plugins, such as Yoast, can create llms.txt for you.']) {
  assert.ok(level1.includes(part), `Level 1 should say "${part}"`)
}
// The first part holds only what we measured: no list of fixes, and none of Google's speed suggestions.
const facts = between('How Google and AI see your website', 'Level 1: Fix today')
assert.ok(facts.includes('Website performance') && facts.includes('Main content (LCP)'), 'the speed numbers are facts')
for (const advice of ['What to fix first', 'Start here', 'Improve the homepage title', 'Compress images']) {
  assert.ok(!facts.includes(advice), `the facts should not say "${advice}"`)
}
// A missing llms.txt is an optional extra, not a fault. And structured data says it counts half, but only on a report
// scored by the rules that count it half (SCORE_RULES 2): this scan's scores carry no number, so they are the older rules.
assert.ok(facts.includes('No llms.txt (an optional extra)'), 'llms.txt is named as optional')
assert.ok(!facts.includes('Counts half towards your score.'), 'a report scored by the older rules does not say a check counts half')
const weighedText = pdfText(await buildScanPdf({ ...scan, scores: { ...scan.scores, rules: 2 } }, { say, locale: 'en-GB', language: 'en', compress: false }))
assert.equal(weighedText.split('Counts half towards your score.').length - 1, 1, 'one check counts half: structured data')
assert.ok(weighedText.indexOf('Counts half towards your score.') > weighedText.indexOf('Schema markup'), 'and the line is under that check')
// What Google's speed test suggests is Level 2, under the warning, with the rest of what changes the code.
const level2 = between('Level 2: Needs a code change', 'Level 3: Keep working on it')
const speed = ['Read this before you change any code', 'Make your pages load faster', 'What Google\'s speed test suggests', 'Phone', 'Compress images']
const speedAt = speed.map(part => level2.indexOf(part))
assert.ok(speedAt.every(i => i >= 0), `Level 2 prints Google's speed suggestions (${speedAt.join(', ')})`)
assert.deepEqual(speedAt, [...speedAt].sort((a, b) => a - b), 'the warning comes before the speed suggestions')
// A top fix the analysis gave no level (a report from before the levels) opens Level 3, once, with a line that says why.
assert.equal(text.split('Improve the homepage title').length - 1, 1)
const level3Old = text.slice(text.indexOf('Level 3: Keep working on it'))
const oldTop = ['Start here', 'made before fixes were sorted into levels', 'Improve the homepage title', 'Priority 1 of 1']
const oldAt = oldTop.map(part => level3Old.indexOf(part))
assert.ok(oldAt.every(i => i >= 0), `an unsorted top fix is listed in Level 3 (${oldAt.join(', ')})`)
assert.deepEqual(oldAt, [...oldAt].sort((a, b) => a - b))
assert.ok(!text.includes('Not possible on'), 'nothing the platform refuses, so no such heading')
// With nothing for Level 2 at all there is no warning to read. Without the written analysis the empty level does
// not say "nice work": a full scan would write the fixes.
const noSpeed = { ...scan, report: { ...report, performance: report.performance.map(p => ({ ...p, opportunities: [] })) } }
const noSpeedText = pdfText(await buildScanPdf(noSpeed, { say, locale: 'en-GB', language: 'en', compress: false }))
const emptyLevel2 = noSpeedText.slice(noSpeedText.indexOf('Level 2: Needs a code change'), noSpeedText.indexOf('Level 3: Keep working on it'))
assert.ok(emptyLevel2.includes('A full scan writes these fixes.') && !emptyLevel2.includes('Nice work'))
assert.ok(!noSpeedText.includes('Read this before you change any code'), 'no code, no warning')

// "Internal links to add": the lines the analysis wrote say which link, not how to read them or what to do. The
// PDF says both above the list, as the report page does.
const seoPart = {
  summary: '', topFixes: [], technicalIssues: [], siteSettings: [], siteStructure: [],
  architecture: { suggestions: [], internalLinking: ['/ → /pricing — “See our plans”', '/ → /hong-kong (new) — “Garden tools in Hong Kong”'] },
  performance: { summary: '', actions: [] }, keywords: [], contentIntent: [],
  contentGuidelines: { tone: '', wordCount: '', structure: [], mustInclude: [] },
  contentEnhancements: [], metaTags: [], headerTags: [], imageAlt: []
}
const linksText = pdfText(await buildScanPdf({ ...scan, report: { ...report, analysis: { ...report.analysis, seo: seoPart } } }, { say, locale: 'en-GB', language: 'en', compress: false }))
const linksPart = linksText.slice(linksText.indexOf('Internal links to add'))
const linksOrder = ['Each line reads: the page the link goes on', 'What to do with each line:', '1. Open the page before the arrow in your website builder.', '4. Save and publish the page.', 'is new, that page does not exist yet', 'Example, with the first line below: open the page / and make the words', 'a link to /pricing.', '/ -> /pricing']
const linksAt = linksOrder.map(part => linksPart.indexOf(part))
assert.ok(linksAt.every(i => i >= 0), `the internal links say how to read a line and what to do (${linksAt.join(', ')})`)
assert.deepEqual(linksAt, [...linksAt].sort((a, b) => a - b), 'and they say it before the list')
assert.ok(!text.includes('Each line reads'), 'no internal links, no instructions')
// The example is the report's own first line. A line written another way gets a made-up example instead.
assert.deepEqual(readInternalLink('/ → /hong-kong/ai-seo-tools (new) — “AI SEO tools for Hong Kong small businesses”'), { from: '/', to: '/hong-kong/ai-seo-tools', words: 'AI SEO tools for Hong Kong small businesses' })
assert.deepEqual(readInternalLink('/zh-tw → /zh-tw/how-it-works — “了解 PostingExpress.ai 如何運作”'), { from: '/zh-tw', to: '/zh-tw/how-it-works', words: '了解 PostingExpress.ai 如何運作' })
assert.deepEqual(readInternalLink('/pricing -> /faq: "Questions about plans"'), { from: '/pricing', to: '/faq', words: 'Questions about plans' })
assert.equal(readInternalLink('Link the pricing page from the home page.'), null)
assert.equal(readInternalLink('/ → /free-check'), null, 'the dash in an address is not the dash before the words')
assert.match(internalLinksExample(['Link the pricing page from the home page.']), /^Example: the line \/ → \/pricing/)
assert.match(internalLinksExample([]), /^Example: the line/)
// Helvetica has no arrow (it printed "!’"), so the English PDF prints "->" in our sentence and in the lines.
assert.ok(linksPart.includes('goes on -> the page it points to') && linksPart.includes('/ -> /pricing'), linksPart.slice(0, 700))

// A report with code to paste: the PDF prints the code, with the warning and the way back right above it.
const geo = {
  foundation: ['Fix the titles first.'], contentStructure: ['Use question headings.'],
  schemaMarkup: [{ type: 'Organization', page: '/', why: 'It tells AI who you are.' }],
  faqs: [{ question: 'Do you deliver?', answer: 'Yes, across Hong Kong.' }],
  comparisonTable: { title: 'Tools compared', columns: ['Tool', 'Price'], rows: [['Spade', 'HK$120']] },
  localKeywords: [{ keyword: 'garden tools hong kong', language: 'en', note: '' }],
  visibility: { summary: 'AI assistants were not asked.', actions: ['Get listed on local directories.'] }
}
// Top fixes the analysis gave a level open that level ("Start here"), each with its place in the scan's order.
const advice = (title, where) => ({ ...report.analysis.topFixes[0], title, where })
const topFixes = [advice('Shorten the homepage title', 'dashboard'), advice('Move the scripts to the footer', 'code'), advice('Earn links from local news sites', 'ongoing')]
const withCode = { ...scan, report: { ...report, analysis: { ...report.analysis, topFixes, geo } } }
const codeText = pdfText(await buildScanPdf(withCode, { say, locale: 'en-GB', language: 'en', compress: false }))
const codePart = codeText.slice(codeText.indexOf('Level 2: Needs a code change'), codeText.indexOf('Level 3: Keep working on it'))
const inOrder = ['Read this before you change any code', 'at your own risk', 'Make a copy first on WordPress / WooCommerce', 'wpcode-safe-mode=1', 'Code to paste', 'Add Organization structured data to /', 'application/ld+json', 'Install a header-code plugin such as WPCode.']
const found = inOrder.map(part => codePart.indexOf(part))
assert.ok(found.every(i => i >= 0), `Level 2 prints the warning, the way back and the code (${found.join(', ')})`)
assert.deepEqual(found, [...found].sort((a, b) => a - b), 'the warning comes before the code')
assert.ok(!codeText.slice(0, codeText.indexOf('Level 2: Needs a code change')).includes('application/ld+json'), 'no code before the warning')
// What to publish is Level 1, what takes weeks is Level 3.
assert.ok(codeText.slice(codeText.indexOf('Level 1: Fix today'), codeText.indexOf('Level 2: Needs a code change')).includes('Do you deliver?'))
assert.ok(codeText.slice(codeText.indexOf('Level 3: Keep working on it')).includes('Get listed on local directories.'))
const partOf = (from, to) => codeText.slice(codeText.indexOf(from), to ? codeText.indexOf(to) : undefined)
const startsWith = (part, title, place, next) => {
  const at = ['Start here', title, `Priority ${place} of 3`, next].map(s => part.indexOf(s))
  assert.ok(at.every(i => i >= 0), `"${title}" opens its level (${at.join(', ')})`)
  assert.deepEqual(at, [...at].sort((a, b) => a - b), `"${title}" comes first in its level, before "${next}"`)
}
startsWith(partOf('Level 1: Fix today', 'Level 2: Needs a code change'), 'Shorten the homepage title', 1, 'Fixes with the text to paste')
startsWith(codePart, 'Move the scripts to the footer', 2, 'Code to paste')
assert.ok(codePart.indexOf('Start here') > codePart.indexOf('at your own risk'), 'in Level 2 the top fixes come under the warning')
startsWith(partOf('Level 3: Keep working on it'), 'Earn links from local news sites', 3, 'GEO: get recommended by AI')
assert.ok(!codeText.includes('Top fixes that take time') && !codeText.includes('What to fix first') && !codeText.includes('made before fixes were sorted'))
for (const title of topFixes.map(f => f.title)) assert.equal(codeText.split(title).length - 1, 1, `"${title}" is printed once, in its level`)

// "Mainstream AI platforms" lists the assistants the scan asked, each with its result.
const engine = (id, name, mentionRate) => ({ id, name, model: 'm', answers: 10, mentionRate, citationRate: 20, avgPosition: 2, sentiment: { positive: 1, neutral: 0, negative: 0 } })
const visibility = {
  brand: 'Example', runsPerQuestion: 2, questions: [], engines: [engine('deepseek', 'DeepSeek', 40), engine('grok', 'Grok', 10)],
  mentionRate: 25, citationRate: 20, shareOfVoice: 30, appearances: 5, totalAnswers: 20, sentiment: { positive: 1, neutral: 0, negative: 0 }, competitors: []
}
const row = (name, owner, engineId) => ({ ...report.platforms[0], name, owner, engine: engineId })
const pickedScan = { ...scan, report: { ...report, visibility, survey: { engines: ['deepseek', 'grok'], competitors: [] }, platforms: [row('DeepSeek', 'DeepSeek', 'deepseek'), row('Grok', 'SpaceXSI', 'grok')] } }
const pickedText = pdfText(await buildScanPdf(pickedScan, { say, locale: 'en-GB', language: 'en', compress: false }))
const platformsPart = pickedText.slice(pickedText.indexOf('Mainstream AI platforms'))
for (const part of ['The AI assistants you picked for this scan.', 'DeepSeek (DeepSeek)', '40% mentions', 'Grok (SpaceXSI)', '10% mentions', 'Cited 20%', 'Avg. position 2']) {
  assert.ok(platformsPart.includes(part), `the platforms of a scan with picks should say "${part}"`)
}
assert.ok(!platformsPart.includes('Not tested'))
// A report whose scan asked no assistant keeps the general list and its words.
assert.ok(text.slice(text.indexOf('Mainstream AI platforms')).includes('Where each assistant gets its answers') && text.includes('ChatGPT (OpenAI)') && text.includes('Not tested'))

// What the platform does not allow: only where there is something, after Level 2.
const imweb = { ...scan, report: { ...report, facts: { ...report.facts, platform: 'Imweb', aiBots: [{ bot: 'GPTBot', allowed: false }, { bot: 'ClaudeBot', allowed: false }] } } }
const imwebText = pdfText(await buildScanPdf(imweb, { say, locale: 'en-GB', language: 'en', compress: false }))
for (const part of ['Level 1: Fix today from your Imweb dashboard', 'Not possible on Imweb', 'Let GPTBot, ClaudeBot read your website', 'What you can do instead:', 'Allow AI search']) {
  assert.ok(imwebText.includes(part), `the Imweb PDF should say "${part}"`)
}
assert.ok(imwebText.indexOf('Not possible on Imweb') > imwebText.indexOf('Level 2: Needs a code change') && imwebText.indexOf('Not possible on Imweb') < imwebText.indexOf('Level 3: Keep working on it'))

// The tool someone chose for the website comes before what the scan found: the PDF prints that tool's steps and
// names it, as the report page does. With no choice it follows the scan, as above.
const chosenText = pdfText(await buildScanPdf(withCode, { say, locale: 'en-GB', language: 'en', compress: false, platform: 'shopify' }))
for (const part of ['Level 1: Fix today from your Shopify dashboard', 'Make a copy first on Shopify', 'Where to paste this on Shopify']) {
  assert.ok(chosenText.includes(part), `the PDF of a website said to be on Shopify should say "${part}"`)
}
assert.ok(!chosenText.includes('wpcode-safe-mode=1') && !chosenText.includes('on WordPress / WooCommerce'), 'none of the steps of the platform the scan found')
// "Custom-built or another platform" is a choice too: the general steps, and no platform in the heading.
const generalText = pdfText(await buildScanPdf(withCode, { say, locale: 'en-GB', language: 'en', compress: false, platform: 'other' }))
assert.ok(generalText.includes('Level 1: Fix today in your website') && !generalText.includes('Fix today from your') && !generalText.includes('wpcode-safe-mode=1'))
console.log('✓ the five parts, the code under its warning, and what the platform does not allow')

const locked = { ...scan, locked: true, level: 'trial' }
const lockedPdf = await buildScanPdf(locked, { say, locale: 'en-GB', language: 'en', compress: false })
assert.equal(lockedPdf.subarray(0, 5).toString('utf8'), '%PDF-')
const lockedText = pdfText(lockedPdf)
assert.ok(lockedText.includes('Free-trial analysis'), 'trial title should appear')
assert.ok(lockedText.includes('opens with your first payment'), 'locked note should appear')
console.log('✓ English PDF (Helvetica)')

// A free-trial report: before it leaves the server, the hidden half of every list is swapped for filler text and
// made-up numbers (lockView). The report page blurs them. A PDF cannot blur, so it leaves them out and says how many.
// Every list of this report has four items, named "... 1" to "... 4": the lock keeps 1 and 2 and makes up 3 and 4.
const four = make => [1, 2, 3, 4].map(make)
const lines = name => four(n => `${name} ${n} for this website.`)
const levels = ['dashboard', 'code', 'ongoing', 'code']
const engineIds = ['deepseek', 'grok', 'chatgpt', 'gemini']
const engineNames = ['DeepSeek', 'Grok', 'ChatGPT', 'Gemini']
const question = n => `Real customer question ${n}?`
const platformRow = (name, engineId) => ({ ...report.platforms[0], name, owner: `${name} owner`, engine: engineId })
const richReport = {
  ...report,
  facts: {
    ...report.facts, lang: 'zh-HK',
    aiBots: four(n => ({ bot: `RealCrawlerBot ${n}`, allowed: n !== 2 })),
    brokenLinks: four(n => ({ from: `/real-broken-from ${n}`, to: `/real-broken-to ${n}`, status: 410 }))
  },
  checks: {
    seo: four(n => ({ ...check(`seo-${n}`, `Real SEO check ${n}`), detail: `Real SEO detail ${n} looks fine.` })),
    geo: four(n => ({ ...check(`geo-${n}`, `Real GEO check ${n}`, 7), detail: `Real GEO detail ${n} looks fine.` }))
  },
  performance: [
    { ...report.performance[0], opportunities: four(n => ({ title: `Real phone speed tip ${n} to make it faster`, savingsMs: 400 })) },
    { ...report.performance[0], strategy: 'desktop', performance: 91, accessibility: 93, bestPractices: 94, seo: 96, lcpMs: 1100, cls: 0.02, tbtMs: 40, opportunities: four(n => ({ title: `Real desktop speed tip ${n} to make it faster`, savingsMs: 400 })) }
  ],
  keywords: { available: true, ranked: four(n => ({ keyword: `real ranked keyword ${n}`, volume: 100 * n + 10, difficulty: 20, intent: 'commercial', rank: 20 + n, url: `/real-ranked-page-${n}` })), ideas: [] },
  backlinks: {
    available: true, backlinks: 345, referringDomains: 67, rank: 33, brokenBacklinks: 2, nofollowShare: 17,
    anchors: four(n => ({ anchor: `real anchor text ${n} of a link`, backlinks: 20 + n })),
    topDomains: four(n => ({ domain: `real-linking-site ${n} dot example`, backlinks: 30 + n, rank: 50 + n }))
  },
  visibility: {
    brand: 'Example', runsPerQuestion: 2,
    questions: four(n => ({ text: question(n), intent: 'commercial', branded: false, mentionRate: 10 * n + 5 })),
    engines: four(n => ({ id: engineIds[n - 1], name: engineNames[n - 1], model: 'm', answers: 8, mentionRate: 11 * n, citationRate: 5 + n, avgPosition: 2, sentiment: { positive: 1, neutral: 0, negative: 0 } })),
    mentionRate: 25, citationRate: 19, shareOfVoice: 37, appearances: 7, totalAnswers: 32, sentiment: { positive: 9, neutral: 4, negative: 2 },
    competitors: four(n => ({ name: `Real Rival Company ${n}`, mentions: 5 + n }))
  },
  survey: { engines: engineIds, competitors: [] },
  rag: {
    rating: 64, matched: true,
    pages: four(n => ({
      url: `https://example.com/real-landing-page ${n}`, path: `/real-landing-page ${n}`, reason: n === 1 ? 'home' : 'linked', rating: 60 + n, words: 500 + n, passages: 8, issues: { fact: 1 },
      weak: four(m => ({ heading: `Real weak heading ${n}-${m} of a passage`, text: `Real weak passage ${n}-${m} that says too little to quote.`, words: 11, issues: ['short'], rewrite: `Real rewrite ${n}-${m} with a number and a place in it.` }))
    })),
    questions: four(n => ({ text: question(n), verdict: 'partly', page: '/real-landing-page 1', heading: 'Real best heading', reason: `Real verdict reason ${n} why it only partly answers.`, cited: false }))
  },
  analysis: {
    summary: 'Real summary of the whole website.',
    topFixes: four(n => ({ title: `Real top fix ${n} for the website`, why: `Real top fix why ${n} it matters so much.`, how: `Real top fix how ${n} to get it done.`, impact: 'high', effort: 'easy', area: 'seo', where: levels[n - 1] })),
    seo: {
      ...seoPart,
      technicalIssues: four(n => ({ title: `Real technical issue ${n} on the website`, detail: `Real technical detail ${n} that explains the issue.`, severity: 'high', pages: [`/real-issue-page-${n}`], where: levels[n - 1] })),
      siteSettings: lines('Real setting suggestion'), siteStructure: lines('Real structure note'),
      architecture: { suggestions: lines('Real architecture idea'), internalLinking: four(n => `/real-link-from ${n} → /real-link-to-${n} — “Real link words ${n}”`) },
      performance: { summary: 'Real speed summary of the homepage.', actions: lines('Real speed action') },
      keywords: four(n => ({ keyword: `real plan keyword ${n}`, volume: 500 + n, intent: 'commercial', language: 'en', landingPage: `/real-plan-landing ${n}`, action: `Real keyword action ${n} to take on the page.` })),
      contentIntent: four(n => ({ intent: `Real content intent ${n} of a searcher`, whatUsersWant: `Real user wish ${n} behind the search.`, contentToCreate: `Real content idea ${n} to write next.` })),
      contentGuidelines: { tone: 'Real friendly tone', wordCount: '800-1200', structure: lines('Real structure rule'), mustInclude: lines('Real must-include') },
      contentEnhancements: four(n => ({ page: `/real-enhance-page ${n}`, suggestions: [`Real enhancement ${n} for that page.`] })),
      metaTags: four(n => ({ page: `/real-meta-page-${n}`, suggestedTitle: `Real suggested title ${n} for Google`, suggestedDescription: `Real suggested description ${n} for Google.`, reason: `Real meta reason ${n} why it helps.` })),
      headerTags: four(n => ({ page: `/real-heading-page-${n}`, issue: `Real heading issue ${n} on the page.`, suggestion: `Real heading suggestion ${n} to use.` })),
      imageAlt: four(n => ({ page: `/real-image-page-${n}`, image: `real-image-${n}.jpg`, suggestedAlt: `Real alt text ${n} of a picture` })),
      ux: lines('Real UX suggestion')
    },
    geo: {
      foundation: lines('Real foundation step'), contentStructure: lines('Real content structure tip'),
      schemaMarkup: four(n => ({ type: 'Organization', page: `/real-schema-page-${n}`, why: `Real schema reason ${n} why it helps AI.` })),
      faqs: four(n => ({ question: `Real FAQ question ${n} from a customer?`, answer: `Real FAQ answer ${n} with enough words in it.` })),
      comparisonTable: { title: 'Real tools compared', columns: ['Tool', 'Price'], rows: four(n => [`Real compared tool ${n} of the table`, `HK$${100 + n}`]) },
      localKeywords: four(n => ({ keyword: `real local keyword ${n}`, language: 'en', note: `Real local note ${n}` })),
      backlinks: { assessment: 'Real backlink assessment.', anchorText: lines('Real anchor advice'), linkBuilding: lines('Real link building note') },
      visibility: { summary: 'Real AI visibility summary.', actions: lines('Real AI action') }
    }
  },
  // The first platform's assistant is the last one in "By assistant": a free-trial report shows the platform and hides its result.
  platforms: [platformRow('Gemini', 'gemini'), platformRow('DeepSeek', 'deepseek'), platformRow('Grok', 'grok'), platformRow('ChatGPT', 'chatgpt')]
}
const richScan = {
  ...scan, report: richReport,
  pages: four(n => ({ ...scan.pages[0], url: `https://example.com/real-read-page ${n}`, title: `Real read page title ${n}`, words: 300 + n })),
  mentions: four(n => ['deepseek', 'grok'].map(engineId => ({ engine: engineId, question: question(n), run: 1, mentioned: true, cited: true, position: 3, sentiment: 'positive', citedUrls: [`https://real-source-${n}.example/`], competitors: [] }))).flat()
}
const openText = pdfText(await buildScanPdf(richScan, { say, locale: 'en-GB', language: 'en', compress: false }))
const trialText = pdfText(await buildScanPdf(lockView({ ...richScan, level: 'trial' }), { say, locale: 'en-GB', language: 'en', compress: false }))
// Nothing the lock made up is printed: not its filler words, and not one of its numbers. (Three filler words in a
// row always hold one of these, so any filler sentence would be caught.)
const madeUp = [
  'lorem', 'ipsum', 'dolor', 'consectetur', 'adipiscing', 'eiusmod', 'incididunt', 'aliqua',
  'Sitemap with 24 pages', 'llms.txt found', 'Page language: en', '14 of 48', '6/3/1', 'Mentions 40%', '5/10', '1,300', '#8', '0.9s',
  '50/100', '420 words', 'Words 420', 'Speed 58', 'Domain rank', 'Nofollow share', 'Not tested'
]
for (const made of madeUp) assert.ok(!trialText.includes(made), `a free-trial PDF should not say "${made}"`)
// The real first half of every list is printed, the second half is not. A report that is not locked prints all of it.
const halved = [
  'Real SEO check', 'Real GEO check', 'Real Rival Company', 'Real customer question', 'Real verdict reason', 'RealCrawlerBot', '/real-broken-to',
  'real ranked keyword', 'real anchor text', 'real-linking-site', '/real-landing-page', 'Real weak heading 1-', 'Real weak heading 2-',
  'Real phone speed tip', 'Real top fix', 'Real suggested title', 'Real heading suggestion', 'Real alt text', 'Add Organization structured data to /real-schema-page-',
  'Real technical issue', 'Real setting suggestion', 'Real speed action', '/real-link-from', 'Real FAQ question', 'Real compared tool', '/real-enhance-page',
  'real plan keyword', 'Real content intent', 'Real structure rule', 'Real must-include', 'Real anchor advice', 'Real link building note', 'Real AI action',
  'Real foundation step', 'Real content structure tip', 'real local keyword', 'Real structure note', 'Real architecture idea', 'Real UX suggestion', 'Real read page title'
]
const nth = (name, n) => (/[-/]$/.test(name) ? `${name}${n}` : `${name} ${n}`)
for (const name of halved) {
  for (const n of [1, 2, 3, 4]) {
    assert.ok(openText.includes(nth(name, n)), `a report that is not locked should print "${nth(name, n)}"`)
    assert.equal(trialText.includes(nth(name, n)), n <= 2, `a free-trial PDF should ${n <= 2 ? '' : 'not '}print "${nth(name, n)}"`)
  }
}
// The groups the lock counts by place: 5 AI numbers, 4 backlink numbers, 6 site settings, 2 speed tests.
for (const real of ['Mentioned in', 'Share of voice', 'Cited (linked)', 'Backlinks', 'Linking websites', 'HTTPS is on', 'http:// forwards to https://', 'robots.txt found', 'Speed 72']) {
  assert.ok(trialText.includes(real), `a free-trial PDF should still say "${real}"`)
}
for (const hidden of ['AI impressions', '7 of 32 answers', '9/4/2', 'Domain rank', 'Nofollow share', 'Sitemap with 12 pages', 'No llms.txt (an optional extra)', 'Page language: zh-HK', 'Speed 91', 'Real desktop speed tip', '/real-landing-page 3', '(Grok owner)']) {
  assert.ok(openText.includes(hidden), `a report that is not locked should say "${hidden}"`)
  assert.ok(!trialText.includes(hidden), `a free-trial PDF should not say "${hidden}"`)
}
// One grey line says how many were left out, or that a whole item is in the full report.
const trialPart = (from, to) => trialText.slice(trialText.indexOf(from), trialText.indexOf(to, trialText.indexOf(from)))
const more = count => `${count} more in the full report, after your first payment.`
for (const [from, to, line] of [
  ['Google (SEO) checks', 'AI (GEO) checks', more(2)],
  ['AI visibility & share of voice', 'By assistant', more(2)],
  ['Citation tracking: every answer (8)', 'How AI reads your landing pages', more(4)],
  ['Website performance', 'Where you rank on Google today', 'DesktopIn the full report, after your first payment.'],
  ['Backlink profile', 'Top anchor text', more(2)],
  ['Site settings', 'AI crawler access', more(3)],
  ['Passages to rewrite', 'Content enhancements', more(12)],
  ['What Google\'s speed test suggests', 'Level 3: Keep working on it', more(6)],
  ['Mainstream AI platforms', 'Pages we read', 'Gemini (Gemini owner)'],
  ['Mainstream AI platforms', 'Pages we read', 'In the full report, after your first payment.'],
  ['Pages we read', 'The full report opens', more(2)]
]) {
  assert.ok(trialPart(from, to).includes(line), `the free-trial PDF should say "${line}" under "${from}"`)
}
// How many there are is real in a free-trial report too: the lock changes what is in a list, not its length.
for (const count of ['Broken links (4 of 40 checked)', 'Citation tracking: every answer (8)', 'Priority 1 of 4']) assert.ok(trialText.includes(count), `a free-trial PDF should say "${count}"`)
// The cover says the rest is left out, not blurred. A report that is not locked says none of this.
assert.ok(trialText.includes('the rest is left out of this PDF') && !trialText.includes('blurred'), 'a PDF has no blur')
assert.ok(!openText.includes('after your first payment') && !openText.includes('left out of this PDF'), 'a report that is not locked leaves nothing out')
console.log('✓ a free-trial PDF prints nothing the lock made up')

// "How AI reads your landing pages": only in a report that has it.
assert.ok(!text.includes('How AI reads your landing pages'), 'a report without the section does not print its heading')
const rag = {
  rating: 64, matched: true,
  pages: [{
    url: 'https://example.com/', path: '/', reason: 'home', rating: 64, words: 420, passages: 6, issues: { fact: 2, short: 1 },
    weak: [{ heading: 'Our promise', text: 'We always do our best for you.', words: 7, issues: ['context', 'short'], rewrite: 'Example sells garden tools in Hong Kong.' }]
  }],
  questions: [
    { text: 'Where can I buy garden tools?', verdict: 'partly', page: '/', heading: 'Our promise', reason: 'It never says what is sold.', cited: false },
    { text: 'lorem ipsum dolor', verdict: 'partly', page: null, heading: null, reason: 'sit amet', cited: false, locked: true }
  ]
}
const ragText = pdfText(await buildScanPdf({ ...scan, report: { ...report, rag } }, { say, locale: 'en-GB', language: 'en', compress: false }))
for (const part of ['How AI reads your landing pages', 'Passage rating', '64/100', 'Homepage', '420 words of text in 6 passages', 'No number, price or place: 2 of 6 passages', 'Our promise', 'Suggested rewrite: Example sells garden tools in Hong Kong.', 'Where can I buy garden tools?', 'Partly answers it', 'It never says what is sold.']) {
  assert.ok(ragText.includes(part), `the PDF should say "${part}"`)
}
assert.ok(!ragText.includes('lorem ipsum dolor'), 'a question a free-trial report keeps back is not printed')
const rulesOnly = pdfText(await buildScanPdf({ ...scan, report: { ...report, rag: { ...rag, matched: false, questions: [] } } }, { say, locale: 'en-GB', language: 'en', compress: false }))
assert.ok(rulesOnly.includes('this part shows the page checks only'), 'a scan that could not match the questions says so')
console.log('✓ the "How AI reads your landing pages" section')

/** Sample "Full analysis" from each live UI language (must match i18n/phrases). */
const FULL_ANALYSIS = {
  en: 'Full analysis',
  'zh-tw': '完整分析',
  'zh-cn': '完整分析',
  jp: 'フル分析',
  kr: '전체 분석',
  th: 'การวิเคราะห์เต็มรูปแบบ',
  vi: 'Phân tích toàn diện',
  ms: 'Analisis penuh',
  id: 'Analisis lengkap',
  tl: 'Buong analysis'
}

const LATIN_OK = ['ms', 'id', 'tl']

function sayFor(code) {
  const title = FULL_ANALYSIS[code] ?? 'Full analysis'
  return (english) => (english === 'Full analysis' ? title : english)
}

const fontDir = join(root, 'server/assets/fonts')
const expectedFontLangs = ['zh-tw', 'zh-cn', 'jp', 'kr', 'th', 'vi']
assert.deepEqual([...PDF_FONT_LANGUAGES].sort(), [...expectedFontLangs].sort(), 'PDF_FONT_LANGUAGES must cover every non-Latin UI language')

let skippedFonts = 0
for (const code of expectedFontLangs) {
  const file = pdfFontFileFor(code)
  assert.ok(file, `${code} should map to a font file`)
  const path = join(fontDir, file)
  if (!existsSync(path)) {
    console.log(`⚠ skip ${code}: missing ${file} (run npm run fonts:pdf)`)
    skippedFonts++
    continue
  }
  const locale = code === 'jp' ? 'ja' : code === 'kr' ? 'ko' : code
  const outPdf = await buildScanPdf(scan, { say: sayFor(code), locale, language: code, compress: false })
  assert.equal(outPdf.subarray(0, 5).toString('utf8'), '%PDF-', `${code} PDF magic`)
  const raw = outPdf.toString('latin1')
  // Embedded Noto makes the file clearly larger than the Helvetica English PDF.
  assert.ok(outPdf.length > pdf.length, `${code} PDF should embed a font (got ${outPdf.length} vs English ${pdf.length})`)
  assert.ok(/Identity-H/.test(raw), `${code} PDF must use a Unicode CID font (Identity-H)`)
  assert.ok(/FontFile2|FontFile3/.test(raw), `${code} PDF must embed font bytes`)
  assert.ok(!/\/BaseFont\/\w*Helvetica/.test(raw) || /ReportBody|AAAAAA/.test(raw) || /FontFile2/.test(raw), `${code} should not be Helvetica-only`)
  const fontBytes = readFileSync(path)
  assert.ok(fontBytes.length > 1000, `${file} looks empty`)
  console.log(`✓ ${code} PDF (${file}, ${(outPdf.length / 1e6).toFixed(2)} MB)`)
}

for (const code of LATIN_OK) {
  const outPdf = await buildScanPdf(scan, { say: sayFor(code), locale: code, language: code, compress: false })
  assert.equal(outPdf.subarray(0, 5).toString('utf8'), '%PDF-', `${code} PDF magic`)
  // No Noto file: size stays near the English Helvetica PDF (logo + text only).
  assert.ok(outPdf.length < pdf.length * 1.5, `${code} should stay on Helvetica (got ${outPdf.length})`)
  assert.equal(pdfFontFileFor(code), null, `${code} must not require a Noto file`)
  console.log(`✓ ${code} PDF (Helvetica)`)
}

if (skippedFonts) {
  console.log(`✓ scan PDF builder (${skippedFonts} font language(s) skipped — run npm run fonts:pdf)`)
} else {
  console.log('✓ scan PDF builder (all languages)')
}
