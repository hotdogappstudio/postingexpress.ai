# Product Requirements Document (PRD)

## 1. Product vision
Build an AI Social Media Marketing Manager for small businesses and marketing teams across Asia.

Working positioning: **Your AI Marketing Team for Asia. One brand. Multiple local markets. Multiple social platforms.**

The product should help a business research, plan, create, localise, review, schedule and measure social content without needing a large marketing team.

**Only social media posting (decided by the owner on 31 December 2026).** PostingExpress is not an SEO product. The SEO parts copied from SEOExpress are switched off and listed in `docs/SEO_LEFTOVERS.md`; at the end of the project the owner decides whether they are removed. PostingExpress and SEOExpress are two completely different sites: no shared accounts, database, keys or Brand Brain.

## 2. Target customers
- Small and medium-sized businesses with limited marketing resources.
- Ecommerce and product brands.
- Businesses operating in one Asian market initially, with a path to multiple markets.
- Agencies and multi-brand operators as a later segment.

## 3. Core user journey
1. Create a workspace and brand.
2. Connect the business website and crawl approved public pages.
3. Build a persistent Brand Brain from website facts and user inputs.
4. Configure one or more Market Profiles (language, locale, audience, tone, vocabulary, cultural and legal constraints).
5. Connect supported social accounts.
6. Upload product/lifestyle images and optionally select website products.
7. Generate campaign ideas and platform-specific drafts.
8. Review, edit, comment and approve content.
9. Schedule or publish through supported platform APIs.
10. Review performance and use insights to improve future recommendations.

## 4. MVP scope
Prioritise a narrow, reliable workflow over a large feature list.

### P0 — MVP
- Authentication and workspace/brand management.
- Website URL onboarding and crawler with source URLs.
- Brand Brain editor: brand description, products/services, audience, voice, preferred style, prohibited terms/topics, factual claims and approved terminology.
- Market Profiles with language/locale, audience, tone, formality, CTA preference, vocabulary, hashtag guidance and local restrictions.
- Image upload and asset library.
- AI campaign/post generation using Brand Brain + Market Profile + platform requirements.
- Platform-specific variants from one campaign.
- Draft editing and approval workflow.
- Content calendar and scheduling queue.
- At least one social platform integration selected after API feasibility validation.
- Job status, retries, error messages and audit trail.
- Usage/credit accounting and basic subscription limits.

### P1 — After MVP validation
- Local trend research by target market, with source URL and publication date.
- Weekly content plan and AI recommendations.
- More social platform integrations.
- Image generation and carousel assistance.
- Basic performance analytics.
- Content repurposing from SEOExpress articles into social content.

### P2 — Later
- Short-form video generation.
- Unified social inbox and AI reply suggestions (human approval required).
- Competitor intelligence.
- Seasonal campaign planner.
- Product launch/promotion workflows.
- Multi-brand agency workspace and white-label features.
- Advertising creative studio and campaign assistance.

### Functions the owner asked for on 31 December 2026
The stage each one is built in is in `docs/ROADMAP.md`.

- **Brand Brain:** learns the business once and is used everywhere. Filled in by hand, or read from the website (home, about, products, services, blog, FAQ) and then checked by the owner. Holds sample posts the owner likes, and brand rules. What the AI learns from edits is asked first ("Would you like us to remember this?") and kept apart from the rules.
- **One-Click Campaign:** product photos become several campaign ideas; the chosen idea becomes a different version for each market and network, with the same facts, message and call to action. What the AI sees in the photo is kept apart from what the website says.
- **Research steps:** Trend Researcher, Content Strategist, Copywriter, Creative Designer, Brand and Compliance Reviewer, Publishing Manager. Six steps of one system, not six AIs running all day.
- **Weekly drafts:** a week of drafts is prepared and the owner is told they are ready to review.
- **Every suggestion says why** it is recommended, with its source link and date.
- **Smart calendar:** fills empty days with drafts, without repeating a topic.
- **Later:** results and what to post next, short videos from photos, competitor watch (public posts only), seasonal and promotion campaigns, one article turned into many posts, one inbox for comments and messages, ad pictures and texts, white label for agencies.

### One brand, several markets, several accounts
A market is a country or city with its own language and style, such as Hong Kong or Taiwan. A brand can work in two ways, and can mix them:

- One account for several markets. The owner chooses for that account: one shared version, or a separate post for each market.
- One account for each market (`brand.hk`, `brand.tw`, `brand.sg`, `brand.jp`). Each account is linked to its market once, and gets its version in the right language.

**One push:** the owner sees all versions on one screen and approves them once. Each account shows its own result. If one fails, only that one is tried again, so nothing is posted twice.

### Autopilot: the owner chooses each task
Every switch is off at the start and is set for each brand: choose topics, write the posts, make the pictures, choose the day and time, post without my OK, reply to comments and messages (later). "Full autopilot" turns on all that are available. A switch appears only when its function works.

What stays on, even in full autopilot:
- Brand rules. A post with a forbidden word, or a claim that is not in the product facts, waits for the owner.
- Only the account owner, or a member they allow, can turn on "Post without my OK", after a clear warning.
- One "Pause everything" button, and a daily limit for each account.
- Every automatic post is recorded, and the owner is told what went out.

