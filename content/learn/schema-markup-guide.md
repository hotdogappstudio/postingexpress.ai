---
title: "Schema markup guide: structured data for Google and AI"
description: "What schema markup (JSON-LD) is, which types to use for a business, product, FAQ or article, copy-paste examples, and how to test them."
level: intermediate
topic: technical
published: "2026-12-08"
updated: "2026-12-08"
readMinutes: 8
paths: ["ai:5", "platform:4"]
takeaways:
  - "Schema markup is a block of code that states facts about a page in a shared vocabulary (schema.org) so machines do not have to guess."
  - "JSON-LD is the format Google recommends. You paste it into the page and it does not change how the page looks."
  - "Start with Organization or LocalBusiness, then Product, Article and BreadcrumbList. Only mark up what is visible on the page."
  - "Schema does not guarantee rich results or AI mentions. Google now shows some types, such as FAQ and HowTo, only in limited cases."
faq:
  - q: "Do I need a developer to add schema?"
    a: "Not necessarily. You can generate the code with our free schema generator and paste it into your page or into your platform's custom code field. SEO plugins on WordPress and apps on Shopify can also add it."
  - q: "Does schema improve rankings?"
    a: "Google has said structured data is not a direct ranking factor, but it helps Google understand pages and can make you eligible for rich results. It also gives AI systems cleaner facts to read."
  - q: "Can I add schema for things not on the page?"
    a: "No. Google's guidelines require markup to match visible content. Marking up hidden or false information can lead to a manual action."
  - q: "Which type is best for a local business?"
    a: "Use LocalBusiness or a more specific subtype such as Restaurant, Dentist or Store, with address, phone, opening hours and your website."
  - q: "How do I test schema?"
    a: "Use Google's Rich Results Test for rich-result eligibility and the Schema Markup Validator at validator.schema.org for general syntax."
related: ["ai-crawlers-robots-txt", "llms-txt-explained", "how-ai-assistants-choose-who-to-recommend", "what-is-seo"]
cta:
  text: "Not sure which of your pages are missing schema? Run a free site check."
  button: "Check my site free"
---

**Schema markup**, also called structured data, is a small block of code that describes the facts on a page (who you are, what you sell, your opening hours, your prices, the questions you answer) in a vocabulary that search engines and AI systems share. The vocabulary is called schema.org, and the recommended format is **JSON-LD**.

Without schema, a machine has to infer from your text that "Open Mon to Fri 9 to 6" is opening hours. With schema, you say so directly.

## Why it matters for SEO and GEO

| Benefit | How schema helps |
|---|---|
| **Understanding** | Search engines and AI systems read your facts without guessing |
| **Rich results** | Some types make your result eligible for enhanced display, such as product price and rating |
| **Entity clarity** | Connects your pages to a single business or person, which supports AI recommendations |
| **Consistency** | One clear, structured source of truth for name, address, phone and URLs |

Schema is not magic. Google has said structured data is not a direct ranking factor, and no markup guarantees a rich result or an AI mention.

## What it looks like

This is JSON-LD for a local business. It sits in a script tag in the page and is invisible to visitors.

```html
<script type="application/ld+json">
{
  "@context": "https://schema.org",
  "@type": "CafeOrCoffeeShop",
  "name": "Blue Door Cafe",
  "url": "https://bluedoor.example",
  "telephone": "+852 1234 5678",
  "priceRange": "$$",
  "address": {
    "@type": "PostalAddress",
    "streetAddress": "12 Example Street",
    "addressLocality": "Mong Kok",
    "addressRegion": "Kowloon",
    "addressCountry": "HK"
  },
  "openingHours": ["Mo-Su 08:00-18:00"]
}
</script>
```

You can create this without writing code with the [free schema generator](/tools/schema-generator).

## Which type to use

