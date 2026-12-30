# Customer case study recruitment

Goal: publish **2–3 permissioned** customer stories with checkable before/after metrics on `/customer-stories/<slug>`. Until those arrive, the site shows **research findings** only (labelled as pilots, not testimonials).

## What we need from a customer

| Field | Example |
|-------|---------|
| Business type + city | Flower shop, Mong Kok |
| Platform | Shopify / WordPress / Wix / other |
| Date range | e.g. Sep 2026 – Dec 2026 |
| Metrics (at least one) | Search Console clicks, organic sessions, or AI mention panel counts from the product |
| Permission | Written OK to name the business (or use initials + city) and publish the numbers |
| Contact | Email of the person who can approve the draft |

Do **not** invent win rates, “2,000+ customers”, or fictional brands.

## Outreach email (ready to paste)

Subject: Short case study on SEOExpress.ai? (your numbers, your approval)

Hi {name},

We are publishing a few customer results pages with real before/after metrics (Search Console or AI mentions), and your shop is a strong fit.

If you are open to it, we would:

1. Pull the metrics you already see in the dashboard (or numbers you send from Search Console).
2. Write a short draft for your approval.
3. Publish only what you sign off — including whether we use your business name or a description only.

Reply with “interested” and we will send a one-page brief.

Thanks,  
SEOExpress research team  
SEOExpress.ai · hello@seoexpress.ai

## Tracker

| Priority | Customer / niche | Platform | Metrics available | Permission | Draft | Live slug | Notes |
|----------|------------------|----------|-------------------|------------|-------|-----------|-------|
| 1 | | | | | | | |
| 2 | | | | | | | |
| 3 | | | | | | | |

## After permission

1. Add a `kind: 'customer'` entry in `shared/utils/caseStudies.ts`.
2. Confirm metrics + sources on the page.
3. Link from home / scan only to real stories (never to illustrative demo brands as if they were customers).
