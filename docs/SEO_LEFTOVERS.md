# What was copied from SEOExpress.ai, and what happens to it

Asked for by the owner on 31 December 2026: PostingExpress.ai is only about social media posting. Parts of the copied code that do not help with that are set apart now, and **the owner decides at the end of the project** whether they are removed.

Each part is in one of three groups:

| Group | What it means |
|---|---|
| **Keep** | PostingExpress uses it. |
| **Separate** | Customers cannot see or open it. Its timed jobs do nothing. The code and the tables are still there. |
| **Decide later** | It works and is not SEO, or only its content is. The owner chooses. |

One switch does this: `SEO_FEATURES_LIVE` in `shared/utils/seoFeatures.ts` (off). `npm run test:seo-switch` checks that nothing in the "Separate" group answers, that new code does not use it, and that this list names every table.

**My advice for the end:** remove the "Separate" group once posting works and real customers use it. Until then it costs nothing, and parts of it may still be useful to read. Removing a table deletes its data for good, so that needs a clear yes from the owner.

## Customer dashboard

| Page | What it was | Group | Advice |
|---|---|---|---|
| `/app` (Home) | Scores of the website | Keep, new content | Shows the brands and the next step. The old page is `app/components/dash/SeoHome.vue`: remove at the end |
| `/app/brands` | New in PostingExpress | Keep | |
| `/app/settings`, `/app/billing`, `/app/switch` | Account, team, payment | Keep | The plans are rewritten in step 10 of the roadmap |
| `/app/review` | The customer writes a review of us | Decide later | Keep: every product needs reviews |
| `/app/ads` | "Coming soon" card | Keep | Stage 2 |
| `/app/social` | Turns SEO articles into posts | Separate (greyed "Coming soon" in the menu) | Its page goes. The network code under it is reused in steps 5 to 8 |
| `/app/seo` | Google rankings and website health | Separate | Remove |
| `/app/ai-visibility` | How AI assistants talk about a website | Separate | Remove |
| `/app/traffic` | Google Analytics and Search Console | Separate | Remove |
| `/app/local` | Google Business Profile | Separate | Remove. Google Business posts can come back as a network |
| `/app/content` | Articles for the website | Separate | Remove |
| `/app/pr` | AI PR | Separate | Remove |
| `/app/reports`, `/app/report` | SEO reports | Separate | Remove. Posting gets its own numbers in stage 2 |
| `/app/apps` | Blog, shop and Google connections | Separate | Remove. Social accounts get their own page |

## Public website

| Page | Group | Advice |
|---|---|---|
| Home, About, Contact, Careers, Languages, Login and password pages, Join, Terms, Privacy, Cancellation policy, Data deletion, Email pages, Payment | Keep | |
| Pricing, How it works, FAQ, Languages, About | Keep, rewritten for social posts on 31 December 2026 | The Pricing page of the SEO plans is kept as `app/components/SeoPricing.vue`: remove at the end. The old words of the others are in the git history |
| Terms, Privacy, Cancellation, Data deletion | Keep, with a version for social posts | The SEO version is still in the same files, behind the switch |
| `/free-check` | Closed on 31 December 2026 | "Get started" is `/start` now |
| `/scan` | Open by its address only, nothing links to it | It holds the only sign-up with a plan. Closed when the new sign-up works |
| `/customer-stories` | Decide later | The reviews stay. The SEO studies under it are separate |
| `/newsletter` | Decide later | Keep: useful for any product |
| `/learn` | Separate now, decide later | All guides are about SEO. The page itself is good: reopen it with the first guide about posting |
| `/integrations`, `/changelog` | Separate now, decide later | Reopen with the first social network, and with our own first news |
| `/results`, `/research`, `/tools`, `/dashboard` | Separate | Remove |

## Server addresses

| Address | Group | Note |
|---|---|---|
| `/api/account`, `auth`, `billing`, `brands`, `email`, `join`, `newsletter`, `resend`, `reviews`, `settings`, `stripe`, `support`, `team`, `usage`, `admin`, `cron` | Keep | |
| `/api/reports` (one address: stop a report email) | Keep for now | A person who has such an email can still stop it |
| `/api/site` | Keep | Its `quick-*` and `scan-lead` addresses belong to `/free-check` and go with it |
| `/api/sites` | Keep for now | The websites of an account. Signing up still adds one |
| `/api/scans`, `/api/articles` | Separate | Except `/api/scans/usage` and `/api/articles/usage`: Plan & billing counts with them until step 10 |
| `/api/ai-pr`, `/api/content`, `/api/content-setup`, `/api/connections`, `/api/embed`, `/embed`, `/api/fixes`, `/api/google`, `/api/learn`, `/api/tools` | Separate | Remove |
| `/api/social` | Separate for now | The addresses belong to the old page. `server/services/social` is kept for steps 5 to 8 |

