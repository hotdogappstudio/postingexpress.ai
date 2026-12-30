---
title: "AI crawlers and robots.txt: which bots to allow or block"
description: "A reference table of GPTBot, OAI-SearchBot, ClaudeBot, PerplexityBot, Google-Extended and more, what each does, and ready-to-copy robots.txt rules."
level: intermediate
topic: technical
published: "2026-12-08"
updated: "2026-12-08"
readMinutes: 8
paths: ["ai:4"]
takeaways:
  - "AI companies run different crawlers for different jobs: finding sources to cite in answers, fetching a page on a user's request, and collecting data to train models. You can allow or block each one separately."
  - "If you want to be recommended, do not block the answer and search crawlers (for example OAI-SearchBot, Claude-SearchBot, PerplexityBot) or the normal search crawlers (Googlebot, Bingbot)."
  - "Blocking a training crawler such as GPTBot, ClaudeBot or Google-Extended is a separate decision and does not by itself remove you from AI answers or from Google Search."
  - "robots.txt is a request, not a lock. Check the result with the free checker, and check your firewall or CDN too."
faq:
  - q: "If I block GPTBot, will ChatGPT stop recommending me?"
    a: "OpenAI says its crawler settings are independent. GPTBot relates to training data, while OAI-SearchBot is used to surface sites in ChatGPT search. Blocking GPTBot alone should not remove you from search answers, but confirm in OpenAI's current documentation."
  - q: "Does blocking Google-Extended hurt my Google rankings?"
    a: "No. Google describes Google-Extended as a control for whether content is used for Gemini and certain AI uses. Google Search and AI Overviews rely on Googlebot."
  - q: "Do all crawlers obey robots.txt?"
    a: "Reputable crawlers do, but compliance is voluntary. User-initiated fetchers (where a person asks an assistant to open a page) may be treated differently by some operators. Use firewall or server rules if you need enforcement."
  - q: "Where does robots.txt go?"
    a: "At the root of your domain: https://yourdomain.com/robots.txt. Each subdomain needs its own file."
  - q: "How do I test it?"
    a: "Use our free AI crawler robots.txt checker, which reads your file with standard robots.txt rules and shows each bot's status."
related: ["llms-txt-explained", "how-ai-assistants-choose-who-to-recommend", "measure-ai-visibility", "what-is-geo"]
cta:
  text: "Not sure what your robots.txt allows? Check it in a few seconds with the free AI crawler checker."
  button: "Open the free checker"
  to: "/tools/robots-checker"
---

**robots.txt** is a plain-text file at the root of your website that tells crawlers which parts of the site they may fetch. For AI visibility it matters in a new way: some AI crawlers find sources to cite in answers, and if you block them, you are much less likely to be named.

::callout{type="tip" title="Check yours first"}
Use the [free AI crawler robots.txt checker](/tools/robots-checker) to see which of the bots below can reach your home page right now.
::

## The three jobs AI crawlers do

| Job | What happens | Blocking it means |
|---|---|---|
| **Search and answers** | The crawler indexes pages so the assistant can find and cite them | You are much less likely to be cited in that assistant's answers |
| **User-requested fetch** | A person asks an assistant to open a page, and a fetcher visits it | The assistant may be unable to read your page when asked |
| **Training** | Content is collected to build or improve models | Your content is not used for training (by crawlers that obey the rule) |

## Reference table of AI and search crawlers

Names and behaviour are as documented by each operator at the time of writing. Confirm with the operator's page before relying on them, because they change.