| Your page | Schema type | Key properties |
|---|---|---|
| Whole company | `Organization` | name, url, logo, contact point, social profiles |
| Local business | `LocalBusiness` or a subtype | address, phone, opening hours, price range |
| Product page | `Product` + `Offer` | name, image, brand, price, currency, availability, reviews |
| Blog post or guide | `Article` (or `BlogPosting`) | headline, author, datePublished, dateModified, image |
| Page with Q&A | `FAQPage` | questions and accepted answers |
| Navigation trail | `BreadcrumbList` | position, name, URL for each level |
| Person (author) | `Person` | name, job title, profile links |
| Event | `Event` | name, start date, location, offers |
| Recipe, course, video | `Recipe`, `Course`, `VideoObject` | type-specific details |

## Three ways to write schema

| Format | What it is | Our view |
|---|---|---|
| **JSON-LD** | A separate script block, kept apart from your page layout | Recommended by Google; easiest to write, test and maintain |
| **Microdata** | Attributes added inside your visible HTML tags | Works, but is tangled with page design and hard to maintain |
| **RDFa** | Another attribute-based format | Rarely the right choice for a small site |

## Which schema first? Ranked for small businesses

Start at the top and stop when you run out of pages that fit. Scores are our editorial assessment of value for a typical small business site.

::ranking-table
---
title: "Schema types worth adding first (editorial assessment)"
scoreLabel: "Priority"
headers: ["Best for", "Effort", "Main benefit"]
rows:
  - name: "LocalBusiness (or a specific subtype)"
    score: 94
    cells: ["Shops, clinics, restaurants, services", "Low", "Clear name, address, phone, hours for search and AI"]
  - name: "Organization"
    score: 88
    cells: ["Every business", "Low", "One clear identity: name, logo, profiles"]
  - name: "Product with Offer"
    score: 84
    cells: ["Online shops", "Medium", "Price, availability and ratings machines can read"]
  - name: "BreadcrumbList"
    score: 70
    cells: ["Sites with several levels", "Low", "Cleaner path shown in results"]
  - name: "Article"
    score: 64
    cells: ["Blogs and guides", "Low", "Author and dates made explicit"]
  - name: "FAQPage"
    score: 58
    cells: ["Pages with real Q and A", "Low", "Describes Q and A to machines (rich result limited)"]
  - name: "Person (author)"
    score: 52
    cells: ["Expert-led content", "Low", "Supports trust and entity clarity"]
note: "Benefits for AI answers are plausible but not confirmed by any provider. Value for search depends on Google's current rich-result support."
---
::

## A product example

An online shop can describe one product like this. Every value must match what visitors see on the page.

```html
<script type="application/ld+json">
{
  "@context": "https://schema.org",
  "@type": "Product",
  "name": "Handmade ceramic mug, 350 ml",
  "image": "https://shop.example/images/mug.jpg",
  "brand": { "@type": "Brand", "name": "Example Studio" },
  "offers": {
    "@type": "Offer",
    "price": "180.00",
    "priceCurrency": "HKD",
    "availability": "https://schema.org/InStock",
    "url": "https://shop.example/products/ceramic-mug"
  }
}
</script>
```

## What to include, by page type

| Page type | Always include | Include when you have it | Leave out unless real |
|---|---|---|---|
| **Homepage** | Organization name, url, logo | Social profile links, contact point | Awards and ratings you cannot show |
| **Contact or location page** | LocalBusiness name, address, phone | Opening hours, price range, map link | Service areas you do not really cover |
| **Product page** | Product name, image, Offer price and currency | Brand, SKU, availability, reviews | Review ratings not visible on the page |
| **Guide or blog post** | Article headline, dates, author | Image, publisher | Authors who did not write it |
| **FAQ section** | Question and answer text exactly as shown | Link to the page section | Questions hidden from visitors |

## What Google still shows

Google changes which rich results it displays. Two common examples:

| Type | Status (check current Google documentation) |
|---|---|
| FAQ rich results | Since August 2023, shown only for well-known, authoritative government and health sites |
| HowTo rich results | Removed from Google Search in September 2023 |
| Product, Review snippets, Breadcrumb, Article | Still supported in many cases |

