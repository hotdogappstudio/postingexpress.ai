# Plan limits and API cost model

SEOExpress.ai. Exported from the Cursor canvas on Dec 5, 2026. What each function costs per use, and how many of each fit inside every plan at a 25% API cost cap.

Prices were checked on OpenRouter on Dec 5, 2026 and will change. All article, image-count and DataForSEO figures are estimates until real `scans.cost_usd` data is checked (query at the end).

## 1. Decisions made so far

- Full scans: not cut and not made cheaper (20 questions, 2 runs stay).
- AI engines per full scan: 5 (ChatGPT, Gemini, DeepSeek, Perplexity, Claude). DeepSeek was added so the advertised claim is true.
- AI visibility check is part of the full scan only. There is no weekly or scheduled AI check.
- Article image: 1 image generated automatically, user picks the aspect ratio, 3 generations maximum per article including the automatic one.
- Image model: `x-ai/grok-imagine-image-2.0`, medium quality. Assumed 1K at about $0.06 per image (2K is $0.08).
- Generated images can be downloaded.
- Autopilot mode: after the user connects Shopify, Wix, WordPress and similar, articles and images are posted to the blog automatically. Publishing costs nothing; each autopilot article still pays for text and 1 image (no regenerations). It should count against the monthly article quota.
- Cost cap rule: all AI/API cost at most 25% of the plan price.

## 2. Current plans (from `shared/utils/plans.ts`)

| Plan | Monthly | Yearly (per month) | Sites | Seats | Articles | Full scans / 30 days | Quick refreshes / 30 days |
|---|---|---|---|---|---|---|---|
| Starter | $49 | $39 | 1 | 1 | 4 | 1 | 8 |
| Growth | $99 | $79 | 3 | 3 | 12 | 3 | 12 |
| Agency | $249 | $199 | 10 | 6 | 40 | 8 | 30 |

- Free trial: 7 days, 3 quick-refresh pre-scans (shared across sites), no full scans until the first payment. Worst case about $0.45 per trial that never pays.
- Hard spend caps per scan (`COST_CEILING`): full scan $6, quick refresh $0.50.
- Article quota (`articlesPerMonth`) is not enforced anywhere yet; the article writer is a mock page.

## 3. Unit costs

| Item | Estimated | Planning figure | Hard cap |
|---|---|---|---|
| Full scan (5 engines) | $4.90 | $5.50 | $6.00 |
| Quick refresh | $0.12 | $0.15 | $0.50 |
| Article text (typical / worst) | $0.12 / $0.15 | | |
| Image (medium, 1K) | $0.06 | | 3 per article |
| Article, text + 1 image | $0.18 | | |
| Article, text + 3 images | $0.33 ($0.39 at 2K) | | |
| Tracked question on all 5 engines (not planned) | $0.10 | | |

### Live OpenRouter prices used

| Model | Role | Input per 1M tokens | Output per 1M tokens | Extra |
|---|---|---|---|---|
| anthropic/claude-haiku-5.5 | Writes questions, reads answers, quick analysis, SEO/GEO check | $0.10 | $0.50 | Web plugin $0.01 per search |
| anthropic/claude-sonnet-5.5 | Full analysis x2, Claude engine, article outline and draft | $2.00 | $10.00 | Web plugin $0.01 per search |
| openai/gpt-6.2-sol | ChatGPT engine | $2.00 | $10.00 | Web plugin $0.01 per search |
| google/gemini-4-hydrogen | Gemini engine | $1.50 | $7.50 | Web plugin $0.014 per search |
| deepseek/deepseek-v4-pro | DeepSeek engine | $0.78 | $1.57 | Web plugin $0.01 per search (assumed) |
| perplexity/sonar-pro | Perplexity engine, article research | $3.00 | $15.00 | $0.005 per search |
| x-ai/grok-imagine-image-2.0 | Article cover image | n/a | n/a | $0.04 low 1K, about $0.06 medium 1K, $0.08 medium 2K per image; $0.01 per reference image |

### Full scan, bottom-up estimate

| Step | Calls | Per call | Subtotal |
|---|---|---|---|
| ChatGPT asks (web search) | 40 base, about 10 tie-breaks | $0.023 | $1.15 |
| Gemini asks (web search) | 40 base, about 10 tie-breaks | $0.024 | $1.20 |
| Claude asks (web search) | 40 base, about 10 tie-breaks | $0.023 | $1.15 |
| DeepSeek asks (web search) | 40 base, about 10 tie-breaks | $0.0134 | $0.67 |
| Perplexity asks (native search) | 40 base, about 10 tie-breaks | $0.018 | $0.90 |
| Haiku reads each answer | about 250 | $0.0002 | $0.05 |
| Question writing (Haiku) and 2 Sonnet analyses | 3 | n/a | $0.15 |
| DataForSEO: 2 keyword and up to 3 backlink calls | 5 | n/a | $0.10 (assumed, not checked) |
| **Total** | | | **about $5.40 with tie-breaks, $4.40 without** |

