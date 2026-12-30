/**
 * Write article.md + meta.json for each study from frozen summary.json.
 *   node scripts/write-study-articles.mjs
 */
import { existsSync, readFileSync, writeFileSync, readdirSync } from 'node:fs'
import { join, resolve } from 'node:path'

const ROOT = process.cwd()
const STUDIES = resolve(ROOT, 'research/benchmarks-2026/studies')
const pct = (m) => (m && typeof m.pct === 'number' ? m.pct : 0)
const nOf = (m) => (m && typeof m.count === 'number' ? m.count : 0)
const dayLabel = 'December 2026'

function load(slug) {
  const p = join(STUDIES, slug, 'summary.json')
  if (!existsSync(p)) throw new Error(`Missing ${p}`)
  return JSON.parse(readFileSync(p, 'utf8'))
}

function expansion(slug) {
  return `
## How to read this pilot

Treat every percentage as a snapshot of **sites we could fully read**, not as a census of the internet. Hosts that rate-limit, challenge, or drop automated fetches never enter the denominator. That bias usually favours sites that already answer polite crawlers — which is useful for operators who want a fair technical baseline, and dishonest if someone pretends these numbers describe every store in a market.

When two platforms or markets sit side by side, compare **the same signal** (for example GPTBot blocks) rather than mixing a crawler rule with a content-quality opinion. This research series deliberately stays on the HTTP layer our free tools already expose: robots.txt verdicts, \`llms.txt\` presence and simple quality classes, homepage (and sometimes blog) schema types, sitemap declaration, and language attributes. We do not ask paid models whether a brand “deserves” a citation.

If a column shows a tiny **n**, say so when you cite it. A directional Wix or publisher cell is still worth publishing with an honest sample size; it is not worth turning into a viral claim about an entire platform.

## Why these signals still matter for GEO

Generative engine optimization is not only prompt lists and brand mentions. Assistants that browse or retrieve still have to **fetch** a page, parse structure, and decide whether the business is clear. A robots.txt rule can silently remove you from a search-oriented crawler while leaving a training crawler open — or the reverse. A missing Organization schema will not block a crawl, but it removes an easy machine-readable label for who you are. An empty or boilerplate \`llms.txt\` will not tank rankings by itself; it is still a cheap place to point agents at the pages you care about.

None of these fixes replace measured AI visibility (fixed prompts, competitor mentions, citation tracking). They remove own-goals. The studies in this series exist so journalists, agencies and operators can cite a **primary source** instead of recycling anecdotes.

## What we did not measure

- Full-site crawls, JavaScript-rendered-only content, or logged-in pages
- Whether ChatGPT, Claude, Perplexity or Google AI Overviews actually mentioned a brand
- Content quality, E-E-A-T narratives, or backlink profiles
- Paid ads, app-store presence, or marketplace listings
- Exact CDN or WAF vendor fingerprints (we only describe robots.txt clustering)

If you need mention data, run a visibility scan or a fixed prompt panel. If you need on-page copy help, that is a different product job than this HTTP pilot.

## Practical checklist after you read the numbers

1. Open your live \`/robots.txt\` and confirm GPTBot, OAI-SearchBot, ClaudeBot, PerplexityBot and Google-Extended match your intent.
2. Fetch \`/llms.txt\` yourself. If it is missing, generate one. If it is a generic agent stub, add your real summary and important URLs.
3. View homepage source for JSON-LD. Confirm Organization (or LocalBusiness) at minimum; add Product/FAQ/HowTo only where the page content supports them.
4. Confirm any \`Sitemap:\` line returns HTTP 200 on the exact host you declare.
5. Set \`html lang\` deliberately. Add hreflang only when you truly have locale variants.
6. Re-check after every security plugin, CDN “AI bot” preset, or theme change — those are the moments template blocks appear.

## Reproducibility and citation

Aggregate metrics for this study are frozen under \`research/benchmarks-2026/studies/${slug}/summary.json\` in the product repository. The shared crawl pool lives at \`research/benchmarks-2026/pool/results.jsonl\`. We do not publish lead lists or emails. When you cite a figure, name the study title, the month (${dayLabel}), and the **n** printed next to that figure.

Related free tools on SEOExpress.ai: the [AI crawler robots.txt checker](/tools/robots-checker), [llms.txt generator](/tools/llms-txt-generator), and [schema markup generator](/tools/schema-generator). Related Learn guides include [AI crawlers and robots.txt](/learn/ai-crawlers-robots-txt), [llms.txt explained](/learn/llms-txt-explained), and [schema markup](/learn/schema-markup-guide).
`.trim()
}

