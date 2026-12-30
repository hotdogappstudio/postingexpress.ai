---
title: "GPTBot vs OAI-SearchBot: how often sites confuse training and search"
description: "Pilot (n=500): 3% blocked GPTBot while allowing OAI-SearchBot."
level: intermediate
topic: technical
published: "2026-12-16"
updated: "2026-12-16"
readMinutes: 4
takeaways:
  - "3% blocked GPTBot while allowing OAI-SearchBot (n=500)."
  - "1.8% blocked OAI-SearchBot."
  - "GPTBot opt-out is not the same as hiding from ChatGPT search."
  - "Template “block AI” lists often ignore the split."
faq:
  - q: "Does blocking GPTBot hide me from ChatGPT search?"
    a: "Not by itself. OpenAI documents OAI-SearchBot for ChatGPT search and GPTBot for training."
  - q: "What about ChatGPT-User?"
    a: "That token is used when a person asks ChatGPT to open a page. We report it separately in the table."
related: ["ai-crawlers-robots-txt", "llms-txt-explained", "measure-ai-visibility"]
cta:
  text: "See GPTBot and OAI-SearchBot verdicts for your domain."
  button: "Open the free robots.txt checker"
  to: "/tools/robots-checker"
---

OpenAI documents **GPTBot** for training / model data collection and **OAI-SearchBot** for finding pages to cite in ChatGPT search. Operators still mix them up in robots.txt. We measured how often that split appears in a mixed crawl of live sites.

::stat-row
---
items:
  - value: "3%"
    label: "Share that blocked GPTBot while still allowing OAI-SearchBot."
    source: "SEOExpress.ai GPTBot vs OAI-SearchBot pilot, December 2026 (n=500)"
  - value: "1.8%"
    label: "Share that blocked OAI-SearchBot (ChatGPT search crawler)."
    source: "SEOExpress.ai GPTBot vs OAI-SearchBot pilot, December 2026 (n=500)"
  - value: "4.8%"
    label: "Share that blocked GPTBot (training crawler)."
    source: "SEOExpress.ai GPTBot vs OAI-SearchBot pilot, December 2026 (n=500)"
---
::

## Results (n=500)

| Pattern | Share |
|---|---:|
| Both allowed | 95.2% |
| Blocks GPTBot, allows OAI-SearchBot | 3% |
| Blocks OAI-SearchBot, allows GPTBot | 0% |
| Both blocked | 1.8% |
| Blocks ChatGPT-User | 2.2% |

::bar-chart
---
title: "OpenAI crawler patterns"
unit: "%"
max: 100
items:
  - label: "Both allowed"
    value: 95.2
  - label: "Block GPTBot only"
    value: 3
  - label: "Block OAI-SearchBot only"
    value: 0
  - label: "Both blocked"
    value: 1.8
source: "SEOExpress.ai GPTBot vs OAI-SearchBot pilot, December 2026 (n=500)"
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

- Mixed pool of up to 500 live sites from commerce, publishers and curated lists.
- Homepage-path robots.txt verdicts using the same logic as our free checker.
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

Aggregate metrics for this study are frozen under `research/benchmarks-2026/studies/gptbot-vs-oai-searchbot/summary.json` in the product repository. The shared crawl pool lives at `research/benchmarks-2026/pool/results.jsonl`. We do not publish lead lists or emails. When you cite a figure, name the study title, the month (December 2026), and the **n** printed next to that figure.

Related free tools on SEOExpress.ai: the [AI crawler robots.txt checker](/tools/robots-checker), [llms.txt generator](/tools/llms-txt-generator), and [schema markup generator](/tools/schema-generator). Related Learn guides include [AI crawlers and robots.txt](/learn/ai-crawlers-robots-txt), [llms.txt explained](/learn/llms-txt-explained), and [schema markup](/learn/schema-markup-guide).

## Bottom line

In this **n=500** pilot, **3%** blocked training (GPTBot) while leaving ChatGPT search (OAI-SearchBot) open — the pattern that matches OpenAI’s documented split. Cite the table when you explain the difference.
