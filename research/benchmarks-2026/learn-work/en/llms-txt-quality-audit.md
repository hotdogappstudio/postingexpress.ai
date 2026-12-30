---
title: "llms.txt quality audit: present is not the same as useful"
description: "Pilot classifying 200 live llms.txt files: 64.5% Shopify-agent style, 32.5% brand maps."
level: intermediate
topic: technical
published: "2026-12-16"
updated: "2026-12-16"
readMinutes: 4
takeaways:
  - "64.5% of sampled files looked like Shopify agent instructions."
  - "32.5% looked like brand-style maps."
  - "25% of the wider live pool lacked llms.txt."
  - "Presence is not proof providers use the file."
faq:
  - q: "Is a Shopify agent llms.txt “bad”?"
    a: "It is still a real file. It may help shopping agents more than a hand-written brand map. Improve the summary and links if you want brand control."
  - q: "Do all AI systems read llms.txt?"
    a: "Not all providers have confirmed use. Treat it as optional clarity, not a ranking guarantee."
related: ["llms-txt-explained", "ai-crawlers-robots-txt", "schema-markup-guide"]
cta:
  text: "Build a clearer llms.txt for your important pages."
  button: "Open the free llms.txt generator"
  to: "/tools/llms-txt-generator"
---

Many sites now return something at `/llms.txt`. **Presence is not quality.** We classified up to 200 live files from our crawl into Shopify-style agent instructions, brand maps, short boilerplate, and other.

::stat-row
---
items:
  - value: "64.5%"
    label: "Share of sampled llms.txt files that look like Shopify / agent-instruction defaults."
    source: "SEOExpress.ai llms.txt quality audit, December 2026 (n=200)"
  - value: "32.5%"
    label: "Share that look like a brand-style map (headings + links / page list)."
    source: "SEOExpress.ai llms.txt quality audit, December 2026 (n=200)"
  - value: "0%"
    label: "Share that are very short boilerplate."
    source: "SEOExpress.ai llms.txt quality audit, December 2026 (n=200)"
---
::

## Classification (n=200 files present)

| Class | Share |
|---|---:|
| Shopify / agent instructions | 64.5% |
| Brand-style map | 32.5% |
| Short boilerplate | 0% |
| Other | 3% |

In the wider live pool (544 sites), **25%** had no qualifying `llms.txt` by our definition.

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

- Present = non-HTML body longer than 20 characters at `/llms.txt`.
- Classes are heuristic keyword / structure rules on the body text (not a human editorial grade).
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

Aggregate metrics for this study are frozen under `research/benchmarks-2026/studies/llms-txt-quality-audit/summary.json` in the product repository. The shared crawl pool lives at `research/benchmarks-2026/pool/results.jsonl`. We do not publish lead lists or emails. When you cite a figure, name the study title, the month (December 2026), and the **n** printed next to that figure.

Related free tools on SEOExpress.ai: the [AI crawler robots.txt checker](/tools/robots-checker), [llms.txt generator](/tools/llms-txt-generator), and [schema markup generator](/tools/schema-generator). Related Learn guides include [AI crawlers and robots.txt](/learn/ai-crawlers-robots-txt), [llms.txt explained](/learn/llms-txt-explained), and [schema markup](/learn/schema-markup-guide).

## Bottom line

Among **200** live `llms.txt` files in this pilot, **64.5%** looked like Shopify agent defaults and **32.5%** looked like brand maps. Cite the class mix, not only “has / has not.”
