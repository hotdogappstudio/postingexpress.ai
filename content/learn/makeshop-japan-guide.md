---
title: "MakeShop Japan SEO and GEO guide: articles and fixes"
description: "Improve a MakeShop (makeshop.jp) shop's SEO and AI visibility: check it, paste articles into your shop's notices, and find each SEO setting."
level: intermediate
topic: ecommerce
published: "2026-12-30"
updated: "2026-12-30"
readMinutes: 5
takeaways:
  - "PostingExpress.ai checks a MakeShop shop from its address and shows where each fix goes in your MakeShop admin."
  - "MakeShop has no blog. The shop's notices work well for articles: each one gets a page and an address of its own."
  - "MakeShop gives other services no way to publish an article for you, so you paste each finished article in yourself."
  - "The sitemap has a switch in your admin. robots.txt and llms.txt have none, but you can make a page for each."
faq:
  - q: "Is this guide for MakeShop in Japan or in Korea?"
    a: "Japan: shops made with makeshop.jp. MakeShop in Korea (makeshop.co.kr) is a different company's system, with a guide of its own."
  - q: "Why can PostingExpress.ai not publish to MakeShop for me?"
    a: "MakeShop gives other services no way to add an article to a shop. Everything else works: the check, the fixes and the articles, which you paste in yourself."
  - q: "My shop still uses Basic mode. Does this guide work?"
    a: "The check, the articles and the SEO settings screens do. The steps that change your design are for Creator mode. MakeShop ends Basic mode on 31 March 2027, so plan your move first."
  - q: "Will pasting an article change my design?"
    a: "No. An article becomes one notice and takes your shop's own design."
related: ["makeshop-korea-guide", "any-website-guide", "asian-language-seo", "ai-crawlers-robots-txt"]
cta:
  text: "Check your MakeShop shop free and see what to fix first."
  button: "Check my site free"
---

MakeShop is a shop builder used by many online shops in Japan. This guide is for shops made with makeshop.jp. It shows how to use PostingExpress.ai with your shop: the check, the articles, which you paste into your shop's notices, and the fixes, each with its place in your MakeShop admin. For a shop in Korea, read the [MakeShop Korea guide](/learn/makeshop-korea-guide).

## What works on MakeShop Japan today

| What | How it works today |
|---|---|
| Full check and report | From your shop's address alone |
| SEO and GEO fixes | Each fix is written out for you, with the steps for your MakeShop admin |
| AI articles | Planned and written for you, each with its picture |
| Publishing | You paste each article into your shop's notices |

The [Integrations page](/integrations) compares what you get on each platform.

## Before you start

MakeShop's admin is in Japanese, so each screen is named here in English with its Japanese name beside it.

::callout{type="tip"}
MakeShop ends its older design mode, Basic mode (ベーシックモード), on 31 March 2027. If your shop still uses it, move to Creator mode (クリエイターモード) or No-code design (ノーコードデザイン) before you spend time on your design.
::

## Step 1: Check your shop

The [free website check](/free-check) needs only your shop's address. It shows your SEO and GEO scores, what to fix first, and the articles planned for your shop. To see one before you start, open the [sample SEO and GEO report](/results).

## Step 2: Copy a finished article

- Each article gets a date in your calendar and is written, with its picture, before that date. How many articles are written for you each month depends on your plan: see [plans and pricing](/pricing).
- Open the article in your dashboard. You can edit it first.
- In the Export box, press Copy as HTML.

## Step 3: Paste it into your shop's notices

::process-steps
---
items:
  - title: "Start a new notice"
    body: "In your MakeShop admin, go to Shop design (ショップデザイン), then Notices (お知らせの管理), and press Create a notice (お知らせを作成)."
  - title: "Type the title"
    body: "Type the article's title into the Subject box (件名). It holds up to 120 characters."
  - title: "Paste it as HTML"
    body: "Choose HTML input (HTML入力) and paste the copied article into the Text box (本文). Delete the title at its very top, so the page does not show it twice. The article's picture comes with it."
  - title: "Save and look"
    body: "Save the notice, then open it in your shop and check how it looks."
---
::

::callout{type="tip"}
In Creator mode, all your notices are listed at `/view/news/list`. Link to that page from your shop's menu or footer, so that visitors and search engines find your articles.
::

Back in PostingExpress.ai, switch on "I pasted it on my website" on the article's page. The article is then marked as published in your list.

## Step 4: Apply SEO fixes

PostingExpress.ai checks your pages and writes better titles, descriptions and image alt text for you, along with robots.txt lines, llms.txt and structured data. Open your to-do list, copy each fix and paste it into your MakeShop admin. Each one comes with the steps for where to paste it.

Most of them start in the same menu: Shop building (ショップ構築), then Settings (設定), then SEO, social and marketing (SEO・SNS・マーケティング).

| Fix | Where it goes |
|---|---|
| Homepage title and description | SEO settings (SEO設定): Other pages (その他のページ), then Apply individual settings (個別設定を適用する), then Top page (トップページ) |
| A product's title and description | Products (商品管理), then Product list (商品一覧), in the product itself |
| Sitemap | Sitemap settings (サイトマップの設定): switch it on and press Update (更新) |
| Structured data | Analytics tag settings (アクセス解析用のタグの設定), in the box for the head tag |
| robots.txt and llms.txt | A free page (フリーページ) for each, given its address under URL bulk settings (URL一括設定) |
| Headings | Shop design (ショップデザイン), then Template selection and editing (テンプレート選択・編集) |

::callout{type="tip"}
Before you change your design's HTML, copy the design set: click ⋮ on it and choose Copy as new (コピーして新規登録). MakeShop does not keep the version from before a save.
::

Once the sitemap is on, the file appears at `/sitemap.xml` within a day. Then submit it in Google Search Console: [see how](/learn/google-search-console-setup).

## Step 5: Help AI understand your shop

AI assistants answer questions like "where to buy green tea from Uji online". They need facts they can quote.

::checklist
---
title: "AI-ready MakeShop checklist"
items:
  - "Switch on Structured data (JSON-LD) output (構造化データ（JSON-LD）の出力), so product names, prices and stock can be read by machines. A design set from before 15 July 2026 may already hold that code, so check first that it is not added twice."
  - "Check that AI crawlers are not blocked with the free AI crawler checker."
  - "Show prices, delivery and return rules in plain text, not only in images."
  - "Write product names and descriptions the way your customers search for them."
  - "Publish articles that each answer one real customer question."
---
::

## Common questions

**Why can PostingExpress.ai not publish to MakeShop for me?** MakeShop gives other services no way to add an article to a shop. Everything else works: the check, the fixes and the articles, which you paste in yourself.

**My shop still uses Basic mode. Does this guide work?** The check, the articles and the SEO settings screens do. The steps that change your design are for Creator mode. MakeShop ends Basic mode on 31 March 2027, so plan your move first.

**Will pasting an article change my design?** No. An article becomes one notice and takes your shop's own design.

## Next steps

Check your shop, paste in your first article and work through your to-do list. Then read the [Asian-language SEO guide](/learn/asian-language-seo) and [AI crawlers and robots.txt](/learn/ai-crawlers-robots-txt).
