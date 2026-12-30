---
title: "How AI assistants choose who to recommend"
description: "How ChatGPT, Gemini, Perplexity and Copilot decide which businesses and sources to name, the signals that matter, and what you can do about each one."
level: beginner
topic: geo
published: "2026-12-08"
updated: "2026-12-08"
readMinutes: 8
paths: ["ai:3"]
takeaways:
  - "No AI provider publishes an exact formula, so any claim of a guaranteed method is a guess. What we do know comes from how the systems are built and from provider documentation."
  - "Most answers combine a model's training with live web retrieval. For recommendations, retrieval from trusted pages usually decides who is named."
  - "The signals that consistently help: findable pages, clear quotable facts, agreement across independent sources, reviews, and fresh, specific content."
  - "You can influence all of these, and you can measure the result by asking the assistants directly."
faq:
  - q: "Can I pay to be recommended by an AI assistant?"
    a: "Not in the organic answer. Some AI products are testing or running advertising, which is labelled separately. Organic recommendations come from being a relevant, well-supported source."
  - q: "Why does ChatGPT recommend a competitor and not me?"
    a: "Usually because the competitor appears more often, and more consistently, in sources the assistant trusts: review sites, directories, local press and their own clear pages. Look at which sources the assistant cites and compare them with where you appear."
  - q: "Do I need to be on Wikipedia?"
    a: "No. Wikipedia is a frequently cited source for well-known entities, but most local and small businesses are recommended from reviews, directories, their own sites and local articles."
  - q: "Do AI answers change from day to day?"
    a: "Yes. Answers can vary by wording, location, time and model version. That is why measuring monthly and looking at trends works better than judging a single answer."
related: ["what-is-geo", "which-sources-ai-cites", "query-fan-out-ai-overviews", "measure-ai-visibility"]
cta:
  text: "See which AI assistants currently mention your business, and what they say, with a free check."
  button: "Check my AI visibility"
---

When someone asks an AI assistant "Who is the best accountant in Singapore?", it does not pick at random. But it also does not follow a public scoring formula. This guide explains what is known about how recommendations are produced, so you can focus effort where it counts.

::callout{type="warning" title="An honest note on certainty"}
AI providers do not publish how their assistants choose sources, and the systems change often. Everything below is based on provider documentation, how retrieval systems are generally built, and observed behaviour. Treat it as a well-informed map, not a rulebook.
::

## The two ways an assistant "knows" things

| Mechanism | How it works | How fast can you influence it? |
|---|---|---|
| **Training knowledge** | Patterns the model learned from a large body of text before release | Slow. Changes only with new model versions. |
| **Retrieval (live search)** | The assistant searches the web, reads pages, then writes an answer from them | Faster. Depends on being crawlable and quotable now. |

For questions with a "now" element (best, near me, price, open today), assistants lean on retrieval. That is why technical access and clear pages matter so much: see [AI crawlers and robots.txt](/learn/ai-crawlers-robots-txt).

## What happens when you ask for a recommendation

The exact steps differ by product, but the typical pipeline looks like this:

::process-steps
---
title: "From question to named businesses"
items:
  - title: "1. The question is understood"
    body: "The assistant works out what you want: the category, the place, any preferences such as price or style."
  - title: "2. It searches, often several times"
    body: "It may break your question into several searches (this is called query fan-out) such as best, reviews, prices and comparisons."
  - title: "3. It reads candidate pages"
    body: "It fetches pages from search results and extracts relevant passages."
  - title: "4. It checks for agreement"
    body: "Facts repeated across independent sources are more likely to be used than a claim made once."
  - title: "5. It writes an answer"
    body: "A model composes the answer, naming a few businesses and often linking sources."
---
::

Learn more about step 2 in [query fan-out and AI Overviews](/learn/query-fan-out-ai-overviews).

## The signals that appear to matter

| Signal | Why assistants use it | What you can do |
|---|---|---|
| **Findable, crawlable pages** | An unreadable page cannot be quoted | Allow search and AI crawlers; fast, clean HTML |
| **Clear, specific facts** | Easy to extract and verify | State services, prices, areas and hours in plain text |
| **Direct answers to questions** | Matches the form of the user's question | FAQ sections; short answers under question headings |
| **Agreement across sources** | Reduces the risk of repeating an error | Identical details on your site, profile and directories |
| **Reviews and ratings** | Evidence that real customers are satisfied | Ask for reviews; respond to them |
| **Mentions on trusted sites** | Independent confirmation that you exist and are good | Local press, industry lists, partners |
| **Freshness** | Prices and hours change | Update pages; show last-updated dates |
| **Structured data** | Machine-readable facts | [Schema markup](/learn/schema-markup-guide) |
| **Language match** | Questions in a language are best answered from that language's sources | Publish in your customers' languages |

## Which sources assistants tend to lean on

Studies by software vendors across 2025 reported that certain kinds of sources are cited again and again, such as reference sites, large discussion forums and video platforms, along with review sites and news. The exact ranking differs between studies, assistants and topics, and changes over time, so use these findings as a prompt to investigate your own market rather than as a fixed list. The method is in [which sources AI cites](/learn/which-sources-ai-cites).

| Source type | Typical role | Practical action for a small business |
|---|---|---|
| Your own website | Primary source for your facts | Make facts clear and complete |
| Google Business Profile and maps | Local facts, reviews | Complete and keep accurate |
| Review platforms | Social proof | Encourage genuine reviews |
| Directories and listings | Confirmation of name, address, phone | Keep details identical |
| News and local media | Independent mention | Pitch stories, sponsor local events |
| Forums and communities | Real opinions | Take part honestly, never fake reviews |
| Video | Explanations and demos | Publish helpful videos with text descriptions |