| User-agent token | Operator | Job | If your goal is to be recommended |
|---|---|---|---|
| `Googlebot` | Google | Search crawling, also the source for AI Overviews | Allow |
| `Bingbot` | Microsoft | Bing search, which feeds Copilot | Allow |
| `OAI-SearchBot` | OpenAI | Surface sites in ChatGPT search | Allow |
| `ChatGPT-User` | OpenAI | Fetch a page when a ChatGPT user asks | Allow |
| `GPTBot` | OpenAI | Collect training data | Your choice |
| `Claude-SearchBot` | Anthropic | Improve Claude search results | Allow |
| `Claude-User` | Anthropic | Fetch a page when a Claude user asks | Allow |
| `ClaudeBot` | Anthropic | Collect training data | Your choice |
| `PerplexityBot` | Perplexity | Index pages Perplexity can cite | Allow |
| `Perplexity-User` | Perplexity | Fetch a page when a user asks | Allow |
| `Google-Extended` | Google | Control token: use of content for Gemini and certain AI uses | Your choice (does not affect Search) |
| `Applebot-Extended` | Apple | Control token: use of content for Apple AI models | Your choice |
| `CCBot` | Common Crawl | Public web dataset used widely for model training | Your choice |
| `Meta-ExternalAgent` | Meta | Collect content for Meta AI models | Your choice |
| `Bytespider` | ByteDance | Collect content for ByteDance AI products | Your choice |
| `Amazonbot` | Amazon | Alexa and Amazon AI answers | Allow if relevant |

## Copy-and-paste rules for the three common goals

### Goal 1: be visible everywhere (and allow training)

This is also what you get with no robots.txt at all. Keep private areas blocked.

```text
User-agent: *
Disallow: /admin/
Disallow: /cart/
Disallow: /checkout/

Sitemap: https://yourdomain.com/sitemap.xml
```

### Goal 2: be cited in AI answers, but opt out of model training

```text
User-agent: GPTBot
Disallow: /

User-agent: ClaudeBot
Disallow: /

User-agent: Google-Extended
Disallow: /

User-agent: CCBot
Disallow: /

User-agent: Applebot-Extended
Disallow: /

User-agent: *
Disallow: /admin/
Disallow: /cart/
Disallow: /checkout/

Sitemap: https://yourdomain.com/sitemap.xml
```

The search and answer crawlers (OAI-SearchBot, ChatGPT-User, Claude-SearchBot, PerplexityBot and others) are not mentioned, so they follow the `*` rules and can read your public pages.

### Goal 3: block all AI crawlers

Only choose this if you do not want any AI product to use or cite your content, and accept that you will probably not be recommended.

```text
User-agent: GPTBot
User-agent: OAI-SearchBot
User-agent: ChatGPT-User
User-agent: ClaudeBot
User-agent: Claude-SearchBot
User-agent: Claude-User
User-agent: PerplexityBot
User-agent: Perplexity-User
User-agent: Google-Extended
User-agent: CCBot
Disallow: /
```

## Which choice fits your business?

| Business type | Typical choice | Reason |
|---|---|---|
| Local business, shop, restaurant, clinic | Goal 1 or 2 | You want to be found and recommended |
| Online shop | Goal 1 or 2 | Product facts in AI answers can bring buyers |
| Publisher with paid content | Goal 2 or 3 | Protect content value; weigh visibility cost |
| Private or members-only site | Goal 3 plus login | Keep content out of public indexes |

## The numbers behind robots.txt

Google documents exact limits for how it reads the file. Other crawlers may differ, but these are a safe baseline.

::stat-row
---
items:
  - value: "500 KiB"
    label: "Maximum robots.txt size Google reads. Rules after that point are ignored."
    source: "Google Search Central, robots.txt specification"
    url: "https://developers.google.com/search/docs/crawling-indexing/robots/robots_txt"
  - value: "24 hours"
    label: "How long Google generally caches your robots.txt, so a change can take up to a day to be noticed."
    source: "Google Search Central, robots.txt specification"
    url: "https://developers.google.com/search/docs/crawling-indexing/robots/robots_txt"
  - value: "50,000 URLs"
    label: "Maximum per sitemap file (or 50 MB uncompressed). Larger sites use several sitemaps."
    source: "Google Search Central, build a sitemap"
    url: "https://developers.google.com/search/docs/crawling-indexing/sitemaps/build-sitemap"
---
::

## What happens when robots.txt is missing or broken

How the file is served matters as much as what it says. This is how Google treats each response; other crawlers vary, so test the ones you care about.

| What your server returns for /robots.txt | What Google does | Risk for you |
|---|---|---|
| **200 with rules** | Follows the rules | None if the rules are right |
| **404 or another 4xx (not 429)** | Treats it as no file: no restrictions | Everything is crawlable, including private areas |
| **Redirects** (up to five hops) | Follows them; after that, treats as a 404 | A redirect loop silently removes your rules |
| **5xx or 429** | Pauses crawling for up to 12 hours, then uses the last good copy for up to 30 days | A broken server can stall crawling of the whole site |
| **Timeout or DNS error** | Generally stops crawling until fixed | Crawling and AI citation both stop |