## Timed jobs

All jobs are still called by Vercel (`vercel.json`). The separate ones answer "off" and do nothing.

| Job | Group | Note |
|---|---|---|
| `billing-renew`, `billing-ledger`, `trial-remind`, `plan-mail`, `switch-remind`, `usage-daily`, `signup-remind`, `broadcast-send` | Keep | The words of the trial and plan emails are rewritten in step 10. `plan-mail` and `switch-remind` also carry SEOExpress's own news about its new plans: that part must be taken out before the first real customer |
| `social-publish` | Keep | Nothing to send yet. Reused for posting |
| `autopilot-run`, `reports-send`, `scan-queue`, `scan-lead-remind`, `content-read`, `blogs-keep-alive`, `ai-pr-verify` | Separate | Remove |

## Useful code inside SEO folders

Kept and moved to a neutral place when a new function first needs it, not before:

- `server/services/scan/openrouter.ts`: the connection to the AI, with its cost record.
- The part of the scan that reads the pages of a website: for filling in the Brand Brain from a website (step 4).
- `server/services/content/image.ts` and `server/services/cover.service.ts`: making pictures.
- `server/services/social`: sending to networks. It is **not proven** in this product: no network has been connected or tested here.

## Database tables

| Group | Tables |
|---|---|
| **Keep**: brands | `workspaces`, `brands`, `brand_profiles`, `brand_facts`, `brand_rules`, `brand_markets`, `brand_suggestions`, `brand_ai_jobs`, `brand_pictures`, `campaigns`, `campaign_photos`, `campaign_network_pictures`, `campaign_templates`, `brand_posts` |
| **Keep**: accounts and team | `profiles`, `account_settings`, `account_members`, `account_suspensions`, `account_insights`, `customer_remarks`, `audit_log`, `signup_steps`, `signup_reminders` |
| **Keep**: payments | `subscriptions`, `billing_events`, `cancel_feedback`, `credit_balances`, `credit_ledger`, `action_uses`, `discount_codes`, `discount_redemptions`, `plan_surveys`, `plan_switches`, `site_slots`, `stripe_events`, `stripe_payouts`, `stripe_balance_txns`, `stripe_disputes`, `stripe_sync_state` |
| **Keep**: cost of AI | `ai_usage`, `ai_usage_daily`, `ai_cost_alerts`, `openrouter_activity`, `provider_bills` |
| **Keep**: staff and safety | `staff_accounts`, `staff_members`, `staff_sessions`, `staff_password_links`, `admin_audit_log`, `security_events`, `rate_counters`, `health_events` |
| **Keep**: email and support | `email_broadcasts`, `email_broadcast_recipients`, `email_broadcast_footer`, `email_optouts`, `support_tickets`, `support_ticket_replies`, `support_ticket_attachments`, `support_ticket_forwards`, `support_ticket_translations` |
| **Keep**: public website and marketing | `site_page_content`, `site_page_history`, `site_page_translations`, `site_media`, `site_media_folders`, `web_visits`, `web_visit_sources`, `marketing_spend` |
| **Keep**: posting (reworked in steps 5 to 8) | `social_accounts`, `social_posts` |
| **Decide later** | `site_reviews` (reviews), `newsletter_subscribers` (newsletter), `editor_articles` (guides for Learn), `sites` (the websites of an account: used by signing up and by the old plans) |
| **Separate**: scans | `scans`, `scan_pages`, `scan_previews`, `scan_leads`, `ai_mentions`, `site_insights`, `site_fix_status`, `site_code_consent` |
| **Separate**: articles and blogs | `articles`, `content_readings`, `site_content_profiles`, `site_connections` |
| **Separate**: Google | `google_connections`, `site_business_locations` |
| **Separate**: AI PR | `ai_citation_sources`, `pr_opportunities`, `pr_outreach_drafts`, `mention_checks`, `ai_pr_quota_uses` |

## Admin area

Customers never see it, so nothing was closed. AI articles, Editor, and the scan parts of System health and Costs stay in the menu and will simply have nothing new to show. My advice: hide them when the admin pages for posting are made.
