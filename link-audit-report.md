# Link & button audit — 5 Dec 2026

Scope: all 24 public pages, all 14 `/app` pages, shared header/footer/CTA/pricing components, desktop + mobile nav.

Method:
1. Static scan of every `to=`, `href=`, `navigateTo()`, `<button>`, `@click`, `<form>` and `#anchor` in `app/`.
2. Crawl of server-rendered public pages (`scripts/link-audit.mjs`): **756 links checked, 0 broken, 0 missing anchors.** Every internal route returns 200; there are no external links on public pages.
3. Live browser checks of pricing CTA and contact form.
4. Live `/app` pass (logged in as the jaydenbaby.com Starter account): all 14 `/app` pages + latest report. Every link target and `#anchor` checked against the rendered page, every button checked for an attached Vue click handler. Destructive buttons (log out, delete, cancel, scans) were inspected, not pressed.

Live `/app` result: every dead button below that appears for this account was confirmed dead in the browser, and no additional dead buttons were found. Buttons not visible for this account (e.g. "Track a keyword", "Add rival", "Schedule"/"Edit draft") only render in sample-data mode or after an action, and are confirmed dead from code. One new issue was found live (M11).

**Good news:** no 404s, no missing `#anchors`, no `href="#"` placeholders, every sidebar / dashboard tile / footer / header link goes to a real page and section, every `<form>` has a submit handler.

The problems are buttons that do nothing, buttons that fake success, and a few wrong destinations.

---

## High — user-facing and misleading

| # | Page | Element | File | Issue | Suggested fix |
|---|------|---------|------|-------|---------------|
| H1 | /contact | "Send message" form | `app/pages/contact.vue:17` | Shows "Thanks, we got your message" but sends nothing (verified live: zero network requests). Messages are lost. | Add `server/api/contact.post.ts` that stores/emails the message, or replace the form with `mailto:` links. |
| H2 | /pricing, / (pricing section) | "Start 7-day free trial" on each plan card | `app/components/PricingCards.vue:26` | All three plans go to `/#start` (home page form). The chosen plan and monthly/yearly toggle are thrown away. | Link to `/free-check?plan=<id>&cycle=<billing>` and have `scan.vue` preselect that plan. |
| H3 | / (Customer stories) | Video cards → modal | `app/pages/index.vue:725`, `:753` | Modal literally says "Video placeholder: add a YouTube or MP4 link". | Add real video URLs, or remove the play button and show the quote card only. |
| H4 | All public pages (header) | Language picker (English / 中文 / …) | `app/components/AppHeader.vue:50-58` | Only changes the label on the button; nothing on the site changes language. | Hide it until i18n exists, or link each option to `/languages`. |

## Medium — dead buttons (click does nothing)

All `type="button"` with no handler.

| # | Page | Button | File:line | Suggested fix |
|---|------|--------|-----------|---------------|
| M1 | /app (Home) | Invite teammate | `app/pages/app/index.vue:263` | Make it a `NuxtLink` to `/app/settings#team`. |
| M2 | /app/seo | Fix all automatically | `app/pages/app/seo.vue:88` | Link to `/app/report/<latest>#fixes`, or hide. |
| M3 | /app/seo | Track a keyword | `app/pages/app/seo.vue:225` | Hide, or add a simple add-keyword form like AI-visibility's. |
| M4 | /app/traffic | Add rival | `app/pages/app/traffic.vue:194` | Hide, or link to `/app/settings#preferences`. |
| M5 | /app/local | Ask customers for reviews | `app/pages/app/local.vue:125` | Hide or mark "Coming soon". |
| M6 | /app/content | Schedule / Edit draft (on generated draft) | `app/pages/app/content.vue:106-107` | Hide or mark "Coming soon". |
| M7 | /app/social | New post, Fill the gaps with AI, + Add (empty day) | `app/pages/app/social.vue:43`, `:49`, `:68` | Hide or mark "Coming soon". |
| M8 | /app/ads | Review & launch | `app/pages/app/ads.vue:70` | Hide or mark "Coming soon". |
| M9 | /app/pr | Write a pitch | `app/pages/app/pr.vue:67` | Hide or mark "Coming soon". |
| M10 | /app/reports | Create report, template cards, Share icon | `app/pages/app/reports.vue:32`, `:38`, `:52` | Template/Create could open the latest report; Share could copy the report URL. Otherwise hide. |
| M11 | /app/ai-visibility, /app (Home) | Section chips + sidebar "Share of voice", "Tracked questions", "Perception", "What AI reads"; Home tile "AI mention rate" → `#prompts` | `app/pages/app/ai-visibility.vue:166`, `:192`, `:216`; `app/utils/dashboard.ts:39-42`; `app/pages/app/index.vue:125` | **Found live.** When AI checks haven't run (here: "OpenRouter is not connected yet"), those cards are `v-if="v"` and not rendered, so 4 of 5 section links and the Home tile jump nowhere. | Always render the cards with an empty state ("Not measured yet"), or hide the chips/sidebar entries when `v` is empty. |

