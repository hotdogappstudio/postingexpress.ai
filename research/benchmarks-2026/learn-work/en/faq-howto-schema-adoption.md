---
title: "FAQ and HowTo schema adoption on WordPress and Shopify blogs"
description: "Pilot: FAQPage on discovered blogs — WordPress 1.9% (n=52), Shopify 0.7% (n=150)."
level: intermediate
topic: content
published: "2026-12-16"
updated: "2026-12-16"
readMinutes: 4
takeaways:
  - "WordPress FAQ on blog URL: 1.9% (n=52)."
  - "Shopify FAQ on blog URL: 0.7% (n=150)."
  - "Homepage FAQ/HowTo remains uncommon."
  - "Only mark up FAQs and how-tos that exist on the page."
faq:
  - q: "What if a site has no blog?"
    a: "We still count it in n. Blog Found will be lower; blog schema rates are among the full platform sample."
  - q: "Does FAQ schema guarantee AI Overviews?"
    a: "No. It can help machines understand Q&A content; citations depend on many other factors."
related: ["schema-markup-guide", "query-fan-out-ai-overviews", "how-ai-assistants-choose-who-to-recommend"]
cta:
  text: "Add FAQ or HowTo JSON-LD where it fits your pages."
  button: "Open the free schema generator"
  to: "/tools/schema-generator"
---

FAQPage and HowTo markup are often mentioned in “AI Overview readiness” checklists. We looked for those types on the **homepage** and on a **discoverable blog URL** for WordPress and Shopify samples.

::stat-row
---
items:
  - value: "1.9%"
    label: "WordPress sites with FAQPage on a discovered blog URL."
    source: "SEOExpress.ai FAQ/HowTo schema pilot, December 2026 (n=52 WordPress)"
  - value: "0.7%"
    label: "Shopify sites with FAQPage on a discovered blog URL."
    source: "SEOExpress.ai FAQ/HowTo schema pilot, December 2026 (n=150 Shopify)"
  - value: "17.3%"
    label: "WordPress sites with Article/BlogPosting on a discovered blog URL."
    source: "SEOExpress.ai FAQ/HowTo schema pilot, December 2026 (n=52)"
---
::

## WordPress (n=52)

| Signal | Share |
|---|---:|
| Blog URL found | 88.5% |
| FAQPage on homepage | 13.5% |
| HowTo on homepage | 0% |
| FAQPage on blog URL | 1.9% |
| HowTo on blog URL | 1.9% |
| Article/BlogPosting on blog URL | 17.3% |

## Shopify (n=150)

| Signal | Share |
|---|---:|
| Blog URL found | 90.7% |
| FAQPage on homepage | 3.3% |
| HowTo on homepage | 0.7% |
| FAQPage on blog URL | 0.7% |
| HowTo on blog URL | 0% |
| Article/BlogPosting on blog URL | 17.3% |

::bar-chart
---
title: "FAQPage on discovered blog URL"
unit: "%"
max: 100
items:
  - label: "WordPress"
    value: 1.9
  - label: "Shopify"
    value: 0.7
source: "SEOExpress.ai FAQ/HowTo schema pilot, December 2026"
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

- Blog probe tries common paths (`/blog`, `/blogs/news`, …) and a few homepage links.
- If no blog URL answered, blog schema metrics stay at zero for that site.
- No OpenRouter.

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

Aggregate metrics for this study are frozen under `research/benchmarks-2026/studies/faq-howto-schema-adoption/summary.json` in the product repository. The shared crawl pool lives at `research/benchmarks-2026/pool/results.jsonl`. We do not publish lead lists or emails. When you cite a figure, name the study title, the month (December 2026), and the **n** printed next to that figure.

Related free tools on SEOExpress.ai: the [AI crawler robots.txt checker](/tools/robots-checker), [llms.txt generator](/tools/llms-txt-generator), and [schema markup generator](/tools/schema-generator). Related Learn guides include [AI crawlers and robots.txt](/learn/ai-crawlers-robots-txt), [llms.txt explained](/learn/llms-txt-explained), and [schema markup](/learn/schema-markup-guide).

## Bottom line

FAQ/HowTo adoption on discoverable blogs is still limited in this pilot (**52** WordPress + **150** Shopify). Cite the platform tables when you argue for marking up real Q&A and tutorials — not for sprinkling schema everywhere.
