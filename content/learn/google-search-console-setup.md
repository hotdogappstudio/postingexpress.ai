---
title: "How to set up Google Search Console, step by step"
description: "Add your website to Google Search Console, verify that you own it, submit your sitemap and ask Google to index your pages, on Shopify, Wix or WordPress."
level: beginner
topic: measurement
published: "2026-12-14"
updated: "2026-12-14"
readMinutes: 8
paths: ["platform:6"]
takeaways:
  - "Google Search Console is Google's free tool that shows which searches bring people to your website. Setting it up takes about 15 minutes."
  - "There are four steps: add your website, prove that you own it, submit your sitemap, and ask Google to index your most important pages."
  - "On Shopify and Wix the sitemap is at /sitemap.xml. On WordPress it is at /wp-sitemap.xml, or /sitemap_index.xml when an SEO plugin makes it."
  - "Do this before you connect Search Console to PostingExpress.ai, and sign in with the same Google account, so we can read your real Google numbers."
faq:
  - q: "Is Google Search Console free?"
    a: "Yes. It is free for any website, and you only need a Google account."
  - q: "Do I need Search Console for my website to appear on Google?"
    a: "No. Google can find a website without it. Search Console lets you see what Google found, tell Google about your sitemap, and ask for a page to be indexed sooner."
  - q: "How long until I see numbers?"
    a: "Google says data starts to appear a few days after you add a website. A new website with few visitors may show very little at first."
  - q: "Should I choose a Domain property or a URL prefix property?"
    a: "Either works with PostingExpress.ai. A URL prefix property is the easier one to verify on Shopify, Wix and WordPress. A Domain property covers every version of your address, but you have to add a record at the company where you bought your domain."
  - q: "Where is my sitemap?"
    a: "On Shopify and Wix, add /sitemap.xml to the end of your website address. On WordPress, try /wp-sitemap.xml, or /sitemap_index.xml if you use Yoast SEO or Rank Math."
  - q: "What does PostingExpress.ai do with my Search Console?"
    a: "It only reads your numbers: clicks, how often you were shown, and the searches and pages behind them. It never changes anything in your Search Console."
related: ["google-analytics-4-setup", "shopify-guide", "wix-guide", "wordpress-guide"]
cta:
  text: "Not sure what Google sees on your website today? Paste your link and get a free check."
  button: "Check my site free"
---

**Google Search Console** is Google's free tool for website owners. It shows which searches bring people to your website, how often your pages appear in Google, and whether Google has trouble reading any of them. This guide takes you from nothing to a working setup in four steps, and then shows how to connect it to PostingExpress.ai.

If your dashboard asked "have you already set up Google Search Console?", this is the page to follow. Come back and press Connect when you reach the last step.

## What you need before you start

| You need | Why |
|---|---|
| A Google account | Search Console belongs to a Google account. A free Gmail account is enough. |
| A published website | Google cannot verify a website that is hidden behind a password or a "coming soon" page. |
| Access to your website's admin | To paste one short line of code from Google, or to install a plugin. |
| Your website address, exactly | With `https://` and with or without `www`, the way it shows in the browser's address bar. |

::callout{type="tip"}
Use the Google account your business will keep. If a designer or an agency sets this up with their own account, ask them to add you as an owner afterwards.
::

## Step 1: Add your website as a property

Search Console calls each website a "property".

::process-steps
---
items:
  - title: "Open Search Console"
    body: "Go to search.google.com/search-console and sign in with your Google account."
  - title: "Press Add property"
    body: "It is in the list of properties at the top left. The first time you sign in, Google shows the form straight away."
  - title: "Choose a property type"
    body: "Google offers two: Domain and URL prefix. The table below helps you pick."
  - title: "Type your website address"
    body: "For URL prefix, type the full address with https://. For Domain, type only the name, such as example.com."
  - title: "Press Continue"
    body: "Google now shows the ways you can prove the website is yours. That is step 2."