## Medium — fake actions (button appears to work, nothing is saved or sent)

These only flip local page state; reload and it's gone. The app layout does show a "sample numbers" banner on these pages, but the buttons themselves read as real actions.

| # | Page | Button | File:line |
|---|------|--------|-----------|
| F1 | /app/content | AI writer "Generate" — waits 1.4 s and returns a canned draft | `app/pages/app/content.vue:11-19` |
| F2 | /app/content | "Apply" on page suggestions | `app/pages/app/content.vue:160` |
| F3 | /app/local | Fix all listings, Approve & post (review reply), Profile AI agent switch | `app/pages/app/local.vue:34`, `:135`, `:80` |
| F4 | /app/apps | "Connect" on non-Google integrations; App store install/uninstall | `app/pages/app/apps.vue:87`, `:107` |
| F5 | /app/pr | Add journalist toggle | `app/pages/app/pr.vue:59` |
| F6 | /app/ads | Campaign Running/Paused toggle | `app/pages/app/ads.vue:84` |
| F7 | /app/reports | Email schedule on/off switches | `app/pages/app/reports.vue:76` |
| F8 | /app/ai-visibility | "Track" a new question (sample-data branch) | `app/pages/app/ai-visibility.vue:97` |

Suggested fix: decide per feature — either wire to an API, or label clearly ("Preview — coming soon") and disable.

## Low — wrong / weak destination or label

| # | Page | Element | File:line | Issue | Suggested fix |
|---|------|---------|-----------|-------|---------------|
| L1 | /login, /scan | Continue with Google / Facebook / LINE / Discord | `app/pages/login.vue:35`, `app/pages/scan.vue:87` | Four prominent buttons that only show "coming soon". | Hide until OAuth exists, or visually mark them "Soon". |
| L2 | /learn/shopify-guide, /wix-guide, /wordpress-guide | "Connect Shopify" / "Connect Wix" / "Connect WordPress" | `app/pages/learn/*-guide.vue` (PageCta `ctaLabel`) | Label promises an integration, goes to `/free-check` (website check). | Rename to "Check my Shopify store free" etc. |
| L3 | /app/traffic | Sidebar "Top pages" → `#pages` | `app/utils/dashboard.ts:50` vs `app/pages/app/traffic.vue:98` | With real data that card is titled "Top search words". | Rename section label or card. |
| L4 | /app layout | "Upgrade" (site limit banner) for users without billing permission → `/pricing` | `app/layouts/app.vue:314` | Sends a team member to the public marketing page. | Show "Ask your account owner to upgrade" instead. |

## Verified OK (no action)
- Header, mobile menu, footer: 21 unique routes, all 200.
- `/#faq`, `/#start`, `/terms#billing`, `/app/seo#health|rankings|keywords|backlinks`, `/app/settings#plan`, `/app/content#write|calendar`, `/app/pr#cited`, `/app/report/:id#fixes` — all anchors exist.
- All sidebar hubs and section anchors in `app/utils/dashboard.ts` match `id`s on their pages.
- Auth redirects (`middleware/auth.ts`, `guest.ts`), "Keep me logged in" (wired to `server/api/auth/login.post.ts`), forgot/reset password links, `mailto:` links on contact/careers.
- `/dashboard` (linked from How it works) is a real public demo page.