Assumes about 3,000 input tokens of injected web results and about 700 output tokens per engine answer, and a 25% tie-break rate (40 base asks per engine = 20 questions x 2 runs).

### Blog article, bottom-up estimate

| Step | Model | Tokens in / out | Cost |
|---|---|---|---|
| Research | perplexity/sonar-pro | 1.5k / 1.5k, plus $0.005 search | $0.032 |
| Outline | claude-sonnet-5.5 | 3k / 1k | $0.016 |
| Draft (about 1,500 words) | claude-sonnet-5.5 | 5k / 3k | $0.040 |
| SEO/GEO check, meta, FAQ, alt text | claude-haiku-5.5 | 5k / 1.5k | $0.001 |
| Subtotal | | | $0.089 |
| Planning figure, typical | adds about 35% for retries, longer posts and CJK languages | | $0.12 |
| Planning figure, worst | 2,000 words and one rewrite | | $0.15 |

## 4. Cost per plan at today's limits

Basis: planning scan costs ($5.50 full, $0.15 quick), medium 1K images at $0.06, cap = 25% of the yearly price per month.

| Plan | Price (yearly) | Cap | Scans | Article text | Images | Total | Share of price | Headroom | Max articles that fit |
|---|---|---|---|---|---|---|---|---|---|
| Starter (1 full, 8 quick, 4 articles) | $39 | $9.75 | $6.70 | $0.48 | $0.24 | $7.42 | 19% | +$2.33 | 16 |
| Growth (3 full, 12 quick, 12 articles) | $79 | $19.75 | $18.30 | $1.44 | $0.72 | $20.46 | 26% | -$0.71 | 8 |
| Agency (8 full, 30 quick, 40 articles) | $199 | $49.75 | $48.50 | $4.80 | $2.40 | $55.70 | 28% | -$5.95 | 6 |

### Article scenarios (same limits, planning scan cost)

| Plan | Cap | Typical, 1 image | Heavy, 2 images | Worst, 3 images |
|---|---|---|---|---|
| Starter | $9.75 | $7.42 (19%) | $7.70 (20%) | $8.02 (21%) |
| Growth | $19.75 | $20.46 (26%) | $21.30 (27%) | $22.26 (28%) |
| Agency | $49.75 | $55.70 (28%) | $58.50 (29%) | $61.70 (31%) |

### Scan cost basis comparison (typical articles, 1 image)

| Plan | Cap | Bottom-up scans ($4.90 / $0.12) | Planning ($5.50 / $0.15) | Hard caps ($6 / $0.50) |
|---|---|---|---|---|
| Starter | $9.75 | $6.58 (17%) | $7.42 (19%) | $10.72 (27%) |
| Growth | $19.75 | $18.30 (23%) | $20.46 (26%) | $26.16 (33%) |
| Agency | $49.75 | $50.00 (25%) | $55.70 (28%) | $70.20 (35%) |

### Cap based on the monthly price instead

Caps become $12.25 (Starter), $24.75 (Growth), $62.25 (Agency). At planning costs and typical articles all three plans fit: Starter $7.42 (15% of $49), Growth $20.46 (21% of $99), Agency $55.70 (22% of $249). The yearly price is the tighter test.

### Reading the result

- Starter fits comfortably.
- Growth is about $0.70 over the cap at planning costs, and it fits if the real full scan cost is the lower bottom-up estimate.
- Agency scans alone cost $48.50 against a $49.75 cap, leaving about $1.25 for articles. 40 articles add $7.20 to $13.20, so Agency is about $6 to $12 over at planning costs, and about on the cap at the bottom-up estimate.
- With full scans fixed, the levers left are: articles per plan, images per article, quick refreshes, and which price the cap is measured against. Agency also has 10 sites but only 8 full scans a month, so not every site can get a full scan each month.

## 5. Function walkthrough (to go through one by one)

Status: Live = works today. Mock = page exists but no backend. To build = does not exist yet. Decision column is for us to fill in.

### Costs money today

| Function | Status | What drives the cost | Cost per use | Limit | Decision |
|---|---|---|---|---|---|
| Full scan | Live | About 200 to 250 web-search AI answers across 5 engines, Sonnet analysis, DataForSEO | $4.90 estimated, $5.50 planning, $6 hard cap (little room) | 1 / 3 / 8 per 30 days | Keep (decided) |
| Quick refresh (no AI questions) | Live | DataForSEO calls dominate; Haiku analysis under $0.01 | $0.12 estimated, $0.15 planning, $0.50 cap | 8 / 12 / 30 per 30 days | |
| Trial pre-scan | Live | Same as a quick refresh | $0.15 each, max $0.45 per trial | 3 per trial, shared across sites | |
| AI visibility check | Live | Inside the full scan, no separate cost | $0 extra | Follows the full scan limit | Corrected on site (decided) |

### Free to run