## 5. AI workflow roles
Implement these as orchestrated workflows or specialised tasks, not necessarily separate autonomous agents or separate model subscriptions.

1. Trend Researcher — finds relevant local topics and records sources/dates.
2. Content Strategist — selects angles and maps content to goals.
3. Copywriter — drafts platform-appropriate content.
4. Creative Designer — creates image/visual briefs and optionally generates assets.
5. Brand & Localization Reviewer — checks factual consistency, brand rules, language and local tone.
6. Publishing Manager — validates platform requirements and schedules/publishes only after approval.

Human approval is required before public publishing by default. The only way around it is the autopilot switch "Post without my OK" (see section 4). The owner approves the final text and picture of every version; if either changes after approval, it must be approved again.

## 6. Brand Brain, Market DNA and Platform DNA
Separate three sources of instructions:

### Brand Brain
What the business is allowed and wants to say:
- Brand identity and positioning.
- Products/services and verified facts.
- Target audiences.
- Voice and tone.
- Approved claims and proof points.
- Forbidden words/topics and compliance notes.
- Preferred terminology and glossary.

### Market Profile
How the brand should communicate in a specific market:
- Language and locale/script.
- Audience segment and local context.
- Formality, warmth, humour and directness.
- Local vocabulary and terminology.
- CTA preferences and hashtag guidance.
- Currency, units, dates and local references.
- Holidays/events and market-specific restrictions.
- Human reviewer and approval requirements.

### Platform Profile
How content must be formatted:
- Character limits and media specifications.
- Platform-specific style and structure.
- Supported post formats.
- Hashtag and link behaviour.
- API publishing capabilities and limitations.

Generation flow:
`Brand Brain + Market Profile + Platform Profile + Campaign Brief -> Draft -> QA -> Human Approval -> Schedule/Publish`

Localisation must be transcreation, not literal translation. Adapt expression and context, but never invent product facts, ingredients, features, benefits, testimonials or regulatory claims.

## 7. Initial Asia market matrix
Treat this as a proposed starting matrix, not a fixed final language list:
- Japan — Japanese
- Mainland China — Simplified Chinese
- Taiwan — Traditional Chinese
- Hong Kong — Traditional Chinese; optional Cantonese-influenced written style
- South Korea — Korean
- Singapore — English, with optional Mandarin/Malay
- Malaysia — Malay and English, with optional Chinese
- Indonesia — Indonesian
- Thailand — Thai
- Vietnam — Vietnamese
- Philippines — Filipino and English

The product must support multiple language variants per market and multiple market profiles per brand.

**Checked on 31 December 2026:** SEOExpress has 10 languages, not 11: English, Traditional Chinese, Simplified Chinese, Japanese, Korean, Thai, Malay, Vietnamese, Indonesian and Filipino (`shared/utils/uiLanguages.ts`). A separate Hong Kong version was retired there; Hong Kong stays a market of its own here, written in Traditional Chinese.

**Decided on 31 December 2026:** the first content language is English. The first launch country is still open.

## 8. Regional platform strategy
Do not assume every platform is available or equally relevant in every market. Potential platform families include:
- Japan: Instagram, LINE, X, YouTube, TikTok
- South Korea: Instagram, YouTube, KakaoTalk, Naver
- Taiwan: Facebook, Instagram, LINE, YouTube
- Hong Kong: Instagram, Facebook, Threads, YouTube
- Singapore: Facebook, Instagram, LinkedIn, TikTok
- Malaysia: Facebook, Instagram, TikTok, YouTube
- Indonesia: Instagram, TikTok, YouTube, Facebook
- Thailand: Facebook, Instagram, LINE, TikTok
- Vietnam: Facebook, TikTok, YouTube, Zalo
- Philippines: Facebook, TikTok, Instagram, YouTube
- Mainland China: WeChat, Weibo, Xiaohongshu, Douyin

This is a planning list only. Validate local relevance, API access and publishing capabilities separately. China requires a distinct integration and operating strategy.

**First networks (decided on 31 December 2026):** Instagram, Facebook Pages, Threads and X. Since 1 January 2027 campaigns also write for LinkedIn and Pinterest, to copy by hand. TikTok follows in stage 2, with video. Every other network starts as "copy the post and publish it yourself". A network is opened only after its official rules and prices were checked and one real test post went out.

## 9. Product principles
- Human approval before publishing by default.
- Keep a clear distinction between sourced facts and AI-generated suggestions.
- Every trend research result should preserve source URL and date.
- Never fabricate product claims or citations.
- Show why a draft was generated and which brand/market rules were applied.
- Allow users to edit and override AI suggestions.
- Make unsupported publishing actions explicit; provide export/manual publishing fallback.
- Be transparent about AI usage, limits and credits.
- Design for multi-tenant security from day one.

## 10. Success measures
- Time from onboarding to first approved post.
- Percentage of AI drafts accepted with minor edits.
- Weekly active brands and connected accounts.
- Scheduled/published post success rate.
- Retention and paid conversion.
- AI cost per active brand and gross margin.
- Local-language quality ratings by market.