## Where to change it on common platforms

Menus change, so look for the current name in your platform's help pages.

| Platform | Where robots.txt usually lives | Common trap |
|---|---|---|
| **WordPress** | A virtual file edited through your SEO plugin, or a real file in the site root | A security or privacy setting that discourages crawlers site-wide |
| **Shopify** | A generated file you can customise with a template | Assuming you cannot edit it, or breaking default rules when you do |
| **Wix** | Editable in the SEO tools area of your dashboard | Leaving a staging or "hide from search" setting on |
| **Squarespace** | Generated automatically, with limited editing | Using a site-wide search-visibility toggle by mistake |
| **Custom site or hosting** | A text file at the site root | Uploading it to a subfolder, where crawlers will not look |
| **Cloudflare or another CDN** | Not in robots.txt: in bot or AI-crawler settings | A one-click AI bot block that overrides what robots.txt allows |

## Mistakes ranked by damage

Our editorial ranking of how costly each mistake is for a business that wants to be found.

::ranking-table
---
title: "robots.txt and crawler mistakes (editorial assessment)"
scoreLabel: "Damage"
headers: ["How common", "How easy to spot"]
rows:
  - name: "Site-wide Disallow: / left from development or staging"
    score: 98
    cells: ["Common", "Easy with the checker"]
  - name: "CDN or firewall blocking AI and unknown bots"
    score: 90
    cells: ["Common", "Hard: invisible in robots.txt"]
  - name: "Blocking search crawlers (OAI-SearchBot, PerplexityBot) while meaning to block training"
    score: 84
    cells: ["Common", "Easy with the checker"]
  - name: "Server errors or redirect loops on /robots.txt"
    score: 78
    cells: ["Occasional", "Medium"]
  - name: "Rules in the wrong subdomain's file"
    score: 62
    cells: ["Occasional", "Medium"]
  - name: "File over 500 KiB, so late rules are ignored"
    score: 40
    cells: ["Rare", "Medium"]
---
::

## Rules that trip people up

1. **One group per user-agent.** A bot follows the most specific group that names it. If `GPTBot` has its own group, the `*` rules no longer apply to it.
2. **Order of rules does not decide.** The longest matching rule wins, and `Allow` wins a tie.
3. **A blank `Disallow:` allows everything.** `Disallow: /` blocks everything.
4. **Each subdomain needs its own file.** `shop.yourdomain.com/robots.txt` is separate.
5. **Do not rely on robots.txt for security.** Pages blocked by robots.txt can still be linked and seen by people.
6. **robots.txt blocks crawling, not indexing.** To keep a page out of search results, use a `noindex` rule on a page crawlers can reach.

## The other place bots get blocked: your firewall or CDN

Many sites block AI bots without a robots.txt rule. Security plugins, web application firewalls and CDNs can challenge or deny unknown bots, and some CDNs offer one-click AI-bot blocking that may be on by default for new sites. If the checker says "Allowed" but assistants still cannot read your pages, look at:

- Your CDN or firewall's bot or AI crawler settings.
- WordPress security plugins with bot protection.
- Hosting-level rate limits or country blocks.

## Verifying it worked

::process-steps
---
title: "A four-step check"
items:
  - title: "Open your robots.txt"
    body: "Visit https://yourdomain.com/robots.txt in a browser and read it. If you see an HTML page, the file is missing."
  - title: "Run the checker"
    body: "Use the free AI crawler checker to see each bot's status for your home page."
  - title: "Check your server logs"
    body: "Look for the crawler names in your logs to confirm they are visiting and getting normal responses."
  - title: "Test an assistant"
    body: "Ask an assistant with search to summarise a page on your site and see whether it can read it."
---
::

## Next steps

Read [llms.txt explained](/learn/llms-txt-explained) for the other file people ask about, and [how AI assistants choose who to recommend](/learn/how-ai-assistants-choose-who-to-recommend) for the bigger picture. The checker reads one file. A [free website check](/free-check) also shows which AI crawlers can read your site, along with its other technical issues.
