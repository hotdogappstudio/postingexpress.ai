---
title: "We checked 100 Hong Kong–tagged Shopify stores for AI search readiness"
description: "Original pilot study: 100 Shopify storefronts from a public Hong Kong directory checked for OAI-SearchBot, GPTBot, llms.txt and homepage schema — with methodology and honest limits."
level: intermediate
topic: ecommerce
published: "2026-12-16"
updated: "2026-12-16"
readMinutes: 4
takeaways:
  - "In this 100-store pilot, 0% blocked OAI-SearchBot (ChatGPT search) in robots.txt."
  - "3% blocked GPTBot; 4% lacked llms.txt; 7% had no detectable homepage schema."
  - "Shopify platform defaults now supply Agent Instructions at /llms.txt for many larger stores."
  - "Technical crawler access is not the same as being recommended — still measure AI mentions separately."
faq:
  - q: "Does blocking GPTBot hide a store from ChatGPT search?"
    a: "Not by itself. OpenAI documents OAI-SearchBot for ChatGPT search and GPTBot for training. In this pilot we treat only an OAI-SearchBot block as “hard to surface in ChatGPT search.”"
  - q: "Is 100 stores enough?"
    a: "It is a pilot primary source, not a census. We state the sampling frame (Hong Kong–tagged StoreDetector list) and that some candidates could not be read because of rate limits."
  - q: "Did you use paid AI to score the stores?"
    a: "No. The batch job only downloads the homepage, robots.txt and llms.txt — the same class of free checks as our public tools."
related: ["ai-crawlers-robots-txt", "llms-txt-explained", "schema-markup-guide", "measure-ai-visibility", "shopify-guide"]
cta:
  text: "See whether your own robots.txt allows GPTBot, OAI-SearchBot and the other AI crawlers."
  button: "Open the free robots.txt checker"
  to: "/tools/robots-checker"
---

We ran a **pilot technical check** on 100 live Shopify storefronts tagged as Hong Kong in a public store directory. The question was simple: how many look “invisible” to ChatGPT based on three signals our own scanner already measures — crawler rules in robots.txt, an `llms.txt` file, and homepage schema markup.

The short answer is not the scare headline. **None of the 100 stores blocked OAI-SearchBot**, the crawler OpenAI documents for ChatGPT search. A few still block GPTBot (training), a few lack homepage schema, and a few have no `llms.txt`. Most of the sample already allows ChatGPT-related crawlers and ships structured data.

This is a pilot, not a census of every Asian Shopify store. Numbers below come only from stores we could fully read.

::stat-row
---
items:
  - value: "0%"
    label: "Share of the 100-store pilot that blocked OAI-SearchBot (ChatGPT search) in robots.txt."
    source: "SEOExpress.ai AI-readiness pilot, December 2026 (n=100 Shopify stores)"
  - value: "3%"
    label: "Share that blocked GPTBot (OpenAI training crawler)."
    source: "SEOExpress.ai AI-readiness pilot, December 2026 (n=100)"
  - value: "7%"
    label: "Share with no detectable schema markup on the homepage."
    source: "SEOExpress.ai AI-readiness pilot, December 2026 (n=100)"
---
::

## What we measured

We reused the same free, HTTP-only checks behind our public tools and pre-signup scan — no paid AI calls and no full customer GEO report.

| Signal | How we read it | Why it matters |
|---|---|---|
| **OAI-SearchBot** | robots.txt rules for the homepage path | OpenAI’s crawler for finding sites to cite in ChatGPT search |
| **GPTBot** | Same robots.txt reader | Training / model data collection — a separate decision from search |
| **ChatGPT-User** | Same robots.txt reader | Fetching a page when a person asks ChatGPT to open it |
| **llms.txt** | GET `/llms.txt`; count as present if the body is non-HTML and longer than 20 characters | A plain-text map some agents read; major providers have not all confirmed use |
| **Schema** | JSON-LD `@type` and microdata `itemtype` on the homepage | Helps machines understand the business, products and FAQs |

“Hard to surface in ChatGPT search” in this study means **OAI-SearchBot is blocked**. Blocking GPTBot alone is not treated as invisible to ChatGPT search — that matches OpenAI’s documented split between training and search crawlers, and the tip we already show in the product.

## How we built the sample

