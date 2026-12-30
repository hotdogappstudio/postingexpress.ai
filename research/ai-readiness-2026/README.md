# AI readiness pilot (2026)

HTTP-only benchmark of Shopify storefronts for ChatGPT-related crawler access, `llms.txt`, and homepage schema.

**Published study:** [/learn/shopify-ai-readiness-pilot-100-stores](https://www.seoexpress.ai/learn/shopify-ai-readiness-pilot-100-stores)

Translations (Editor guide, `editor: true`) live in `content/learn/<lang>/shopify-ai-readiness-pilot-100-stores.md` for every live UI language. Rebuild via `research/ai-readiness-2026/learn-work/` if the English article changes in admin.

## Pilot headline (n = 100)

| Metric | Share |
|---|---|
| Blocks OAI-SearchBot (ChatGPT search) | 0% |
| Blocks GPTBot | 3% |
| Missing llms.txt | 4% |
| No homepage schema | 7% |

Source frame: public StoreDetector “Hong Kong” Shopify list; first 100 Shopify-confirmed stores we fully read (December 2026).

## Files

- `domains.csv` — candidate domains (source-tagged)
- `domains-verified-pilot.csv` — Shopify-confirmed pilot sample used in `summary.json`
- `results.jsonl` — one JSON object per checked domain (resumable)
- `summary.json` — frozen aggregate percentages for the published study
- `article.md` — English body published via Editor

## Run

```bash
node scripts/benchmark-ai-readiness.mjs --pilot 100 --concurrency 2 --delay 1200 --retry-failed --stop-at 100
node --env-file=.env scripts/publish-ai-readiness-study.mjs
```

Re-running the benchmark resumes from `results.jsonl`. No OpenRouter / full scans.
