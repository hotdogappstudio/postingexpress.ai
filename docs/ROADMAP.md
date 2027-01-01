# Development Roadmap

Approved by the owner on 31 December 2026. It replaces the earlier milestones 0 to 6.

## Done
- Copy of the SEOExpress code, renamed, with its own logo, database and white theme.
- Accounts, teams, payments, admin area, 10 languages.
- Workspaces and brands (Beta).
- New home page.

## First: separate the SEO parts
Everything that does not help with social posts is switched off with one switch (`shared/utils/seoFeatures.ts`) and listed in `docs/SEO_LEFTOVERS.md`. Nothing is deleted.

## Stage 1: from photo to approved post (the first version to sell)
1. Brand Brain, filled in by hand. **Built on 31 December 2026 (Beta).**
2. Market profiles: 11 markets, several per brand. **Built on 31 December 2026 (Beta).**
3. Photo library. **A first version was built on 31 December 2026: the pictures of a brand, inside each campaign.** A page of its own (`/app/library`) comes later.
4. Read the website with AI and fill in the same form, marked "Please check". **Built on 31 December 2026 (Beta), tried with a stand-in AI only (`npm run dev:fake-ai`).** *Needs an OpenRouter key of this project; until then the page says that it is not switched on.* Limits for now, the same for every plan: `shared/utils/brandAi.ts`.
5. Campaigns: photo, ideas, then a draft for each market and network (Instagram, Facebook, Threads, X, LinkedIn, Pinterest). **Built on 31 December 2026 (Beta), the AI tried with a stand-in only.** Writing posts by hand works without the AI. One picture for the whole campaign for now. **Added on 1 January 2027: a campaign can start with up to five photos of a product, and the AI reports what it sees beside what the brand's facts say. Four kinds of campaign (introduction, educational, lifestyle, promotional); a promotional post needs an offer that a person has confirmed. The posts stand in one tab for each network, with quick buttons for tone and hashtags, and a network can have a picture of its own. A campaign can be kept as a template and used again. LinkedIn and Pinterest joined as networks to copy to; a pin is copied in three parts (title, text, link).**
6. Approval, with "Approve all". **Built on 31 December 2026 (Beta).** An OK is for one text with one picture and goes away when either changes. "Approve all" leaves out posts that have something to check. Approving is a permission of its own (`posts.approve`: owner, admin, manager). The copied autopilot, which posts articles without asking, is replaced by the new switches.
7. Calendar, with copy-and-post by hand. **Built on 31 December 2026 (Beta).** No reminder is sent when it is time to post, and nothing is posted by itself yet.
8. Several accounts per network and one push to all of them, each network opened after one real test post. Then the switches "Choose the day and time" and "Post without my OK". *Needs a Meta developer app (reviewed by Meta) and an X developer account with paid credit.*
9. AI pictures. **Built with the campaigns (Beta), tried with a stand-in AI only.**
10. Plans, monthly AI limits, the new sign-up (`/start`) and the rest of the public website. *Needs the prices and the first customer group.*

Exit criteria: a customer turns a product photo into approved posts that are scheduled or published.

## Stage 2: autopilot
Trend research per market with sources and dates, weekly drafts, the remaining autopilot switches and "Full autopilot", results and learning, posting straight to LinkedIn and Pinterest, TikTok, competitor watch, short videos.

## Stage 3: agency
One inbox with suggested replies, ads, white label.

## At the end: decide on the separated SEO parts
Go through `docs/SEO_LEFTOVERS.md` with the owner. Only what the owner chooses is removed, after a backup, code first and database tables last.

## Site map

### Public website
| Address | What it is |
|---|---|
| `/` | Home (new layout done) |
| `/how-it-works`, `/languages`, `/faq`, `/about` | Rewritten for social posts (31 December 2026) |
| `/integrations` | Closed until the first network can be connected |
| `/pricing` | Says that the prices are not set yet, and what is included. New plans once the owner decides the prices |
| `/customer-stories`, `/learn` | Decide later (see SEO_LEFTOVERS.md) |
| `/start` | "Get started". For now a visitor leaves their email (it arrives in the admin Inbox, Sales). Later the new sign-up: brand name, website (optional), market, first photo |
| `/free-check` | Closed (31 December 2026) |
| `/scan` | SEO. Nothing links to it. Open by its address until the new sign-up works, because it holds the only sign-up with a plan |

### Customer dashboard
| Group | Pages |
|---|---|
| Overview | `/app` Home (what to post, what needs my OK, what is scheduled, how accounts do), `/app/approvals` |
| My brand | `/app/brands`, `/app/brands/[id]` Brand Brain (basics, products and facts, voice, rules, markets, learned), `/app/library` |
| Create | `/app/ideas`, `/app/campaigns`, `/app/campaigns/new`, `/app/campaigns/[id]` |
| Publish | `/app/calendar`, `/app/inbox` (stage 3) |
| Grow | `/app/analytics` (stage 2), `/app/ads` (stage 3) |
| Manage | `/app/channels` and `/app/autopilot` (in the menu as "Coming soon"), `/app/settings`, `/app/billing` |

### Admin
Same layout. Added later: Publishing (failed posts, broken connections), AI cost per brand and campaign on the Costs page, language quality results.

## Known change ahead
In the copied code a post belongs to a website and an article, and a website has one account per network (`social_accounts`, `social_posts`). At steps 5 to 8 a post must belong to a brand and a campaign, and a brand must hold several accounts per network, each linked to its markets.

## Build discipline
At each step:
1. Write acceptance criteria.
2. Implement a vertical slice.
3. Add unit/integration tests.
4. Run lint, typecheck and tests.
5. Review security and tenant isolation.
6. Update docs and migration notes.
7. Do not begin the next step until the current one works end-to-end.