| Function | Status | Driver | Cost | Limit |
|---|---|---|---|---|
| Search Console traffic | Live | Google API, 4 queries, 10 minute cache | $0 | None needed |
| Sites, seats, invites, billing, audit log | Live | Supabase only | About $0 | Sites 1 / 3 / 10, seats 1 / 3 / 6 |
| Website screenshots on landing and free-check | Live | Microlink and WordPress mshots, called from the browser | $0 to us (check Microlink free-tier limit) | None needed |

### To build: article suite

| Function | Status | Driver | Cost per use | Limit | Decision |
|---|---|---|---|---|---|
| Blog article writer (SEO + GEO) | Mock | Research (sonar-pro), outline and draft (Sonnet 5.5), SEO/GEO check (Haiku 5.5) | $0.12 typical, $0.15 worst | Today 4 / 12 / 40 (not enforced) | To decide |
| Article cover image | To build | grok-imagine-image-2.0 via OpenRouter `/api/v1/images` (a different endpoint from the existing chat client), medium quality | $0.06 per image; $0.06 to $0.18 per article | 3 generations per article, including the automatic one | Decided |
| Download article and image | To build | File download; storage and egress negligible | About $0 | None needed | Decided |
| Autopilot: auto-post to Shopify, Wix, WordPress and others | To build | CMS publish APIs are free; each article pays text + 1 image | $0.18 per article | Counts against the monthly article quota | Decided in principle |

### To build: other

| Function | Status | Driver | Cost per use | Limit |
|---|---|---|---|---|
| Content plan and topic ideas | Mock | One Haiku or Sonnet call per plan | About $0.01 to $0.03 per plan | Not yet set |
| Improve a page | Mock | Fetch page, Sonnet rewrite suggestions | About $0.03 to $0.06 per page | Not yet set |
| Extra tracked questions on a schedule (optional add-on, not planned) | Mock | Same engine calls as a full scan, repeated on a schedule | $0.10 per question on all 5 engines; 20 questions weekly is about $8 per month | Not offered unless we decide to |
| Automatic and accelerated backlink building | Mock | Outreach and verification; no pricing basis yet | Unknown | Not yet set |
| Social, Ads, AI PR, Local hubs | Mock | All mock pages today | Unknown | Not yet set |
| White-label reports, API, CMS webhooks | To build | PDF generation and API traffic; mostly engineering effort | About $0 | Agency only |

## 6. Open questions

1. Real scan cost: run the query below and replace the estimates. DataForSEO cost per scan (about $0.10) is an assumption.
2. Image resolution: 1K ($0.06) assumed. 2K is $0.08.
3. Growth and Agency are over the cap. Choose the levers: article count, images per article, quick refreshes, or accept a different cap basis (monthly price).
4. Whether to raise the full-scan `COST_CEILING` above $6. Estimated full scan with retries is about $5.40, and scans stop asking AI questions about $0.60 before the cap, so a higher real cost could cut a scan short.
5. Limits for content plan, improve-a-page, backlinks, social, ads, PR and local when they are built.
6. Whether to offer extra scan or article packs as top-ups.

## 7. Changes already made in the code

These were made on Dec 5, 2026 and have not been run or tested.

AI-check wording corrected (AI checks happen in the full scan only):
- `app/pages/pricing.vue`: Starter line now "AI visibility check included in every full scan"; Growth line now lists ChatGPT, Gemini, DeepSeek, Perplexity & Claude.
- `app/pages/how-it-works.vue`: two sentences corrected.
- `app/pages/learn/what-is-geo.vue`: removed "as it happens".
- `app/pages/app/reports.vue`: weekly summary renamed to come from the latest full scan.

DeepSeek added as a fifth engine:
- `server/services/scan/models.ts`: new `deepseek` engine (`deepseek/deepseek-v4-pro`, web plugin), `FIVE_ENGINES`, used for trial and full scans; `ALL_ENGINES` now equals it.
- `shared/utils/aiPlatforms.ts`: DeepSeek linked to the `deepseek` engine.
- `shared/utils/criteria.ts`, `app/pages/app/report/[id].vue`, `app/utils/dashboard.ts`: engine names updated.
- `shared/utils/plans.ts`: comments updated to about $5.50 per full scan.

Still inaccurate and not changed:
- `app/pages/scan.vue` line 155: "Track your rankings daily" (rankings only refresh when a scan runs).
- Landing page copy that lists Microsoft Copilot (no scan tests it).

## 8. Query for real scan costs

Run in the Supabase SQL editor and use the result to replace the estimates:

```sql
select level, count(*), round(avg(cost_usd)::numeric, 3) avg_cost, round(max(cost_usd)::numeric, 3) max_cost
from scans where status = 'done' group by level;
```

## 9. Where the interactive version is

The canvas (editable limits, scenario selectors, per-function decision dropdowns) is at:
`C:\Users\redha\.cursor\projects\c-HotDogAppStudio-Project1-GEOexpress-ai\canvases\plan-limits-cost-model.canvas.tsx`

Open it in Cursor beside the chat. This markdown file is a static copy of the same content.
