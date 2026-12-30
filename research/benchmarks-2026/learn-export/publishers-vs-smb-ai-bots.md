---
title: "Who blocks AI crawlers more: publishers or SMB shops?"
description: "Pilot: 62.9% of publishers vs 13% of SMB shops blocked at least one AI crawler we track."
level: intermediate
topic: technical
published: "2026-12-16"
updated: "2026-12-16"
readMinutes: 4
takeaways:
  - "Publishers any-AI block rate: 62.9% (n=35)."
  - "SMB any-AI block rate: 13% (n=100)."
  - "Training and search crawlers should be decided separately."
  - "Copying a publisher robots.txt onto a shop can be the wrong default."
faq:
  - q: "Are publisher blocks “wrong”?"
    a: "Not necessarily. Newsrooms often have licensing and training concerns. SMB shops usually optimize for discovery instead."
  - q: "Did you include Googlebot?"
    a: "We report Google-Extended separately. The any-AI rollup focuses on AI-oriented tokens beyond classic Googlebot/Bingbot."
related: ["ai-crawlers-robots-txt", "which-sources-ai-cites", "measure-ai-visibility"]
cta:
  text: "Check your allow and block rules for AI crawlers."
  button: "Open the free robots.txt checker"
  to: "/tools/robots-checker"
---

Newsrooms and independent publishers often debate AI crawling. SMB Shopify, WordPress and Wix sites usually want to be found. We compared block rates for major AI crawlers across both frames.

::stat-row
---
items:
  - value: "62.9%"
    label: "Publishers that blocked at least one non-Google/Bing AI crawler we track."
    source: "SEOExpress.ai publishers vs SMB pilot, December 2026 (n=35 publishers)"
  - value: "13%"
    label: "SMB shops that blocked at least one non-Google/Bing AI crawler we track."
    source: "SEOExpress.ai publishers vs SMB pilot, December 2026 (n=100 SMB)"
  - value: "42.9%"
    label: "Publisher GPTBot block rate."
    source: "SEOExpress.ai publishers vs SMB pilot, December 2026 (n=35)"
---
::

## Block rates

| Bot | Publishers (n=35) | SMB shops (n=100) |
|---|---:|---:|
| GPTBot | 42.9% | 4% |
| OAI-SearchBot | 25.7% | 3% |
| ClaudeBot | 57.1% | 7% |
| PerplexityBot | 42.9% | 6% |
| Google-Extended | 28.6% | 5% |
| CCBot | 57.1% | 9% |
| Any AI bot we track* | 62.9% | 13% |

\*Excludes treating Googlebot/Bingbot alone as an “AI block” in the any-AI rollup.

::bar-chart
---
title: "GPTBot block rate"
unit: "%"
max: 100
items:
  - label: "Publishers"
    value: 42.9
  - label: "SMB shops"
    value: 4
source: "SEOExpress.ai publishers vs SMB pilot, December 2026"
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

Aggregate metrics for this study are frozen under `research/benchmarks-2026/studies/publishers-vs-smb-ai-bots/summary.json` in the product repository. The shared crawl pool lives at `research/benchmarks-2026/pool/results.jsonl`. We do not publish lead lists or emails. When you cite a figure, name the study title, the month (December 2026), and the **n** printed next to that figure.

Related free tools on SEOExpress.ai: the [AI crawler robots.txt checker](/tools/robots-checker), [llms.txt generator](/tools/llms-txt-generator), and [schema markup generator](/tools/schema-generator). Related Learn guides include [AI crawlers and robots.txt](/learn/ai-crawlers-robots-txt), [llms.txt explained](/learn/llms-txt-explained), and [schema markup](/learn/schema-markup-guide).

## Bottom line

Publishers and SMB shops do not block AI crawlers at the same rates. In this pilot (**35** publishers vs **100** SMB), use the table when you explain why a “media default” robots.txt is a poor paste for a shop that wants AI referrals.
