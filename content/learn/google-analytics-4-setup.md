---
title: "How to set up Google Analytics 4, step by step"
description: "Create a Google Analytics 4 property, add your website as a data stream, install the tag on Shopify, Wix or WordPress, and check that visits are counted."
level: beginner
topic: measurement
published: "2026-12-14"
updated: "2026-12-14"
readMinutes: 7
paths: ["platform:7"]
takeaways:
  - "Google Analytics 4 (GA4) is Google's free tool that counts every visit to your website and shows where each one came from."
  - "There are four steps: create a property, add your website as a web data stream, install the Google tag, and check the Realtime report."
  - "Analytics only counts visits from the day the tag is installed. It cannot show anything from before, so set it up early."
  - "Type your website address exactly when you create the data stream: PostingExpress.ai finds your property by that address."
faq:
  - q: "Is Google Analytics 4 free?"
    a: "Yes. The standard version is free, and it is all a small business needs."
  - q: "What is the difference between Search Console and Analytics?"
    a: "Search Console shows what happens on Google before the click: which searches showed your website. Analytics shows what happens after: every visit, from Google, social media, AI assistants, emails and anywhere else."
  - q: "What is a Measurement ID?"
    a: "It is the code of your web data stream. It starts with G- and is what you paste into Shopify, Wix or a WordPress plugin so they send visits to your property."
  - q: "How soon will I see visits?"
    a: "Google says data collection can take up to 30 minutes to begin. The Realtime report shows visits within minutes, and the full reports can take 24 to 48 hours."
  - q: "Can I see visits from before I installed the tag?"
    a: "No. Analytics starts counting on the day the tag is installed."
  - q: "What does PostingExpress.ai do with my Analytics?"
    a: "It only reads your numbers: visits, where they came from, and how many came from AI assistants such as ChatGPT and Perplexity. It never changes anything in your Analytics."
related: ["google-search-console-setup", "measure-ai-visibility", "what-is-seo", "seo-vs-geo"]
cta:
  text: "Want to know how your website looks to Google and AI assistants today? Paste your link and get a free check."
  button: "Check my site free"
---

**Google Analytics 4**, or GA4, is Google's free tool that counts the visits to your website and shows where each one came from: Google, social media, an email, or an AI assistant such as ChatGPT. This guide takes you from nothing to a working setup in four steps, and then shows how to connect it to PostingExpress.ai.

If your dashboard asked "have you already set up Google Analytics 4?", this is the page to follow. Come back and press Connect when you reach the last step.

## Search Console or Analytics: which one do I need?

Both. They answer different questions, and one Google sign-in connects both to PostingExpress.ai.

| | Google Search Console | Google Analytics 4 |
|---|---|---|
| **What it counts** | Searches on Google that showed your website | Every visit to your website, from anywhere |
| **Shows visits from AI assistants** | No | Yes |
| **Needs code on your website** | Only once, to prove you own it | Yes, the Google tag on every page |
| **Starts counting** | When you add your website to it | When the tag is installed |

If you have not set up Search Console yet, follow [our Search Console guide](/learn/google-search-console-setup) too.

## What you need before you start

| You need | Why |
|---|---|
| A Google account | Analytics belongs to a Google account. Use the same one as for Search Console if you can. |
| A published website | A tag on a hidden website has no visits to count. |
| Access to your website's admin | To paste your Measurement ID, or to install a plugin. |
| Your website address, exactly | It goes into the data stream in step 2. |

## Step 1: Create an account and a property

In Analytics, an "account" is your business and a "property" is one website.

::process-steps
---
items:
  - title: "Open Google Analytics"
    body: "Go to analytics.google.com and sign in. The first time, press Start measuring. If you already have an account, open Admin, press Create and choose Property."
  - title: "Name the account"
    body: "Use your business name. Leave the data sharing boxes as they are, or untick the ones you do not want. Skip this if you already have an account."
  - title: "Name the property"
    body: "Use your website's name. Choose your time zone and your currency: reports follow the time zone you pick here."
  - title: "Describe your business"
    body: "Choose your industry and business size, then what you want to use Analytics for. This only changes which reports Google shows first."
  - title: "Press Create"
    body: "Accept Google's terms. Google then asks you to add a data stream, which is step 2."
---
::

## Step 2: Add your website as a web data stream

A data stream is where the visits come from. For a website, it is a web stream.

::process-steps
---
items:
  - title: "Choose Web"
    body: "Google offers iOS app, Android app and Web. Choose Web."
  - title: "Type your website address"
    body: "Type the address your visitors use, for example www.example.com, and give the stream a name such as My website."
  - title: "Leave Enhanced measurement on"
    body: "It counts page views, scrolls and clicks on outside links for you, with nothing more to set up."
  - title: "Press Create stream"
    body: "Google shows the stream's details. Copy the Measurement ID: it starts with G-."
---
::

