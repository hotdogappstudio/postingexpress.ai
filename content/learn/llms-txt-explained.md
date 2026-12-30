---
title: "llms.txt explained: what it does and what it does not"
description: "What llms.txt is, how to write one, who actually reads it, and why it should be a small extra and not your main GEO strategy."
level: intermediate
topic: geo
published: "2026-12-08"
updated: "2026-12-08"
readMinutes: 5
paths: ["ai:6"]
takeaways:
  - "llms.txt is a proposed convention: a Markdown file at yourdomain.com/llms.txt that summarises your site for AI tools and links to your best pages."
  - "As far as we know, major AI providers have not confirmed they use it when answering questions, and Google has said it does not use it for Search."
  - "It is cheap to add and may help agents and developer tools that do read it, so it is a reasonable small extra, but it is not a ranking or recommendation lever."
  - "Clear pages, structured data and crawler access matter far more."
faq:
  - q: "Do ChatGPT, Gemini or Claude use llms.txt?"
    a: "We are not aware of confirmation from the major providers that they read llms.txt to choose answers, and Google has said it does not use it for Search. Some tools, coding assistants and agents do read it. Check provider documentation for current status."
  - q: "Is llms.txt the same as robots.txt?"
    a: "No. robots.txt tells crawlers what they may or may not fetch. llms.txt is a human and machine-readable summary that points to your most useful pages. It does not block or allow anything."
  - q: "Should I add it?"
    a: "It takes minutes and does no harm, so yes if you have time, but only after the basics: crawlable pages, clear facts, schema markup and AI crawler access."
  - q: "What is llms-full.txt?"
    a: "An optional longer companion file that contains the full text of key pages in one place, for tools that prefer to ingest everything at once."
related: ["ai-crawlers-robots-txt", "schema-markup-guide", "what-is-geo", "how-ai-assistants-choose-who-to-recommend"]
cta:
  text: "Create a clean llms.txt in two minutes with the free generator, then check your whole site."
  button: "Open the llms.txt generator"
  to: "/tools/llms-txt-generator"
---

**llms.txt** is a proposal, published by Jeremy Howard in September 2024 and described at llmstxt.org, for a simple Markdown file at the root of your website. It gives AI tools a short, clean summary of who you are and links to the pages that matter most, without the clutter of menus, scripts and ads.

## What the file looks like

```markdown
# Blue Door Cafe

> Specialty coffee and brunch in Mong Kok, Hong Kong. Open daily 8am to 6pm.
> Dine-in, takeaway and same-day delivery within Kowloon.

## Menu and prices
- [Drinks](https://bluedoor.example/drinks): espresso, filter and seasonal drinks
- [Brunch](https://bluedoor.example/brunch): all-day brunch menu

## Visit us
- [Location and hours](https://bluedoor.example/visit): address, map, opening hours
- [Delivery](https://bluedoor.example/delivery): areas, fees and cut-off times
```

The structure has four parts: a title, a one-paragraph summary in a quote block, optional details, then sections of links with short notes.

## Does it help? An honest assessment

| Question | What is known |
|---|---|
| Is it an official standard? | No. It is a community proposal. |
| Do major AI providers say they read it to choose answers? | Not that we are aware of. Check their documentation for updates. |
| Does Google use it for Search? | Google has said it does not. |
| Does anyone use it? | Some developer tools, coding assistants and agent frameworks fetch it to get documentation in a clean form. |
| Can it hurt? | Very unlikely, if the content is accurate and matches your site. |
| Is it worth the effort? | A small yes, after the fundamentals. |

::callout{type="warning" title="Do not oversell it"}
Be wary of anyone who sells llms.txt as a way to rank in ChatGPT. Assistants choose sources using search and quality signals, as explained in [how AI assistants choose who to recommend](/learn/how-ai-assistants-choose-who-to-recommend).
::

## llms.txt vs robots.txt vs sitemap.xml vs schema

| File or markup | Purpose | Audience | Effect |
|---|---|---|---|
| `robots.txt` | Allow or block crawling | All crawlers | Enforced by crawlers that obey it |
| `sitemap.xml` | List URLs you want crawled | Search engines | Helps discovery |
| `llms.txt` | Summarise your site and point to key pages | AI tools that read it | Optional, unconfirmed at most providers |
| Schema (JSON-LD) | Describe facts on a page in structured form | Search engines and AI systems | Helps machines read facts correctly |

