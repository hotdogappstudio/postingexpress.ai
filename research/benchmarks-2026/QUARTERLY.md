# Quarterly HTTP benchmark schedule

Cadence for the authority roadmap: **one new (or refresh) HTTP pilot per quarter**, using the existing pipeline — no OpenRouter / no full customer scans.

## Pipeline (unchanged)

| Step | Command / path |
|------|----------------|
| Crawl pool | `node scripts/benchmark-studies.mjs --dir research/benchmarks-2026/<study-id>` |
| Summarise | Study-specific summarise script under `scripts/` (or extend `benchmark-studies` outputs → `summary.json`) |
| Write English Editor body | Study write script → Editor article draft |
| Publish | `scripts/publish-ai-readiness-study.mjs` (or current publish helper) |
| Translate | `scripts/learn-translations.mjs` out → agent translations → check → in |
| Catalogue | Add card to `shared/utils/researchStudies.ts` and pitch URL in `marketing/tools-backlink-outreach.md` |

Frozen aggregates live under `research/benchmarks-2026/` as `summary.json` per study.

## Upcoming slots

| Quarter | Window | Working title | Angle | Status |
|---------|--------|---------------|-------|--------|
| **Q1 2027** | 2027-01-05 → 2027-01-31 | Asia SMB AI-mention panel baseline | Fixed prompts × Asia-tagged Shopify/WordPress cohort; HTTP readiness + product mention metrics where customers opt in | **scheduled** |
| Q2 2027 | 2027-04-01 → 2027-04-30 | llms.txt quality refresh | Re-sample presence vs brand-map quality (sequel to Dec 2026 audit) | planned |
| Q3 2027 | 2027-07-01 → 2027-07-31 | Schema / FAQ by vertical refresh | Beauty, fashion, food, electronics, B2B | planned |
| Q4 2027 | 2027-10-01 → 2027-10-31 | GPTBot vs OAI-SearchBot re-measure | Same n≈500 frame; report drift | planned |

## Q1 2027 kickoff checklist

- [ ] Freeze candidate domain list (named sampling frame in the study)
- [ ] Run `benchmark-studies.mjs` with polite concurrency
- [ ] Lock `summary.json` before writing percentages into the article
- [ ] Publish Learn study + add row on `/research`
- [ ] Pitch study URL to SEOFOMO / This Week in AEO (see marketing outreach)

## Do not

- Invent mention win rates without product data
- Spend OpenRouter credit from agent sessions (HTTP-only pilots)
- Quietly change published n or % after journalists cite a URL — publish a dated refresh instead