Even when a rich result is not shown, correct markup still describes your content to machines, and the visible FAQ and steps on the page remain useful to readers and to AI systems that read the page.

## Seven rules for good markup

::checklist
---
title: "Schema rules"
items:
  - "Mark up only what visitors can see on that page."
  - "Use the most specific type that fits (Dentist rather than LocalBusiness)."
  - "Fill the required and recommended properties for the type, and leave out what you do not know instead of guessing."
  - "Keep values identical to the page and to your other listings (name, address, phone, prices)."
  - "Use absolute URLs, and ISO dates (2026-12-08)."
  - "Keep it up to date when prices, hours or stock change."
  - "Validate before and after publishing."
---
::

## Common mistakes

| Mistake | Why it is a problem | Fix |
|---|---|---|
| Marking up content that is not on the page | Violates guidelines; risk of a manual action | Only describe visible content |
| Fake or self-written review ratings | Misleading and against guidelines | Use real, visible reviews only |
| Mismatched prices or hours | Confuses machines and customers | Generate schema from the same data as the page |
| Duplicate, conflicting blocks | Plugins and themes can both add schema | Keep one source per type; check the page source |
| Invalid JSON (missing comma or quote) | The whole block is ignored | Validate with the Schema Markup Validator |

## How to add it

| Platform | Options |
|---|---|
| Any site | Paste the script block in the page head or body, or in a "custom code" field |
| WordPress | An SEO plugin such as Yoast SEO or Rank Math, or a header-and-footer code plugin |
| Shopify | Many themes include product schema; for more, edit the theme or use an app |
| Wix | Use the SEO tools' structured data options or custom code, depending on plan |

## How to test

::process-steps
---
title: "Test in three steps"
items:
  - title: "Rich Results Test"
    body: "Paste your page URL or code into Google's Rich Results Test to see which rich results it is eligible for and any errors."
  - title: "Schema Markup Validator"
    body: "validator.schema.org checks syntax and vocabulary for any schema type, not just Google's."
  - title: "Search Console"
    body: "After Google crawls your pages, the Enhancements reports show errors and warnings across the whole site."
---
::

## Schema and AI answers: what we know and what we do not

Schema markup is often described as a shortcut into AI answers. The honest picture is more modest, and it helps to be clear about it before you invest time.

**What is solid.** Structured data makes the facts on a page unambiguous to any machine that reads it. A search engine can confirm that a number is a price and a date is an opening time. That reduces mistakes when your information is shown in maps, rich results and knowledge panels, which AI products often draw on.

**What is plausible but unconfirmed.** AI assistants read page text first, and no provider has published that structured data raises the chance of being named in an answer. The reasoning for adding it is that clear, consistent facts are easier to extract and to cross-check against other sources. Treat it as one inexpensive input, not a lever on its own.

**What is not true.** Markup does not make a weak page rank, it cannot add facts that are not on the page, and invented ratings can lead to penalties. If the visible page is thin or contradictory, perfect schema will not rescue it.

The practical conclusion is to write clear page text first and add schema to confirm it, so both say the same thing. Our free generator builds the most common blocks, and our site check flags pages that lack them.

## A five-step routine for a small site

1. **List your page types.** Most small sites have a homepage, a contact or location page, a handful of service or product pages, and a few guides.
2. **Match each type to one schema type** using the table above, starting with the highest-priority rows.
3. **Generate the code** with the [free schema generator](/tools/schema-generator), or let your SEO plugin or theme produce it. Fill every field from the page itself so values match.
4. **Test two ways.** Run the Rich Results Test for Google features and the Schema Markup Validator for general syntax. Fix errors first, then warnings that apply to you.
5. **Put a reminder in the calendar.** Review prices, hours and stock whenever they change, and run a full check every quarter.

## Next steps

Generate your first block with the [free schema generator](/tools/schema-generator), then read [how AI assistants choose who to recommend](/learn/how-ai-assistants-choose-who-to-recommend) to see where structured facts fit. Not sure which of your pages are missing schema? A [free website check](/free-check) looks at your whole site and tells you.