function write(slug, article, meta) {
  let body = article.trim()
  if (!body.includes('## How to read this pilot')) {
    body = body.replace(/\n## Bottom line\n/, `\n${expansion(slug)}\n\n## Bottom line\n`)
  }
  // Keep the multi-platform Wix warning if the generator re-ran without it.
  if (slug === 'multi-platform-ai-readiness' && !body.includes('Wix sample is small')) {
    body = body.replace(
      'Numbers below are only for sites we fully read.',
      `Numbers below are only for sites we fully read.\n\n::callout{type="warning" title="Wix sample is small"}\nOnly a handful of Wix sites answered our crawler in this pool after platform confirmation. Treat the Wix column as directional, not as a peer to the Shopify and WordPress samples.\n::`
    )
  }
  const words = body.replace(/```[\s\S]*?```/g, ' ').split(/\s+/).filter(Boolean).length
  writeFileSync(join(STUDIES, slug, 'article.md'), body + '\n')
  writeFileSync(join(STUDIES, slug, 'meta.json'), JSON.stringify(meta, null, 2) + '\n')
  console.log(`Wrote ${slug} (~${words} words)`)
}

function multiPlatform() {
  const s = load('multi-platform-ai-readiness')
  const g = s.byGroup
  const rows = Object.entries(g).map(([name, m]) =>
    `| ${name} | ${m.n} | ${pct(m.oaiSearchBotBlocked)}% | ${pct(m.gptBotBlocked)}% | ${pct(m.missingLlmsTxt)}% | ${pct(m.noSchema)}% |`).join('\n')
  const shopify = g.Shopify || { n: 0, oaiSearchBotBlocked: { pct: 0 }, gptBotBlocked: { pct: 0 }, missingLlmsTxt: { pct: 0 }, noSchema: { pct: 0 } }
  const article = `
We compared **Shopify**, **WordPress** and **Wix** sites with the same HTTP-only checks: ChatGPT-related crawler rules in robots.txt, an \`llms.txt\` file, and homepage schema. The question was whether platform choice still predicts the obvious technical gaps for AI search.

This is a pilot from our shared ${dayLabel} crawl pool. We kept the first platform-confirmed readable sites in each group (target: 100 Shopify, 50 WordPress, 50 Wix). Numbers below are only for sites we fully read.

::stat-row
---
items:
  - value: "${s.sampleSize}"
    label: "Sites in this multi-platform pilot (Shopify + WordPress + Wix samples combined)."
    source: "SEOExpress.ai multi-platform AI-readiness pilot, ${dayLabel}"
  - value: "${pct(shopify.oaiSearchBotBlocked)}%"
    label: "Share of the Shopify sample that blocked OAI-SearchBot."
    source: "SEOExpress.ai multi-platform pilot, ${dayLabel} (n=${shopify.n} Shopify)"
  - value: "${pct(shopify.noSchema)}%"
    label: "Share of the Shopify sample with no detectable homepage schema."
    source: "SEOExpress.ai multi-platform pilot, ${dayLabel} (n=${shopify.n} Shopify)"
---
::

## What we measured

| Signal | How we read it |
|---|---|
| **OAI-SearchBot / GPTBot** | robots.txt rules for the homepage path |
| **llms.txt** | GET \`/llms.txt\`; present if non-HTML and longer than 20 characters |
| **Schema** | JSON-LD \`@type\` or microdata \`itemtype\` on the homepage |
| **Platform** | Same detector as our product scan (HTML/headers, DNS when needed) |

## Results by platform

| Platform | n | Blocks OAI-SearchBot | Blocks GPTBot | Missing llms.txt | No homepage schema |
|---|---:|---:|---:|---:|---:|
${rows}

::bar-chart
---
title: "Missing homepage schema by platform"
unit: "%"
max: 100
items:
  - label: "Shopify"
    value: ${pct(shopify.noSchema)}
  - label: "WordPress"
    value: ${pct(g.WordPress?.noSchema)}
  - label: "Wix"
    value: ${pct(g.Wix?.noSchema)}
source: "SEOExpress.ai multi-platform AI-readiness pilot, ${dayLabel}"
---
::

## What this means

1. **Compare platforms on the same signals**, not on marketing claims about “AI SEO.”
2. **Schema gaps are often clearer than crawler blocks** in readable samples — fix structured data even when robots.txt looks fine.
3. **llms.txt presence varies by platform defaults**; Shopify agent files can inflate “present” rates without proving a hand-written brand map.
4. **Technical readiness is not recommendations.** Allowing crawlers does not mean ChatGPT will name you.

## How to check your own site

- [AI crawler robots.txt checker](/tools/robots-checker)
- [llms.txt generator](/tools/llms-txt-generator)
- [Schema markup generator](/tools/schema-generator)

## Methodology notes

- **Date of crawl:** ${dayLabel} (UTC window of the shared pool).
- **Sampling:** first platform-confirmed live sites from \`research/benchmarks-2026/pool\` after resume-safe batch checks.
- **Limits:** some hosts rate-limit or challenge automated fetches; the pilot is readable sites, not a census of every store on each platform.
- **No OpenRouter** — homepage-level HTTP checks only.

## Bottom line

Across **${s.sampleSize}** readable sites in this pilot, platform still shapes the mix of crawler, \`llms.txt\` and schema gaps. Use the table above as a primary-source snapshot, then verify your own domain with the free checkers.
`.trim()

  write('multi-platform-ai-readiness', article, {
    title: 'Shopify vs WordPress vs Wix: which platforms look AI-search ready?',
    description: `Pilot of ${s.sampleSize} sites comparing Shopify, WordPress and Wix on OAI-SearchBot, GPTBot, llms.txt and homepage schema.`,
    topic: 'ecommerce',
    keyword: 'Shopify WordPress Wix AI readiness',
    brief: 'Multi-platform HTTP pilot for AI crawler access, llms.txt and schema.',
    takeaways: [
      `Pilot sample: ${s.sampleSize} readable sites across Shopify, WordPress and Wix.`,
      `Shopify sample (n=${shopify.n}): ${pct(shopify.oaiSearchBotBlocked)}% blocked OAI-SearchBot; ${pct(shopify.noSchema)}% had no homepage schema.`,
      'Platform defaults (especially Shopify llms.txt agent files) can change “present” rates without proving quality.',
      'Technical access is not the same as being recommended in AI answers.'
    ],
    faq: [
      { q: 'Did you score the same number of sites per platform?', a: `We targeted 100 Shopify and 50 each for WordPress and Wix from confirmed detections in the crawl pool. Actual n per platform is listed in the results table.` },
      { q: 'Is a missing llms.txt proof a site is invisible?', a: 'No. Major providers have not all confirmed they use llms.txt. Treat it as a cheap signal, not as ranking proof.' }
    ],
    related: ['ai-crawlers-robots-txt', 'llms-txt-explained', 'schema-markup-guide', 'shopify-guide', 'wordpress-guide', 'wix-guide'],
    cta: { text: 'Check whether AI crawlers can read your site.', button: 'Open the free robots.txt checker', to: '/tools/robots-checker' }
  })
}

function asia() {
  const s = load('asia-ai-crawler-readiness')
  const rows = Object.entries(s.markets).map(([name, m]) =>
    `| ${name} | ${m.n} | ${pct(m.oaiSearchBotBlocked)}% | ${pct(m.gptBotBlocked)}% | ${pct(m.missingLlmsTxt)}% | ${pct(m.noSchema)}% |`).join('\n')
  const chartItems = Object.entries(s.markets).map(([name, m]) => `  - label: "${name}"\n    value: ${pct(m.gptBotBlocked)}`).join('\n')
  const article = `
We checked Shopify-tagged stores from public country directories for **Hong Kong, Singapore, Malaysia, the Philippines and India** — the same three technical signals as our earlier Hong Kong pilot: OAI-SearchBot / GPTBot in robots.txt, \`llms.txt\`, and homepage schema.

Country tags come from the directory sampling frame, not from us inventing a market from the TLD. Some brands sell internationally.

::stat-row
---
items:
  - value: "${s.sampleSize}"
    label: "Stores across five Asia-tagged Shopify samples in this pilot."
    source: "SEOExpress.ai Asia AI crawler readiness pilot, ${dayLabel}"
  - value: "${Object.keys(s.markets).length}"
    label: "Country-tagged markets compared with the same HTTP checks."
    source: "SEOExpress.ai Asia pilot, ${dayLabel}"
  - value: "${pct(Object.values(s.markets)[0]?.oaiSearchBotBlocked)}%"
    label: "OAI-SearchBot block rate in the first market row of the results table (see full table below)."
    source: "SEOExpress.ai Asia pilot, ${dayLabel}"
---
::

## Results by market

| Market | n | Blocks OAI-SearchBot | Blocks GPTBot | Missing llms.txt | No homepage schema |
|---|---:|---:|---:|---:|---:|
${rows}

::bar-chart
---
title: "GPTBot block rate by market tag"
unit: "%"
max: 100
items:
${chartItems}
source: "SEOExpress.ai Asia AI crawler readiness pilot, ${dayLabel}"
---
::

## What this means for Asia merchants

1. **Do not assume your market is “behind” on crawler access** without measuring — readable samples often allow ChatGPT search crawlers.
2. **GPTBot (training) and OAI-SearchBot (search) are separate decisions.** Compare both columns.
3. **Schema and llms.txt gaps still show up** even when bots are allowed.
4. **Language and hreflang are a different study** — see our language-signals pilot for \`html lang\` mismatches.

## How to check your own store

- [AI crawler robots.txt checker](/tools/robots-checker)
- [llms.txt generator](/tools/llms-txt-generator)
- Background: [Asian language SEO](/learn/asian-language-seo)

## Methodology notes

- **Sampling frame:** public StoreDetector country lists for the five markets, Shopify-confirmed where possible.
- **Pilot sizes:** up to 100 for Hong Kong, up to 50 for other markets (readable sites only).
- **No OpenRouter.** Homepage + robots.txt + llms.txt only.

## Bottom line

**${s.sampleSize}** Asia-tagged stores in this pilot show how crawler, \`llms.txt\` and schema gaps differ by market tag. Use the table as a citeable snapshot, then verify your own domain.
`.trim()

  write('asia-ai-crawler-readiness', article, {
    title: 'AI crawler readiness across Asia Shopify markets',
    description: `Pilot of ${s.sampleSize} Hong Kong, Singapore, Malaysia, Philippines and India–tagged stores for AI crawlers, llms.txt and schema.`,
    topic: 'ecommerce',
    keyword: 'Asia Shopify AI crawler readiness',
    brief: 'Five-market Asia Shopify HTTP pilot.',
    takeaways: [
      `Compared ${Object.keys(s.markets).length} Asia-tagged markets (${s.sampleSize} stores total).`,
      'OAI-SearchBot and GPTBot are reported separately — training opt-out is not the same as search access.',
      'Directory country tags are the sampling frame, not proof a brand sells only locally.',
      'Technical readiness still needs a separate AI-mention measurement.'
    ],
    faq: [
      { q: 'Why these five markets?', a: 'They are the Asia-focused StoreDetector country reports we could sample reliably for this crawl window.' },
      { q: 'Is this a census?', a: 'No. It is a readable pilot sample with stated n per market.' }
    ],
    related: ['asian-language-seo', 'ai-crawlers-robots-txt', 'shopify-guide', 'measure-ai-visibility'],
    cta: { text: 'See which AI crawlers your robots.txt allows.', button: 'Open the free robots.txt checker', to: '/tools/robots-checker' }
  })
}

function gptbot() {
  const s = load('gptbot-vs-oai-searchbot')
  const m = s.metrics
  const article = `
OpenAI documents **GPTBot** for training / model data collection and **OAI-SearchBot** for finding pages to cite in ChatGPT search. Operators still mix them up in robots.txt. We measured how often that split appears in a mixed crawl of live sites.

::stat-row
---
items:
  - value: "${pct(m.gptBlocksSearchAllows)}%"
    label: "Share that blocked GPTBot while still allowing OAI-SearchBot."
    source: "SEOExpress.ai GPTBot vs OAI-SearchBot pilot, ${dayLabel} (n=${s.sampleSize})"
  - value: "${pct(m.oaiSearchBotBlocked)}%"
    label: "Share that blocked OAI-SearchBot (ChatGPT search crawler)."
    source: "SEOExpress.ai GPTBot vs OAI-SearchBot pilot, ${dayLabel} (n=${s.sampleSize})"
  - value: "${pct(m.gptBotBlocked)}%"
    label: "Share that blocked GPTBot (training crawler)."
    source: "SEOExpress.ai GPTBot vs OAI-SearchBot pilot, ${dayLabel} (n=${s.sampleSize})"
---
::

## Results (n=${s.sampleSize})

| Pattern | Share |
|---|---:|
| Both allowed | ${pct(m.bothAllowed)}% |
| Blocks GPTBot, allows OAI-SearchBot | ${pct(m.gptBlocksSearchAllows)}% |
| Blocks OAI-SearchBot, allows GPTBot | ${pct(m.searchBlocksGptAllows)}% |
| Both blocked | ${pct(m.bothBlocked)}% |
| Blocks ChatGPT-User | ${pct(m.chatGptUserBlocked)}% |

::bar-chart
---
title: "OpenAI crawler patterns"
unit: "%"
max: 100
items:
  - label: "Both allowed"
    value: ${pct(m.bothAllowed)}
  - label: "Block GPTBot only"
    value: ${pct(m.gptBlocksSearchAllows)}
  - label: "Block OAI-SearchBot only"
    value: ${pct(m.searchBlocksGptAllows)}
  - label: "Both blocked"
    value: ${pct(m.bothBlocked)}
source: "SEOExpress.ai GPTBot vs OAI-SearchBot pilot, ${dayLabel} (n=${s.sampleSize})"
---
::

## What this means

1. **Blocking GPTBot alone does not mean you opted out of ChatGPT search.**
2. **If you want to be findable in ChatGPT search, watch OAI-SearchBot**, not only GPTBot.
3. **ChatGPT-User** is a third token — fetching a page when a person asks ChatGPT to open it.
4. **Copy-paste “block all AI” lists** often collapse these distinctions.

## How to check

- [AI crawler robots.txt checker](/tools/robots-checker) — GPTBot, OAI-SearchBot, ChatGPT-User and more
- Guide: [which AI crawlers to allow](/learn/ai-crawlers-robots-txt)

## Methodology notes

- Mixed pool of up to ${s.sampleSize} live sites from commerce, publishers and curated lists.
- Homepage-path robots.txt verdicts using the same logic as our free checker.
- No OpenRouter.

## Bottom line

In this **n=${s.sampleSize}** pilot, **${pct(m.gptBlocksSearchAllows)}%** blocked training (GPTBot) while leaving ChatGPT search (OAI-SearchBot) open — the pattern that matches OpenAI’s documented split. Cite the table when you explain the difference.
`.trim()

  write('gptbot-vs-oai-searchbot', article, {
    title: 'GPTBot vs OAI-SearchBot: how often sites confuse training and search',
    description: `Pilot (n=${s.sampleSize}): ${pct(m.gptBlocksSearchAllows)}% blocked GPTBot while allowing OAI-SearchBot.`,
    topic: 'technical',
    keyword: 'GPTBot OAI-SearchBot robots.txt',
    brief: 'Training vs search crawler split in robots.txt.',
    takeaways: [
      `${pct(m.gptBlocksSearchAllows)}% blocked GPTBot while allowing OAI-SearchBot (n=${s.sampleSize}).`,
      `${pct(m.oaiSearchBotBlocked)}% blocked OAI-SearchBot.`,
      'GPTBot opt-out is not the same as hiding from ChatGPT search.',
      'Template “block AI” lists often ignore the split.'
    ],
    faq: [
      { q: 'Does blocking GPTBot hide me from ChatGPT search?', a: 'Not by itself. OpenAI documents OAI-SearchBot for ChatGPT search and GPTBot for training.' },
      { q: 'What about ChatGPT-User?', a: 'That token is used when a person asks ChatGPT to open a page. We report it separately in the table.' }
    ],
    related: ['ai-crawlers-robots-txt', 'llms-txt-explained', 'measure-ai-visibility'],
    cta: { text: 'See GPTBot and OAI-SearchBot verdicts for your domain.', button: 'Open the free robots.txt checker', to: '/tools/robots-checker' }
  })
}

function llmsQuality() {
  const s = load('llms-txt-quality-audit')
  const c = s.classes
  const article = `
Many sites now return something at \`/llms.txt\`. **Presence is not quality.** We classified up to 200 live files from our crawl into Shopify-style agent instructions, brand maps, short boilerplate, and other.

::stat-row
---
items:
  - value: "${pct(c['shopify-agent'])}%"
    label: "Share of sampled llms.txt files that look like Shopify / agent-instruction defaults."
    source: "SEOExpress.ai llms.txt quality audit, ${dayLabel} (n=${s.sampleSize})"
  - value: "${pct(c['brand-map'])}%"
    label: "Share that look like a brand-style map (headings + links / page list)."
    source: "SEOExpress.ai llms.txt quality audit, ${dayLabel} (n=${s.sampleSize})"
  - value: "${pct(c['short-boilerplate'])}%"
    label: "Share that are very short boilerplate."
    source: "SEOExpress.ai llms.txt quality audit, ${dayLabel} (n=${s.sampleSize})"
---
::

## Classification (n=${s.sampleSize} files present)

| Class | Share |
|---|---:|
| Shopify / agent instructions | ${pct(c['shopify-agent'])}% |
| Brand-style map | ${pct(c['brand-map'])}% |
| Short boilerplate | ${pct(c['short-boilerplate'])}% |
| Other | ${pct(c.other)}% |

In the wider live pool (${s.poolLive} sites), **${pct(s.missingInPool)}%** had no qualifying \`llms.txt\` by our definition.

::callout{type="warning" title="What llms.txt does not prove"}
Major AI providers have not all confirmed that they use llms.txt when answering questions. A strong file is still a cheap clarity win; a missing file is not proof you are invisible.
::

## What this means

1. **If you are on Shopify, check whether your file is a generic agent stub** before celebrating “we have llms.txt.”
2. **Brand maps should list the pages you actually want assistants to prioritize.**
3. **Short boilerplate rarely helps** beyond ticking a checkbox.
4. **Generate and edit** — then re-check the live URL.

## How to improve yours

- [llms.txt generator](/tools/llms-txt-generator)
- Guide: [llms.txt explained](/learn/llms-txt-explained)

## Methodology notes

- Present = non-HTML body longer than 20 characters at \`/llms.txt\`.
- Classes are heuristic keyword / structure rules on the body text (not a human editorial grade).
- No OpenRouter.

## Bottom line

Among **${s.sampleSize}** live \`llms.txt\` files in this pilot, **${pct(c['shopify-agent'])}%** looked like Shopify agent defaults and **${pct(c['brand-map'])}%** looked like brand maps. Cite the class mix, not only “has / has not.”
`.trim()

  write('llms-txt-quality-audit', article, {
    title: 'llms.txt quality audit: present is not the same as useful',
    description: `Pilot classifying ${s.sampleSize} live llms.txt files: ${pct(c['shopify-agent'])}% Shopify-agent style, ${pct(c['brand-map'])}% brand maps.`,
    topic: 'technical',
    keyword: 'llms.txt quality audit',
    brief: 'Quality classes for live llms.txt files.',
    takeaways: [
      `${pct(c['shopify-agent'])}% of sampled files looked like Shopify agent instructions.`,
      `${pct(c['brand-map'])}% looked like brand-style maps.`,
      `${pct(s.missingInPool)}% of the wider live pool lacked llms.txt.`,
      'Presence is not proof providers use the file.'
    ],
    faq: [
      { q: 'Is a Shopify agent llms.txt “bad”?', a: 'It is still a real file. It may help shopping agents more than a hand-written brand map. Improve the summary and links if you want brand control.' },
      { q: 'Do all AI systems read llms.txt?', a: 'Not all providers have confirmed use. Treat it as optional clarity, not a ranking guarantee.' }
    ],
    related: ['llms-txt-explained', 'ai-crawlers-robots-txt', 'schema-markup-guide'],
    cta: { text: 'Build a clearer llms.txt for your important pages.', button: 'Open the free llms.txt generator', to: '/tools/llms-txt-generator' }
  })
}

function schemaVertical() {
  const s = load('schema-readiness-by-vertical')
  const rows = Object.entries(s.byVertical).map(([name, m]) =>
    `| ${name} | ${m.n} | ${pct(m.noSchema)}% | ${pct(m.hasOrganization)}% | ${pct(m.hasProduct)}% | ${pct(m.hasFaq)}% |`).join('\n')
  const chartItems = Object.entries(s.byVertical).map(([name, m]) => `  - label: "${name}"\n    value: ${pct(m.noSchema)}`).join('\n')
  const article = `
We checked homepage structured data for five verticals — **beauty, fashion, electronics, food and B2B** — looking for any schema, Organization/LocalBusiness, Product, and FAQPage.

::stat-row
---
items:
  - value: "${s.sampleSize}"
    label: "Sites across five vertical samples in this pilot."
    source: "SEOExpress.ai schema-by-vertical pilot, ${dayLabel}"
  - value: "5"
    label: "Verticals compared with the same homepage schema checks."
    source: "SEOExpress.ai schema-by-vertical pilot, ${dayLabel}"
  - value: "${pct(Object.values(s.byVertical)[0]?.noSchema)}%"
    label: "No-schema rate in the first vertical row (see full table)."
    source: "SEOExpress.ai schema-by-vertical pilot, ${dayLabel}"
---
::

## Results by vertical

| Vertical | n | No schema | Organization* | Product | FAQPage |
|---|---:|---:|---:|---:|---:|
${rows}

\\*Organization column includes LocalBusiness-type matches.

::bar-chart
---
title: "Share with no homepage schema"
unit: "%"
max: 100
items:
${chartItems}
source: "SEOExpress.ai schema-by-vertical pilot, ${dayLabel}"
---
::

## What this means

1. **Vertical blogs can cite the no-schema column** when they say “X% of Y brands ship no homepage JSON-LD.”
2. **Product schema on the homepage is not required** for every business — but Organization clarity usually is.
3. **FAQPage on the homepage is still uncommon** in many samples; put FAQs where the questions live.
4. **Generate markup, then verify in the live HTML.**

## Tools

- [Schema markup generator](/tools/schema-generator)
- Guide: [schema markup guide](/learn/schema-markup-guide)

## Methodology notes

- Homepage JSON-LD and microdata only (not every product URL).
- Vertical tags come from our curated lists in the crawl pool.
- Readable sites only; n varies when fewer candidates answered.

## Bottom line

Across **${s.sampleSize}** sites, homepage schema adoption still varies by vertical. Use the table as a citeable pilot, not as a claim about every brand in each industry.
`.trim()

  write('schema-readiness-by-vertical', article, {
    title: 'Homepage schema readiness by vertical',
    description: `Pilot of ${s.sampleSize} beauty, fashion, electronics, food and B2B sites for Organization, Product and FAQ schema.`,
    topic: 'technical',
    keyword: 'schema markup by industry',
    brief: 'Homepage schema gaps by vertical.',
    takeaways: [
      `Five verticals, ${s.sampleSize} readable sites.`,
      'No-schema rates differ by vertical — see the results table.',
      'Homepage FAQPage remains uncommon in many samples.',
      'Verify JSON-LD in the live HTML, not only in an app screen.'
    ],
    faq: [
      { q: 'Did you crawl every product page?', a: 'No. This pilot is homepage-level schema only.' },
      { q: 'Is missing Product schema on the homepage a failure?', a: 'Not always. Many brands put Product markup on product URLs. Organization on the homepage is the clearer baseline miss.' }
    ],
    related: ['schema-markup-guide', 'eeat-explained', 'how-ai-assistants-choose-who-to-recommend'],
    cta: { text: 'Generate JSON-LD for your business type.', button: 'Open the free schema generator', to: '/tools/schema-generator' }
  })
}

function publishers() {
  const s = load('publishers-vs-smb-ai-bots')
  const p = s.publishers
  const m = s.smb
  const article = `
Newsrooms and independent publishers often debate AI crawling. SMB Shopify, WordPress and Wix sites usually want to be found. We compared block rates for major AI crawlers across both frames.

::stat-row
---
items:
  - value: "${pct(p.blocksAnyAi)}%"
    label: "Publishers that blocked at least one non-Google/Bing AI crawler we track."
    source: "SEOExpress.ai publishers vs SMB pilot, ${dayLabel} (n=${p.n} publishers)"
  - value: "${pct(m.blocksAnyAi)}%"
    label: "SMB shops that blocked at least one non-Google/Bing AI crawler we track."
    source: "SEOExpress.ai publishers vs SMB pilot, ${dayLabel} (n=${m.n} SMB)"
  - value: "${pct(p.GPTBot)}%"
    label: "Publisher GPTBot block rate."
    source: "SEOExpress.ai publishers vs SMB pilot, ${dayLabel} (n=${p.n})"
---
::

## Block rates

| Bot | Publishers (n=${p.n}) | SMB shops (n=${m.n}) |
|---|---:|---:|
| GPTBot | ${pct(p.GPTBot)}% | ${pct(m.GPTBot)}% |
| OAI-SearchBot | ${pct(p['OAI-SearchBot'])}% | ${pct(m['OAI-SearchBot'])}% |
| ClaudeBot | ${pct(p.ClaudeBot)}% | ${pct(m.ClaudeBot)}% |
| PerplexityBot | ${pct(p.PerplexityBot)}% | ${pct(m.PerplexityBot)}% |
| Google-Extended | ${pct(p['Google-Extended'])}% | ${pct(m['Google-Extended'])}% |
| CCBot | ${pct(p.CCBot)}% | ${pct(m.CCBot)}% |
| Any AI bot we track* | ${pct(p.blocksAnyAi)}% | ${pct(m.blocksAnyAi)}% |

\\*Excludes treating Googlebot/Bingbot alone as an “AI block” in the any-AI rollup.

::bar-chart
---
title: "GPTBot block rate"
unit: "%"
max: 100
items:
  - label: "Publishers"
    value: ${pct(p.GPTBot)}
  - label: "SMB shops"
    value: ${pct(m.GPTBot)}
source: "SEOExpress.ai publishers vs SMB pilot, ${dayLabel}"
---
::

## What this means

1. **Publisher and SMB incentives differ** — expect higher training-bot blocks on news domains.
2. **SMB shops that copy publisher robots.txt** may accidentally opt out of answer surfaces they want.
3. **Compare GPTBot vs OAI-SearchBot** before you paste a “block AI” list.
4. **This is access, not citation quality.**

## Check your rules

- [AI crawler robots.txt checker](/tools/robots-checker)

## Methodology notes

- Publisher frame: curated news/media domains in the crawl pool.
- SMB frame: Shopify / WordPress / Wix detections (and tagged frames).
- Readable sites only.

## Bottom line

Publishers and SMB shops do not block AI crawlers at the same rates. In this pilot (**${p.n}** publishers vs **${m.n}** SMB), use the table when you explain why a “media default” robots.txt is a poor paste for a shop that wants AI referrals.
`.trim()

  write('publishers-vs-smb-ai-bots', article, {
    title: 'Who blocks AI crawlers more: publishers or SMB shops?',
    description: `Pilot: ${pct(p.blocksAnyAi)}% of publishers vs ${pct(m.blocksAnyAi)}% of SMB shops blocked at least one AI crawler we track.`,
    topic: 'technical',
    keyword: 'AI crawler blocks publishers vs SMB',
    brief: 'Publisher vs SMB AI bot block rates.',
    takeaways: [
      `Publishers any-AI block rate: ${pct(p.blocksAnyAi)}% (n=${p.n}).`,
      `SMB any-AI block rate: ${pct(m.blocksAnyAi)}% (n=${m.n}).`,
      'Training and search crawlers should be decided separately.',
      'Copying a publisher robots.txt onto a shop can be the wrong default.'
    ],
    faq: [
      { q: 'Are publisher blocks “wrong”?', a: 'Not necessarily. Newsrooms often have licensing and training concerns. SMB shops usually optimize for discovery instead.' },
      { q: 'Did you include Googlebot?', a: 'We report Google-Extended separately. The any-AI rollup focuses on AI-oriented tokens beyond classic Googlebot/Bingbot.' }
    ],
    related: ['ai-crawlers-robots-txt', 'which-sources-ai-cites', 'measure-ai-visibility'],
    cta: { text: 'Check your allow and block rules for AI crawlers.', button: 'Open the free robots.txt checker', to: '/tools/robots-checker' }
  })
}

function sitemap() {
  const s = load('sitemap-robots-coherence')
  const m = s.metrics
  const article = `
A robots.txt file that points at a dead sitemap wastes crawler time. We measured whether SMB sites **declare** a sitemap and whether that URL **responds**.

::stat-row
---
items:
  - value: "${pct(m.sitemapDeclared)}%"
    label: "Share that declare at least one Sitemap: URL in robots.txt."
    source: "SEOExpress.ai sitemap coherence pilot, ${dayLabel} (n=${s.sampleSize})"
  - value: "${pct(m.sitemapOk)}%"
    label: "Share whose first declared sitemap URL returned HTTP 200."
    source: "SEOExpress.ai sitemap coherence pilot, ${dayLabel} (n=${s.sampleSize})"
  - value: "${pct(m.declaredButBroken)}%"
    label: "Share that declare a sitemap but the URL did not return 200."
    source: "SEOExpress.ai sitemap coherence pilot, ${dayLabel} (n=${s.sampleSize})"
---
::

## Results (n=${s.sampleSize} SMB sites)

| Check | Share |
|---|---:|
| Missing robots.txt | ${pct(m.missingRobotsTxt)}% |
| Declares Sitemap: | ${pct(m.sitemapDeclared)}% |
| Declared sitemap returns 200 | ${pct(m.sitemapOk)}% |
| Declared but not 200 | ${pct(m.declaredButBroken)}% |
| Has robots.txt but no Sitemap: line | ${pct(m.robotsWithoutSitemap)}% |

::bar-chart
---
title: "Sitemap declaration vs reachability"
unit: "%"
max: 100
items:
  - label: "Declares sitemap"
    value: ${pct(m.sitemapDeclared)}
  - label: "Sitemap returns 200"
    value: ${pct(m.sitemapOk)}
  - label: "Declared but broken"
    value: ${pct(m.declaredButBroken)}
source: "SEOExpress.ai sitemap coherence pilot, ${dayLabel} (n=${s.sampleSize})"
---
::

## What this means

1. **Declaration without a live file is a concrete fix.**
2. **Search Console sitemap reports** still matter — this pilot is a public HTTP snapshot only.
3. **AI crawlers that honour robots.txt** also see these Sitemap lines.
4. **Fix host mismatches** (www vs apex) when the sitemap URL redirects into errors.

## Tools

- [AI crawler robots.txt checker](/tools/robots-checker)
- Guide: [Google Search Console setup](/learn/google-search-console-setup)

## Methodology notes

- SMB = Shopify / WordPress / Wix detections in the pool (up to ${s.sampleSize}).
- First Sitemap: URL in robots.txt only.
- HTTP 200 on that URL counts as ok (body not fully validated as XML index quality).

## Bottom line

In this **n=${s.sampleSize}** SMB pilot, **${pct(m.declaredButBroken)}%** declared a sitemap that did not return 200 when we fetched it. That is a citeable hygiene gap — and a quick win to fix.
`.trim()

  write('sitemap-robots-coherence', article, {
    title: 'robots.txt and sitemap.xml coherence on SMB sites',
    description: `Pilot (n=${s.sampleSize}): ${pct(m.declaredButBroken)}% declared a sitemap that did not return HTTP 200.`,
    topic: 'technical',
    keyword: 'robots.txt sitemap coherence',
    brief: 'Sitemap declaration vs reachability on SMB sites.',
    takeaways: [
      `${pct(m.sitemapDeclared)}% declare a sitemap in robots.txt.`,
      `${pct(m.sitemapOk)}% have a first sitemap URL that returns 200.`,
      `${pct(m.declaredButBroken)}% declare a sitemap that failed our fetch.`,
      'Fix broken sitemap URLs before worrying about exotic AI tokens.'
    ],
    faq: [
      { q: 'Do you validate every URL inside the sitemap?', a: 'No. This pilot only checks that the declared sitemap URL responds with HTTP 200.' },
      { q: 'Is a missing Sitemap line fatal?', a: 'No. Crawlers can still discover pages. A working declared sitemap is still good hygiene.' }
    ],
    related: ['ai-crawlers-robots-txt', 'google-search-console-setup', 'what-is-seo'],
    cta: { text: 'See what your robots.txt declares for crawlers and sitemaps.', button: 'Open the free robots.txt checker', to: '/tools/robots-checker' }
  })
}

function faqHowTo() {
  const s = load('faq-howto-schema-adoption')
  const w = s.wordpress
  const h = s.shopify
  const article = `
FAQPage and HowTo markup are often mentioned in “AI Overview readiness” checklists. We looked for those types on the **homepage** and on a **discoverable blog URL** for WordPress and Shopify samples.

::stat-row
---
items:
  - value: "${pct(w.faqOnBlog)}%"
    label: "WordPress sites with FAQPage on a discovered blog URL."
    source: "SEOExpress.ai FAQ/HowTo schema pilot, ${dayLabel} (n=${w.n} WordPress)"
  - value: "${pct(h.faqOnBlog)}%"
    label: "Shopify sites with FAQPage on a discovered blog URL."
    source: "SEOExpress.ai FAQ/HowTo schema pilot, ${dayLabel} (n=${h.n} Shopify)"
  - value: "${pct(w.articleOnBlog)}%"
    label: "WordPress sites with Article/BlogPosting on a discovered blog URL."
    source: "SEOExpress.ai FAQ/HowTo schema pilot, ${dayLabel} (n=${w.n})"
---
::

## WordPress (n=${w.n})

| Signal | Share |
|---|---:|
| Blog URL found | ${pct(w.blogFound)}% |
| FAQPage on homepage | ${pct(w.faqOnHome)}% |
| HowTo on homepage | ${pct(w.howToOnHome)}% |
| FAQPage on blog URL | ${pct(w.faqOnBlog)}% |
| HowTo on blog URL | ${pct(w.howToOnBlog)}% |
| Article/BlogPosting on blog URL | ${pct(w.articleOnBlog)}% |

## Shopify (n=${h.n})

| Signal | Share |
|---|---:|
| Blog URL found | ${pct(h.blogFound)}% |
| FAQPage on homepage | ${pct(h.faqOnHome)}% |
| HowTo on homepage | ${pct(h.howToOnHome)}% |
| FAQPage on blog URL | ${pct(h.faqOnBlog)}% |
| HowTo on blog URL | ${pct(h.howToOnBlog)}% |
| Article/BlogPosting on blog URL | ${pct(h.articleOnBlog)}% |

::bar-chart
---
title: "FAQPage on discovered blog URL"
unit: "%"
max: 100
items:
  - label: "WordPress"
    value: ${pct(w.faqOnBlog)}
  - label: "Shopify"
    value: ${pct(h.faqOnBlog)}
source: "SEOExpress.ai FAQ/HowTo schema pilot, ${dayLabel}"
---
::

## What this means

1. **Homepage FAQ markup is rare** — put FAQ schema on pages that actually answer questions.
2. **Article schema on blogs is more common than FAQ/HowTo** in many samples.
3. **Do not invent HowTo markup** where there is no step-by-step content.
4. **Structured data supports clarity**; it does not guarantee an AI Overview citation.

## Tools

- [Schema markup generator](/tools/schema-generator)
- Guides: [schema markup](/learn/schema-markup-guide), [query fan-out](/learn/query-fan-out-ai-overviews)

## Methodology notes

- Blog probe tries common paths (\`/blog\`, \`/blogs/news\`, …) and a few homepage links.
- If no blog URL answered, blog schema metrics stay at zero for that site.
- No OpenRouter.

## Bottom line

FAQ/HowTo adoption on discoverable blogs is still limited in this pilot (**${w.n}** WordPress + **${h.n}** Shopify). Cite the platform tables when you argue for marking up real Q&A and tutorials — not for sprinkling schema everywhere.
`.trim()

  write('faq-howto-schema-adoption', article, {
    title: 'FAQ and HowTo schema adoption on WordPress and Shopify blogs',
    description: `Pilot: FAQPage on discovered blogs — WordPress ${pct(w.faqOnBlog)}% (n=${w.n}), Shopify ${pct(h.faqOnBlog)}% (n=${h.n}).`,
    topic: 'content',
    keyword: 'FAQ HowTo schema blogs',
    brief: 'FAQ/HowTo/Article schema on home and blog URLs.',
    takeaways: [
      `WordPress FAQ on blog URL: ${pct(w.faqOnBlog)}% (n=${w.n}).`,
      `Shopify FAQ on blog URL: ${pct(h.faqOnBlog)}% (n=${h.n}).`,
      'Homepage FAQ/HowTo remains uncommon.',
      'Only mark up FAQs and how-tos that exist on the page.'
    ],
    faq: [
      { q: 'What if a site has no blog?', a: 'We still count it in n. Blog Found will be lower; blog schema rates are among the full platform sample.' },
      { q: 'Does FAQ schema guarantee AI Overviews?', a: 'No. It can help machines understand Q&A content; citations depend on many other factors.' }
    ],
    related: ['schema-markup-guide', 'query-fan-out-ai-overviews', 'how-ai-assistants-choose-who-to-recommend'],
    cta: { text: 'Add FAQ or HowTo JSON-LD where it fits your pages.', button: 'Open the free schema generator', to: '/tools/schema-generator' }
  })
}

function langMismatch() {
  const s = load('asia-language-mismatch')
  const rows = Object.entries(s.markets).map(([name, m]) =>
    `| ${name} | ${m.n} | ${pct(m.missingHtmlLang)}% | ${pct(m.englishOnlyLang)}% | ${pct(m.hasHreflang)}% | ${pct(m.langMismatchVsMarket)}% |`).join('\n')
  const chartItems = Object.entries(s.markets).map(([name, m]) => `  - label: "${name}"\n    value: ${pct(m.langMismatchVsMarket)}`).join('\n')
  const article = `
Asia-tagged stores often sell in English globally — or ship a local language with weak \`html lang\` / \`hreflang\` signals. We compared those signals to the directory market tag for Hong Kong, Singapore, Malaysia, the Philippines and India.

::callout{type="warning" title="How to read “mismatch”"}
${s.note || 'Market tags are the sampling frame. Mismatch means html lang is empty or outside the expected set for that market tag — not proof the business is “wrong.”'}
::

::stat-row
---
items:
  - value: "${s.sampleSize}"
    label: "Stores across five Asia-tagged samples in this language-signals pilot."
    source: "SEOExpress.ai Asia language-mismatch pilot, ${dayLabel}"
  - value: "${pct(Object.values(s.markets)[0]?.hasHreflang)}%"
    label: "hreflang presence in the first market row (see full table)."
    source: "SEOExpress.ai Asia language-mismatch pilot, ${dayLabel}"
  - value: "${pct(Object.values(s.markets)[0]?.langMismatchVsMarket)}%"
    label: "Language mismatch rate in the first market row (see full table)."
    source: "SEOExpress.ai Asia language-mismatch pilot, ${dayLabel}"
---
::

## Results by market

| Market | n | Missing html lang | English-only lang | Has hreflang | Mismatch vs market set |
|---|---:|---:|---:|---:|---:|
${rows}

::bar-chart
---
title: "Language mismatch vs market tag"
unit: "%"
max: 100
items:
${chartItems}
source: "SEOExpress.ai Asia language-mismatch pilot, ${dayLabel}"
---
::

## What this means

1. **English-only \`lang\` on a local market tag is common** for exporters — decide intentionally.
2. **Missing \`html lang\` is a cheap fix.**
3. **hreflang helps when you truly have locale variants** — do not invent it.
4. **Pair this with crawler access** — language clarity does not help if AI search bots are blocked.

## Further reading

- [Asian language SEO](/learn/asian-language-seo)
- [SEO vs GEO](/learn/seo-vs-geo)

## Methodology notes

- Expected language sets are listed in the research summary for each market tag.
- Homepage \`<html lang>\` and alternate hreflang link tags only.
- No machine translation quality scoring.

## Bottom line

Among **${s.sampleSize}** Asia-tagged stores, language signals often disagree with the directory market tag. Cite the mismatch column when you argue for intentional \`lang\` / \`hreflang\` setup — especially for multilingual Asia storefronts.
`.trim()

  write('asia-language-mismatch', article, {
    title: 'Language signals vs Asia market tags on Shopify stores',
    description: `Pilot of ${s.sampleSize} Asia-tagged stores for html lang, English-only lang, hreflang and mismatch vs market expectations.`,
    topic: 'content',
    keyword: 'Asia multilingual SEO html lang',
    brief: 'html lang / hreflang vs Asia market tags.',
    takeaways: [
      `${s.sampleSize} stores across five Asia-tagged markets.`,
      'Mismatch means empty or unexpected html lang for the market tag — not a moral judgment.',
      'hreflang adoption varies widely by market sample.',
      'Fix language signals alongside crawler access.'
    ],
    faq: [
      { q: 'Is English-only wrong for a Hong Kong–tagged store?', a: 'Not if you sell internationally in English. It is still useful to set lang correctly and add locale variants when you have them.' },
      { q: 'Do you detect the visible page language with AI?', a: 'No. This pilot only reads html lang and hreflang attributes.' }
    ],
    related: ['asian-language-seo', 'seo-vs-geo', 'what-is-seo'],
    cta: { text: 'Start with a free check of how search and AI see your site.', button: 'Check my website free', to: '/free-check' }
  })
}

function templates() {
  const s = load('ai-bot-block-templates')
  const m = s.metrics
  const article = `
When a site blocks AI crawlers, is it a careful policy — or a **copy-pasted security / CDN template**? Among sites that blocked at least one AI crawler we track, we looked for template-like patterns: many named AI user-agents, GPTBot co-blocked with Google-Extended, and multi-training-bot bundles.

::stat-row
---
items:
  - value: "${pct(m.looksTemplate)}%"
    label: "Share of AI-blocking sites whose robots.txt looked template-like by our rules."
    source: "SEOExpress.ai AI bot-block template pilot, ${dayLabel} (n=${s.sampleSize})"
  - value: "${pct(m.coBlockGptAndGoogleExtended)}%"
    label: "Share that co-blocked GPTBot and Google-Extended."
    source: "SEOExpress.ai AI bot-block template pilot, ${dayLabel} (n=${s.sampleSize})"
  - value: "${pct(m.blocksOaiSearchBot)}%"
    label: "Share of these blockers that also blocked OAI-SearchBot (ChatGPT search)."
    source: "SEOExpress.ai AI bot-block template pilot, ${dayLabel} (n=${s.sampleSize})"
---
::

## Among sites that block ≥1 AI crawler (n=${s.sampleSize})

| Pattern | Share |
|---|---:|
| Looks template-like | ${pct(m.looksTemplate)}% |
| Co-blocks GPTBot + Google-Extended | ${pct(m.coBlockGptAndGoogleExtended)}% |
| Blocks ≥3 training-oriented bots together | ${pct(m.multiTrainingBlocks)}% |
| Names 4+ AI user-agents explicitly | ${pct(m.namedAiRules4plus)}% |
| Also blocks OAI-SearchBot | ${pct(m.blocksOaiSearchBot)}% |
| Blocks GPTBot but allows OAI-SearchBot | ${pct(m.blocksGptOnlyKeepsSearch)}% |

Pool context: **${s.blockersInPool}** blockers out of **${s.poolLive}** live sites in the crawl.

::bar-chart
---
title: "Template-like patterns among AI blockers"
unit: "%"
max: 100
items:
  - label: "Looks template-like"
    value: ${pct(m.looksTemplate)}
  - label: "GPTBot + Google-Extended"
    value: ${pct(m.coBlockGptAndGoogleExtended)}
  - label: "Also blocks OAI-SearchBot"
    value: ${pct(m.blocksOaiSearchBot)}
source: "SEOExpress.ai AI bot-block template pilot, ${dayLabel} (n=${s.sampleSize})"
---
::

## What this means

1. **If you used a WAF / “block AI bots” preset, re-read the list** — search and training tokens are different.
2. **Co-blocking GPTBot and Google-Extended is a common bundle**, not proof you intended both.
3. **Keeping OAI-SearchBot allowed while blocking training bots** is a coherent stance for many shops.
4. **Verify with a checker** after every CDN or security plugin change.

## Check your site

- [AI crawler robots.txt checker](/tools/robots-checker)
- Guide: [AI crawlers and robots.txt](/learn/ai-crawlers-robots-txt)

## Methodology notes

- Template heuristics are rule-based (named AI agents, co-blocks, multi-training bundles) — not vendor fingerprinting.
- We do not claim a specific CDN caused a file; we report clustering patterns in robots.txt.
- No OpenRouter.

## Bottom line

Among **${s.sampleSize}** sites that already block an AI crawler, **${pct(m.looksTemplate)}%** matched our template-like rules. If your security pack silently blocked ChatGPT search, this pilot is the citeable reason to audit robots.txt instead of assuming intent.
`.trim()

  write('ai-bot-block-templates', article, {
    title: 'Do AI bot blocks look like copy-paste security templates?',
    description: `Among ${s.sampleSize} AI-blocking sites, ${pct(m.looksTemplate)}% matched template-like robots.txt patterns.`,
    topic: 'technical',
    keyword: 'AI bot block robots.txt templates',
    brief: 'Template-like clustering in AI bot robots.txt blocks.',
    takeaways: [
      `${pct(m.looksTemplate)}% of AI blockers looked template-like (n=${s.sampleSize}).`,
      `${pct(m.coBlockGptAndGoogleExtended)}% co-blocked GPTBot and Google-Extended.`,
      `${pct(m.blocksOaiSearchBot)}% of blockers also blocked OAI-SearchBot.`,
      'Re-audit robots.txt after CDN or security presets.'
    ],
    faq: [
      { q: 'Are you accusing Cloudflare or a plugin?', a: 'No. We report clustering patterns in public robots.txt files. Operators should verify their own presets.' },
      { q: 'What counts as template-like?', a: 'Naming many AI user-agents, co-blocking GPTBot with Google-Extended, or bundling multiple training bots — heuristic rules documented in the research summary.' }
    ],
    related: ['ai-crawlers-robots-txt', 'llms-txt-explained', 'measure-ai-visibility'],
    cta: { text: 'See whether a template is blocking ChatGPT search or only training.', button: 'Open the free robots.txt checker', to: '/tools/robots-checker' }
  })
}

const writers = {
  'multi-platform-ai-readiness': multiPlatform,
  'asia-ai-crawler-readiness': asia,
  'gptbot-vs-oai-searchbot': gptbot,
  'llms-txt-quality-audit': llmsQuality,
  'schema-readiness-by-vertical': schemaVertical,
  'publishers-vs-smb-ai-bots': publishers,
  'sitemap-robots-coherence': sitemap,
  'faq-howto-schema-adoption': faqHowTo,
  'asia-language-mismatch': langMismatch,
  'ai-bot-block-templates': templates
}

const only = (() => {
  const i = process.argv.indexOf('--only')
  return i >= 0 ? process.argv[i + 1] : null
})()

for (const [slug, fn] of Object.entries(writers)) {
  if (only && slug !== only) continue
  if (!existsSync(join(STUDIES, slug, 'summary.json'))) {
    console.warn(`Skip ${slug}: no summary.json yet`)
    continue
  }
  fn()
}
