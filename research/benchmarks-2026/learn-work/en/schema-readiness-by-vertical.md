---
title: "Homepage schema readiness by vertical"
description: "Pilot of 138 beauty, fashion, electronics, food and B2B sites for Organization, Product and FAQ schema."
level: intermediate
topic: technical
published: "2026-12-16"
updated: "2026-12-16"
readMinutes: 4
takeaways:
  - "Five verticals, 138 readable sites."
  - "No-schema rates differ by vertical — see the results table."
  - "Homepage FAQPage remains uncommon in many samples."
  - "Verify JSON-LD in the live HTML, not only in an app screen."
faq:
  - q: "Did you crawl every product page?"
    a: "No. This pilot is homepage-level schema only."
  - q: "Is missing Product schema on the homepage a failure?"
    a: "Not always. Many brands put Product markup on product URLs. Organization on the homepage is the clearer baseline miss."
related: ["schema-markup-guide", "eeat-explained", "how-ai-assistants-choose-who-to-recommend"]
cta:
  text: "Generate JSON-LD for your business type."
  button: "Open the free schema generator"
  to: "/tools/schema-generator"
---

We checked homepage structured data for five verticals — **beauty, fashion, electronics, food and B2B** — looking for any schema, Organization/LocalBusiness, Product, and FAQPage.

::stat-row
---
items:
  - value: "138"
    label: "Sites across five vertical samples in this pilot."
    source: "SEOExpress.ai schema-by-vertical pilot, December 2026"
  - value: "5"
    label: "Verticals compared with the same homepage schema checks."
    source: "SEOExpress.ai schema-by-vertical pilot, December 2026"
  - value: "13.6%"
    label: "No-schema rate in the first vertical row (see full table)."
    source: "SEOExpress.ai schema-by-vertical pilot, December 2026"
---
::

## Results by vertical

| Vertical | n | No schema | Organization* | Product | FAQPage |
|---|---:|---:|---:|---:|---:|
| beauty | 22 | 13.6% | 77.3% | 9.1% | 0% |
| fashion | 17 | 11.8% | 64.7% | 5.9% | 0% |
| electronics | 28 | 32.1% | 53.6% | 3.6% | 0% |
| food | 21 | 42.9% | 38.1% | 9.5% | 4.8% |
| b2b | 50 | 22% | 66% | 6% | 18% |

\*Organization column includes LocalBusiness-type matches.

::bar-chart
---
title: "Share with no homepage schema"
unit: "%"
max: 100
items:
  - label: "beauty"
    value: 13.6
  - label: "fashion"
    value: 11.8
  - label: "electronics"
    value: 32.1
  - label: "food"
    value: 42.9
  - label: "b2b"
    value: 22
source: "SEOExpress.ai schema-by-vertical pilot, December 2026"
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

## How to read this pilot

Treat every percentage as a snapshot of **sites we could fully read**, not as a census of the internet. Hosts that rate-limit, challenge, or drop automated fetches never enter the denominator. That bias usually favours sites that already answer polite crawlers — which is useful for operators who want a fair technical baseline, and dishonest if someone pretends these numbers describe every store in a market.

When two platforms or markets sit side by side, compare **the same signal** (for example GPTBot blocks) rather than mixing a crawler rule with a content-quality opinion. This research series deliberately stays on the HTTP layer our free tools already expose: robots.txt verdicts, `llms.txt` presence and simple quality classes, homepage (and sometimes blog) schema types, sitemap declaration, and language attributes. We do not ask paid models whether a brand “deserves” a citation.

If a column shows a tiny **n**, say so when you cite it. A directional Wix or publisher cell is still worth publishing with an honest sample size; it is not worth turning into a viral claim about an entire platform.

## Why these signals still matter for GEO

Generative engine optimization is not only prompt lists and brand mentions. Assistants that browse or retrieve still have to **fetch** a page, parse structure, and decide whether the business is clear. A robots.txt rule can silently remove you from a search-oriented crawler while leaving a training crawler open — or the reverse. A missing Organization schema will not block a crawl, but it removes an easy machine-readable label for who you are. An empty or boilerplate `llms.txt` will not tank rankings by itself; it is still a cheap place to point agents at the pages you care about.

None of these fixes replace measured AI visibility (fixed prompts, competitor mentions, citation tracking). They remove own-goals. The studies in this series exist so journalists, agencies and operators can cite a **primary source** instead of recycling anecdotes.

## What we did not measure

- Full-site crawls, JavaScript-rendered-only content, or logged-in pages
- Whether ChatGPT, Claude, Perplexity or Google AI Overviews actually mentioned a brand
- Content quality, E-E-A-T narratives, or backlink profiles
- Paid ads, app-store presence, or marketplace listings
- Exact CDN or WAF vendor fingerprints (we only describe robots.txt clustering)

If you need mention data, run a visibility scan or a fixed prompt panel. If you need on-page copy help, that is a different product job than this HTTP pilot.

## Practical checklist after you read the numbers

1. Open your live `/robots.txt` and confirm GPTBot, OAI-SearchBot, ClaudeBot, PerplexityBot and Google-Extended match your intent.
2. Fetch `/llms.txt` yourself. If it is missing, generate one. If it is a generic agent stub, add your real summary and important URLs.
3. View homepage source for JSON-LD. Confirm Organization (or LocalBusiness) at minimum; add Product/FAQ/HowTo only where the page content supports them.
4. Confirm any `Sitemap:` line returns HTTP 200 on the exact host you declare.
5. Set `html lang` deliberately. Add hreflang only when you truly have locale variants.
6. Re-check after every security plugin, CDN “AI bot” preset, or theme change — those are the moments template blocks appear.

## Reproducibility and citation

Aggregate metrics for this study are frozen under `research/benchmarks-2026/studies/schema-readiness-by-vertical/summary.json` in the product repository. The shared crawl pool lives at `research/benchmarks-2026/pool/results.jsonl`. We do not publish lead lists or emails. When you cite a figure, name the study title, the month (December 2026), and the **n** printed next to that figure.

Related free tools on SEOExpress.ai: the [AI crawler robots.txt checker](/tools/robots-checker), [llms.txt generator](/tools/llms-txt-generator), and [schema markup generator](/tools/schema-generator). Related Learn guides include [AI crawlers and robots.txt](/learn/ai-crawlers-robots-txt), [llms.txt explained](/learn/llms-txt-explained), and [schema markup](/learn/schema-markup-guide).

## Bottom line

Across **138** sites, homepage schema adoption still varies by vertical. Use the table as a citeable pilot, not as a claim about every brand in each industry.