---
::

| | URL prefix | Domain |
|---|---|---|
| **What you type** | `https://www.example.com` | `example.com` |
| **What it covers** | Only addresses that start exactly like that | Every version: with and without `www`, `http` and `https` |
| **How you verify** | Several ways, including a line of code in your website | Only a record at the company where you bought your domain |
| **Best for** | Shopify, Wix and WordPress owners who want the quick way | Owners who can change their domain's settings |

Both types work with PostingExpress.ai. If you are not sure, choose URL prefix and type the address exactly as your browser shows it when you open your home page.

## Step 2: Prove that the website is yours

Google needs proof before it shows you a website's numbers. How you give it depends on what your website is built with.

### Shopify

Your store must be open to the public first: Google cannot verify a store that still asks visitors for a password.

::process-steps
---
items:
  - title: "Copy the HTML tag"
    body: "On Google's verification screen for a URL prefix property, open HTML tag and press Copy. Leave this page open."
  - title: "Open your theme's code"
    body: "In your Shopify admin, go to Online Store. Next to your theme, open the menu and choose Edit code."
  - title: "Paste the tag"
    body: "In the Layout folder, open theme.liquid. Paste the tag on an empty line directly below the opening head tag, and press Save."
  - title: "Press Verify"
    body: "Go back to Search Console and press Verify. If Google shows an error, wait 15 minutes and press Verify again."
---
::

### Wix

Wix needs a Premium plan and your own domain connected before a website can be verified with Google.

- **The quick way:** in your Wix dashboard, open the SEO Setup Checklist, finish its first step and press **Connect to Google**. Wix adds your website to Search Console and submits your sitemap for you, so you can skip step 3.
- **By hand:** on Google's verification screen for a URL prefix property, open **HTML tag** and copy the tag. In your Wix dashboard, open **SEO & GEO**, scroll to **Tools and settings**, choose **Site Verification**, open **Google Search Console**, paste the tag and press **Save**. Go back to Search Console and press **Verify**.

### WordPress

- **The quick way:** install the free **Site Kit by Google** plugin (Plugins, then Add New, then search for Site Kit). Open Site Kit, press **Sign in with Google** and follow the steps. It proves the website is yours and adds it to Search Console for you.
- **By hand:** on Google's verification screen for a URL prefix property, open **HTML tag** and copy the tag. Most SEO plugins, including Yoast SEO and Rank Math, have a box for the Google verification code in their settings. Paste it there, save, then press **Verify** in Search Console.

### Any other website

If you can edit your home page's code, add a URL prefix property and open HTML tag: paste the tag inside the head section of the home page, publish, and press Verify.

If you cannot, choose a Domain property. Google gives you a short piece of text called a TXT record. Log in to the company where you bought your domain, add the record to the domain's DNS settings, and press Verify. Google says a new record can take up to two or three days to be seen, so try again the next day if it fails.

::callout{type="warning"}
Leave the tag or the record in place after you are verified. Google checks for it again from time to time, and you lose access if it is gone.
::

## Step 3: Submit your sitemap

A sitemap is a file that lists the pages of your website. Submitting it means telling Google where that file is. You do not upload anything.

### Find your sitemap address

| Your website is built with | The sitemap is usually at |
|---|---|
| Shopify | `/sitemap.xml` |
| Wix | `/sitemap.xml` |
| WordPress, with no SEO plugin | `/wp-sitemap.xml` |
| WordPress, with Yoast SEO or Rank Math | `/sitemap_index.xml` |
| Anything else | Try `/sitemap.xml` first |

Add that ending to your website address and open it in your browser, for example `https://www.example.com/sitemap.xml`. If you see a list of links, that is your sitemap.

Still not sure? Run your website through our free [AI crawler robots.txt checker](/tools/robots-checker). When your website names its sitemap, the result shows the address under "Sitemaps listed".

### Submit it