## An example

A dentist in Taipei wants to be named when someone asks for "a dentist near Daan who speaks English".

- **Findable:** the clinic page is crawlable and says "English-speaking dentists in Daan District, Taipei" in plain text.
- **Specific:** services, prices for common treatments and opening hours are listed.
- **Consistent:** the same name, address and phone number appear on Google Business Profile, a health directory and the clinic's social pages.
- **Reviews:** patients have left reviews mentioning English-language service.
- **Mentions:** a local expat guide lists the clinic.

Each item gives the assistant a reason to trust and repeat the recommendation. If any is missing, a competitor that has it may be named instead.

## Where the pipeline breaks for you

Every step in the pipeline above can fail. Finding the failing step tells you what to fix first.

| Step | How it fails | How to tell | Fix |
|---|---|---|---|
| **Question understood** | The assistant does not know your category or place | Answers name the wrong type of business | Use the plain words customers use, plus your city or district, in titles and headings |
| **Search** | Your pages never appear in the searches it runs | You are missing from normal search results too | Basic [SEO](/learn/what-is-seo): indexing, titles, content |
| **Read** | A crawler is blocked, or the page is slow or hidden behind scripts | Server logs or the [crawler checker](/tools/robots-checker) show blocks | Allow search crawlers; serve text in plain HTML |
| **Agreement** | Your details differ between sources | Different phone numbers, hours or addresses online | Make every listing identical |
| **Write** | You are found but a competitor has stronger proof | Competitors are named; you are not, though you rank | Reviews, third-party mentions, specific facts |

## Which signals matter most for which question

The balance changes with the question. This table is our editorial reading of how recommendation questions differ, not a measured weighting.

| Type of question | Example | Signals that probably weigh most |
|---|---|---|
| **Local "best near me"** | "Best ramen near Shibuya" | Business profile accuracy, reviews, local mentions, consistent address |
| **Comparison** | "Shopify vs Wix for a small shop" | Clear comparison pages, independent reviews, recent dates |
| **Price or availability** | "How much is a dental scale in Taipei?" | Prices in plain text, freshness, structured data |
| **How-to with a provider** | "Who can set up bookkeeping for a small café?" | Clear service pages, FAQs, case descriptions, credentials |
| **Brand lookup** | "Is [your brand] reliable?" | Reviews, news mentions, your own About page, consistent facts |

## Ranking the trust signals

Within your control, some actions help more than others for a small business. Scores are our editorial assessment of likely impact for local and service businesses, not a published formula.

::ranking-table
---
title: "Signals you can influence (editorial assessment)"
scoreLabel: "Likely influence"
headers: ["Effort", "Cost", "Time to show"]
rows:
  - name: "Crawlable pages with clear, specific facts"
    score: 92
    cells: ["Low", "Free", "Weeks"]
  - name: "Consistent name, address, phone and facts across sources"
    score: 88
    cells: ["Low", "Free", "Weeks"]
  - name: "Genuine reviews on the platforms customers use"
    score: 85
    cells: ["Medium", "Free", "Months"]
  - name: "Mentions in local media, directories and 'best of' lists"
    score: 80
    cells: ["Medium to high", "Free to low", "Months"]
  - name: "Direct question-and-answer content"
    score: 76
    cells: ["Medium", "Time", "Weeks to months"]
  - name: "Structured data"
    score: 66
    cells: ["Low to medium", "Free", "Weeks"]
  - name: "Fresh, dated updates"
    score: 60
    cells: ["Low", "Free", "Ongoing"]
note: "These are judgements built from provider documentation and observed behaviour. No provider publishes weights."
---
::

## How sure are we?

Honest labels help you decide how much to rely on each claim in this guide.

| Claim | Confidence | Basis |
|---|---|---|
| Modern assistants often combine training with live web retrieval | High | Provider documentation and visible source links |
| Blocking a provider's search crawler can prevent citation by that product | High | Provider crawler documentation |
| Facts repeated across independent sources are favoured | Medium | Retrieval design and observed behaviour; no provider formula |
| Reviews and local mentions influence local recommendations | Medium | Observed behaviour in tests; varies by product |
| Structured data directly raises recommendation odds | Low to medium | Helps machines read facts; no provider has confirmed a ranking effect for AI answers |
| Any exact ranking weight for a signal | Not known | Not published |

## What does not work

1. **Hidden text or tricks aimed at AI.** Instructions concealed in a page to manipulate AI answers are a form of manipulation. Search and AI providers work to detect and discount them.
2. **Fake reviews.** They are against platform policies and in many places against the law.
3. **Mass-produced thin pages.** Volume without substance gives assistants nothing worth quoting.
4. **Stuffing your brand name everywhere.** Repetition on your own site is not independent confirmation.

## How to check where you stand

Use the simple method in [measure your AI visibility](/learn/measure-ai-visibility): write the questions your customers ask, ask each assistant, record who is named and which sources are cited, then repeat monthly. For a faster first look, a [free AI visibility check](/free-check) shows whether AI assistants mention your business today.

## Next steps

1. Run the [AI crawler checker](/tools/robots-checker).
2. Make sure your key facts are in plain text and identical everywhere.
3. Add FAQs and [schema markup](/learn/schema-markup-guide).
4. Start tracking with [measure your AI visibility](/learn/measure-ai-visibility).