1. Took candidate domains from the public [StoreDetector Hong Kong Shopify list](https://storedetector.com/shopify-stores/hong-kong) (traffic-ranked table as of mid-December 2026).
2. Checked each candidate with our batch script (`scripts/benchmark-ai-readiness.mjs`): homepage, robots.txt, llms.txt, Shopify detection, schema types.
3. Kept stores where the platform detector confirmed **Shopify** and the homepage was readable.
4. Froze the first **100** Shopify-confirmed stores in candidate order as the pilot sample.

Country tags come from the directory, not from us inventing a market from the TLD. Some brands on that list sell internationally; treat “Hong Kong–tagged” as the sampling frame, not proof every merchant is only a local shop.

::callout{type="warning" title="Pilot limits"}
We could not include every candidate: some hosts rate-limited or challenged automated fetches (HTTP 429). The pilot is the first 100 Shopify stores we fully read, not a random draw of all 12,000+ HK-tagged stores in that index. Results may skew toward stores that answer a polite crawler.
::

## The results

### ChatGPT crawlers

| Bot | Allowed | Blocked |
|---|---|---|
| OAI-SearchBot | 100 (100%) | 0 (0%) |
| ChatGPT-User | 100 (100%) | 0 (0%) |
| GPTBot | 97 (97%) | 3 (3%) |

So in this readable sample, **ChatGPT search access is almost never turned off in robots.txt**. The remaining gap is elsewhere: content quality, citations, and whether assistants actually mention the brand when people ask — which is what a full AI visibility scan measures, not this technical pilot.

### llms.txt

| Present | Missing |
|---|---|
| 96 (96%) | 4 (4%) |

Spot checks showed many files are Shopify-style **“Agent Instructions”** for shopping agents (Shop skill / UCP), not a hand-written brand llms.txt. That is still a real `/llms.txt` response by our definition. It also means platform defaults now do a lot of the work that smaller merchants used to skip.

Major AI providers have not all confirmed that they use llms.txt when answering questions. Treat a missing file as a cheap fix, not as proof you are invisible.

### Homepage schema

| Any schema types found | None found |
|---|---|
| 93 (93%) | 7 (7%) |

Most storefronts already expose at least Organization (or similar) JSON-LD. The minority without homepage schema is the clearer technical miss in this pilot.

### Combined “weak on all three”

**0 of 100** stores blocked OAI-SearchBot **and** lacked llms.txt **and** lacked schema. The scary composite almost does not appear in this sample.

::bar-chart
---
title: "Share of the 100-store pilot with each gap"
unit: "%"
max: 100
items:
  - label: "Blocks OAI-SearchBot"
    value: 0
  - label: "Blocks GPTBot"
    value: 3
  - label: "Missing llms.txt"
    value: 4
  - label: "No homepage schema"
    value: 7
source: "SEOExpress.ai AI-readiness pilot, December 2026 (n=100 Shopify stores)"
---
::

## What this means for Shopify merchants

1. **Do not assume robots.txt is your main ChatGPT problem.** In this pilot it rarely was. Still verify with a checker — defaults and apps change.
2. **Check GPTBot separately** if you care about training opt-out. Three stores blocked it while leaving search crawlers open.
3. **Confirm schema on the real homepage**, not only in an app settings screen. Seven stores had none we could detect.
4. **llms.txt is widely present on larger Shopify stores now**, often via platform agent files. If yours is missing, generate one; if yours is generic, you can still improve the summary and links.
5. **Technical readiness ≠ recommendations.** Allowing crawlers and shipping schema does not guarantee ChatGPT will name you. Measure mentions with a fixed prompt list or a visibility scan.

## How to check your own store

- [AI crawler robots.txt checker](/tools/robots-checker) — GPTBot, OAI-SearchBot, ClaudeBot, PerplexityBot and more  
- [llms.txt generator](/tools/llms-txt-generator)  
- [Schema markup generator](/tools/schema-generator)  
- Background reading: [which AI crawlers to allow](/learn/ai-crawlers-robots-txt), [llms.txt explained](/learn/llms-txt-explained), [schema markup guide](/learn/schema-markup-guide)

## Methodology notes

- **Date of crawl:** 16–17 December 2026 (UTC).  
- **Reader:** same robots.txt logic as our free checker (RFC-style group and longest-match rules); Shopify detection from homepage HTML/headers (and DNS when needed); schema from homepage JSON-LD and microdata.  
- **No OpenRouter / no full site crawl** for this study — homepage-level signals only.  
- **Reproducibility:** aggregate metrics are frozen in `research/ai-readiness-2026/summary.json` in the product repo. We do not publish a lead list or emails.

We plan to grow the sample toward ~500 stores with the same script and publish an update if the mix of gaps changes.

## Bottom line

For journalists and operators looking for a primary source: **among 100 readable Hong Kong–tagged Shopify stores we checked in December 2026, 0% blocked ChatGPT’s search crawler, 3% blocked GPTBot, 4% lacked llms.txt, and 7% lacked homepage schema.** The interesting story is less “everyone is invisible” and more “the floor is rising on Shopify, so differentiation moves to content, citations and measured AI mentions.”