::callout{type="warning"}
Check the address in the data stream for typing mistakes. PostingExpress.ai looks through your Analytics properties for the one whose web stream has your website's address. If the address is different, we cannot find it.
::

To find the Measurement ID again later, open **Admin**, then **Data streams**, and press your stream.

## Step 3: Install the Google tag on your website

The tag is the small piece of code that tells Analytics about each visit. How you add it depends on what your website is built with.

### Shopify

::process-steps
---
items:
  - title: "Install Google & YouTube"
    body: "In the Shopify App Store, search for Google & YouTube and install it. It is Google's own free app."
  - title: "Start the Analytics setup"
    body: "Open the app from Sales channels. In the part that asks whether you only want to set up Google Analytics 4, press Get started."
  - title: "Choose your property"
    body: "Sign in with the Google account from step 1, pick your property from the list, press Connect and then Confirm."
---
::

Your store must be open to the public: Shopify says Analytics cannot count visits while the store is in private mode.

### Wix

Wix needs a Premium plan and your own domain connected before it can send visits to Analytics.

::process-steps
---
items:
  - title: "Open Marketing Integrations"
    body: "In your Wix dashboard, go to Settings and choose Marketing Integrations."
  - title: "Connect Google Tag"
    body: "Press Connect under Google Tag, then Add Google Tag ID."
  - title: "Paste your Measurement ID"
    body: "Paste the G- code from step 2, with no space before it, and press Save."
---
::

### WordPress

- **The quick way:** install the free **Site Kit by Google** plugin (Plugins, then Add New, then search for Site Kit). During its setup, tick the box to connect Google Analytics and choose your property. If Site Kit is already set up, open **Site Kit**, then **Settings**, then **Connect More Services**.
- **With another plugin:** many SEO and analytics plugins have a box for the Measurement ID. Paste the `G-` code there and save.

Use one way only. Two tags on the same website count every visit twice.

### Any other website

In Analytics, open **Admin**, then **Data streams**, press your stream, then **View tag instructions** and **Install manually**. Copy the whole piece of code and paste it right after the opening head tag on every page of your website. If you cannot edit the code yourself, send those instructions to whoever built the website.

## Step 4: Check that it works

1. Open your website in another tab or on your phone, and click through two or three pages.
2. In Analytics, open **Reports**, then **Realtime**.
3. Within a few minutes you should see at least one visitor: that is you.

Google says data collection can take up to 30 minutes to begin after the tag is installed, so wait a little before you worry.

::callout{type="tip"}
If your website shows a cookie banner, a visitor who does not accept is usually not counted. Analytics will then show fewer visits than you really had. That is normal.
::

## Step 5: Connect Analytics to PostingExpress.ai

1. In your PostingExpress.ai dashboard, press **Connect Analytics** in the setup steps, or **Connect** on the Integrations page.
2. Choose the same Google account you used in step 1.
3. On Google's permission screen, keep the Analytics box ticked and press **Continue**.

It is the same Google sign-in as for Search Console, so if you keep both boxes ticked, one sign-in connects both. We only read your numbers. We never change anything in your Analytics.

**Is the property in a different Google account?** Open Analytics with the account that owns it, go to **Admin**, then **Property access management**, add the email address of the Google account you connect to PostingExpress.ai, and give it the **Viewer** role. Viewer is enough, because we only read.

## What to expect afterwards

| When | What you see |
|---|---|
| Within 30 minutes | Your own visit in the Realtime report. |
| After 24 to 48 hours | The first full day in Analytics' standard reports. |
| In PostingExpress.ai | Your Traffic & Rivals page shows the last 28 days: every visit, where it came from, and how many came from AI assistants. |
| Never | Visits from before the tag was installed. |

## If something goes wrong

| Problem | Likely reason | What to do |
|---|---|---|
| Realtime shows nobody | The tag is not on the live website, or you refused the cookie banner | Check step 3 again, accept cookies on your own visit, wait 30 minutes |
| Every visit is counted twice | The tag was added in two places | Keep one, remove the other |
| PostingExpress.ai cannot find a property for your website | The data stream has a different address, or the property is in another Google account | Fix the address under Admin, then Data streams, or add your account as a Viewer |
| The numbers are much lower than you expect | Visitors who refuse cookies are not counted | Nothing: compare month with month, not with other tools |

## Your setup checklist

::checklist
---
title: "Google Analytics 4, set up"
items:
  - "I have an Analytics account and one property for my website."
  - "The web data stream has my website's exact address."
  - "The Google tag is installed once, on every page."
  - "I saw my own visit in the Realtime report."
  - "Analytics is connected to PostingExpress.ai with the same Google account."
---
::

## Next steps

With both tools connected, your dashboard shows what people search for and what they do when they arrive. To follow how often AI assistants name your business, which Analytics cannot see, read [how to measure your AI visibility](/learn/measure-ai-visibility). Not using PostingExpress.ai yet? See what the dashboard and the report look like in the [sample SEO and GEO report](/results).
