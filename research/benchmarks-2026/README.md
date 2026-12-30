# Backlink benchmark studies (2026)

Ten HTTP-only AI-readiness pilots designed to earn editorial links. Shared crawl pool → per-study frozen `summary.json` → Editor Learn guides.

## Run

```bash
node scripts/fetch-storedetector-domains.mjs --out research/benchmarks-2026/pool/domains-storedetector.csv
node scripts/merge-benchmark-domains.mjs
node scripts/benchmark-studies.mjs --dir research/benchmarks-2026/pool --concurrency 3 --delay 800
node scripts/summarize-studies.mjs
node --env-file=.env scripts/publish-benchmark-studies.mjs
```

No OpenRouter. Resume-safe crawl via `results.jsonl`.

## Studies

| Slug | Focus |
|---|---|
| multi-platform-ai-readiness | Shopify vs WordPress vs Wix |
| asia-ai-crawler-readiness | HK / SG / MY / PH / IN |
| gptbot-vs-oai-searchbot | Training vs search confusion |
| llms-txt-quality-audit | Present vs useful llms.txt |
| schema-readiness-by-vertical | Beauty / fashion / electronics / food / B2B |
| publishers-vs-smb-ai-bots | Newsrooms vs shops |
| sitemap-robots-coherence | Sitemap declared vs reachable |
| faq-howto-schema-adoption | FAQ/HowTo on home + blog |
| asia-language-mismatch | html lang / hreflang vs market tag |
| ai-bot-block-templates | Template / CDN-style bot blocks |