See [AI crawlers and robots.txt](/learn/ai-crawlers-robots-txt) and the [schema markup guide](/learn/schema-markup-guide).

## How to write a good one

::checklist
---
title: "llms.txt checklist"
items:
  - "Use the business or site name as the single # heading."
  - "Write the summary as plain facts: what you do, where, for whom. No slogans."
  - "List only your most useful pages, not every page."
  - "Give every link a short note on what it contains."
  - "Use full URLs, and make sure every link works."
  - "Keep it accurate and update it when prices, hours or services change."
  - "Host it at the root so it opens at yourdomain.com/llms.txt."
---
::

You can build one without writing Markdown by hand using the [free llms.txt generator](/tools/llms-txt-generator).

## Where to put it on common platforms

| Platform | Typical approach |
|---|---|
| WordPress | A plugin that serves a plain-text file at the root, or upload via your host's file manager |
| Shopify | Shopify does not serve arbitrary root files, so use a URL redirect to a hosted file or an app that supports it |
| Wix | Use a URL redirect to a hosted file, or Wix's custom file options if available on your plan |
| Custom site | Place `llms.txt` in your web root |

Platform capabilities change, so check your platform's current options.

## llms.txt and llms-full.txt compared

| | llms.txt | llms-full.txt |
|---|---|---|
| **What it holds** | A short summary and a curated list of links | The full text of key pages in one file |
| **Size** | Small, a screen or two | Can be large |
| **Best for** | Every site that wants a clean entry point | Documentation, help centres and reference sites |
| **Risk** | Low | Duplicates content; must stay in sync with the site |
| **Small business verdict** | Worth adding after the basics | Usually unnecessary |

## Should you add one? A quick decision table

| Your situation | Add llms.txt? | Why |
|---|---|---|
| AI crawlers are blocked and you have not noticed | **Not yet.** Fix access first | A file nobody can reach does nothing |
| Facts on your pages are thin or inconsistent | **Not yet.** Fix the pages first | llms.txt only points to what exists |
| Solid basics, local or small business | **Yes, as a low-cost extra** | Ten minutes of work, little downside |
| Documentation, developer or software site | **Yes** | Developer tools are the main known readers |
| Large site with thousands of pages | **Yes, curated** | Highlight the 10 to 30 pages that matter |

## Where llms.txt mistakes happen

Our editorial ranking of the mistakes that make the file useless or misleading.

::ranking-table
---
title: "llms.txt mistakes (editorial assessment)"
scoreLabel: "Damage"
headers: ["Why it matters", "Easy to fix?"]
rows:
  - name: "Links to pages that are blocked, broken or redirected"
    score: 90
    cells: ["Sends tools to dead ends", "Yes"]
  - name: "Facts that disagree with your website"
    score: 86
    cells: ["Creates conflicting sources", "Yes"]
  - name: "Listing every page instead of the important ones"
    score: 70
    cells: ["Hides what matters", "Yes"]
  - name: "Marketing slogans instead of plain facts"
    score: 64
    cells: ["Nothing useful to quote", "Yes"]
  - name: "Never updating it"
    score: 62
    cells: ["Old prices and hours stay online", "Needs a reminder"]
  - name: "Hosting in a subfolder instead of the root"
    score: 55
    cells: ["Tools will not look there", "Yes"]
---
::

## Testing your file

::process-steps
---
title: "A three-step test"
items:
  - title: "Open it in a browser"
    body: "Visit yourdomain.com/llms.txt. You should see plain text, not a web page or an error."
  - title: "Click every link"
    body: "Each link should open the right page with a normal response, not a redirect chain or a login."
  - title: "Compare it with your site"
    body: "Check that prices, hours and addresses match the live pages, and use the checker to confirm the file is found."
---
::

## Priorities: what to do before llms.txt

1. Make sure AI search crawlers can reach your pages ([guide](/learn/ai-crawlers-robots-txt)).
2. Put your key facts in clear text on your pages.
3. Add [schema markup](/learn/schema-markup-guide).
4. Get consistent mentions on other trusted sites.
5. Then add llms.txt.

## Next steps

Create the file with the [free generator](/tools/llms-txt-generator), upload it, and confirm it opens with the [AI crawler checker](/tools/robots-checker), which also tells you whether an llms.txt is found. llms.txt is one small piece: a [free website check](/free-check) shows everything Google and AI assistants find on your site.