::process-steps
---
items:
  - title: "Open Sitemaps"
    body: "In Search Console, choose Sitemaps in the menu on the left, under Indexing."
  - title: "Type the sitemap address"
    body: "In the box called Add a new sitemap, type the ending you found, for example sitemap.xml. Google fills in the start of the address for you."
  - title: "Press Submit"
    body: "The sitemap appears in the list below. Its status turns to Success once Google has read it, which can take a few days."
---
::

You only do this once. Shopify, Wix and WordPress update the sitemap by themselves when you add a page, a product or a blog post.

## Step 4: Ask Google to index your important pages

The sitemap tells Google what exists. The URL Inspection tool lets you check one page and ask Google to visit it soon. Use it for your home page and a few pages that matter most, not for every page.

::process-steps
---
items:
  - title: "Paste a page address"
    body: "Paste the full address of the page into the search bar at the top of Search Console and press Enter."
  - title: "Read the result"
    body: "Google answers with URL is on Google, or URL is not on Google and the reason."
  - title: "Press Request indexing"
    body: "Google adds the page to its queue. Google says indexing can take up to a week or two, and a request is not a promise that the page will appear."
---
::

Do the same again whenever you publish an important new page or change one a lot.

## Step 5: Connect Search Console to PostingExpress.ai

Now the dashboard has something to read.

1. In your PostingExpress.ai dashboard, press **Connect Search Console** in the setup steps, or **Connect** on the Integrations page.
2. Choose the same Google account you used in step 1.
3. On Google's permission screen, keep the Search Console box ticked and press **Continue**.

We only read your numbers. We never change anything in your Search Console. If you want to know what information we collect from you, [click here](/privacy).

**Is the property in a different Google account?** Open Search Console with the account that owns it, go to **Settings**, then **Users and permissions**, press **Add user** and type the email address of the Google account you connect to PostingExpress.ai. The Restricted permission is enough, because we only read.

## What to expect afterwards

| When | What you see |
|---|---|
| The same day | The property exists and is verified. Reports are still empty. |
| After a few days | The first clicks and impressions appear in Search Console's Performance report. |
| Every day after that | Search Console's numbers usually run about 2 days behind, so today's visits show up the day after tomorrow. |
| In PostingExpress.ai | Your Home page and your Traffic & Rivals page show the last 28 days: clicks, impressions, top searches and top pages. |

## If something goes wrong

| Problem | Likely reason | What to do |
|---|---|---|
| Verification fails | The tag is not on the live home page yet, or the website is hidden behind a password | Publish the website, wait 15 minutes, press Verify again |
| The sitemap says "Couldn't fetch" | The address is wrong, or the website blocks Google | Open the sitemap address in your browser. If it opens, wait a few days: Google tries again by itself |
| The Sitemaps page will not let you submit | You are a user of the property, not an owner | Ask an owner to submit it, or to make you an owner |
| PostingExpress.ai says your website is not in Search Console | You connected a different Google account from the one that owns the property | Connect again with the right account, or add your account under Users and permissions |
| Everything is set up but the numbers are zero | The website is new, or Google has not shown it in any search yet | Give it a few weeks, and keep publishing helpful pages |

## Your setup checklist

::checklist
---
title: "Google Search Console, set up"
items:
  - "My website is added as a property and shows as verified."
  - "The verification tag or record is still in place."
  - "My sitemap is submitted and its status is Success."
  - "I asked Google to index my home page and my most important pages."
  - "Search Console is connected to PostingExpress.ai with the same Google account."
---
::

## Next steps

Search Console shows visits that come from Google. To see every visit, including the ones AI assistants send you, [set up Google Analytics 4](/learn/google-analytics-4-setup) as well. To understand what the numbers mean, read [What is SEO?](/learn/what-is-seo). Not using PostingExpress.ai yet? A [free website check](/free-check) shows how Google and AI assistants see your site today.
