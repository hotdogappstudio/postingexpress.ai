import { pageColumn, pageLine, pageList, pageTextItems, type PageTextDef, type PageTextList } from '../utils/pageText'

/**
 * The text of the FAQ page (app/pages/faq.vue). What is written here is "the original"; staff change it in the admin
 * area (Website → Pages → Text) and the page shows their version instead.
 *
 * These questions were the last section of the home page until December 2026. They moved to a page of their own,
 * with their wording unchanged, to make the home page shorter on a phone.
 */
export const faqText: PageTextDef = {
  path: '/faq',
  values: {
    aiChecks: 'how many AI assistants each plan asks in a full scan, taken from the plan settings'
  },
  sections: [
    {
      id: 'faq', name: 'Questions and answers', fields: [
        pageLine('faqEyebrow', 'Small line above the heading', 'FAQ'),
        pageLine('faqTitle', 'Heading', 'Frequently asked questions about PostingExpress.ai'),
        pageList('faqs', 'The questions', 'question', [pageColumn('q', 'Question'), pageColumn('a', 'Answer', 'text')], [
          { q: "I'm not good with computers. Can I still use PostingExpress.ai?", a: 'Absolutely. If you can manage your Shopify, SHOPLINE, Wix or WordPress shop, you can use PostingExpress.ai. Type your website, click a button, and we handle the rest. Our support team is happy to help on WhatsApp or LINE too.' },
          { q: 'Is it harder to use than my Shopify or Wix admin?', a: 'No, it feels the same. Approving an article is like adding a product, the to-do list is like your store setup guide, and the dashboard is like checking your orders. Most owners finish setup in about 10 minutes.' },
          { q: 'Do I need to install anything or touch any code?', a: 'No code and no plugin. To publish articles to your blog, you copy a key from your Shopify, Wix or WordPress admin and paste it into PostingExpress.ai once. We show you where to find it, step by step. Your theme and design stay exactly the same.' },
          { q: "Can't I do this myself with Google, AI and free tools?", a: "You can, but it takes a lot of time. Doing SEO and GEO yourself means researching keywords, checking your site for problems, writing articles every week, and asking five different AI assistants about your business, all month after month. Free tools only hand you data and leave the work to you. PostingExpress.ai does that work for you automatically and turns it into a simple to-do list, so you don't need to hire extra staff or learn SEO. Spend your time on sales and marketing, and leave the data work to us." },
          { q: 'Will PostingExpress.ai change my store design or products?', a: "Never without your OK. We publish articles to your blog and suggest fixes, and you decide which ones to apply. Your theme, prices and checkout aren't touched." },
          { q: 'Can my staff help manage it?', a: 'Yes. Invite team members from Settings, just like adding staff accounts in your store admin, and choose what each person can see and do.' },
          { q: 'What is SEO and GEO, in simple words?', a: 'SEO means showing up on Google when people search. GEO means showing up when people ask AI assistants like ChatGPT or Gemini for recommendations. PostingExpress.ai takes care of both for you.' },
          { q: 'What is AEO? Is it different from GEO?', a: 'AEO means answer engine optimization: being the answer that Google or an AI assistant gives when someone asks a question. It is another name for the work we call GEO, and the steps are the same, so PostingExpress.ai already does it for you. Our guide [What is AEO?](/learn/what-is-aeo) explains it in plain words.' },
          { q: 'Which AI assistants do you track?', a: 'ChatGPT, Gemini, Perplexity, Claude, DeepSeek, Meta AI and Grok. You choose which ones each full scan asks: {aiChecks}. Every question is asked at least twice, and the report shows where you are mentioned and where competitors beat you.' },
          { q: 'Which website platforms do you support?', a: 'We can check any website. Articles publish straight to Shopify, Wix and WordPress blogs (WooCommerce included), and SHOPLINE is coming soon. On any other platform you can copy each article and paste it in.' },
          { q: 'How soon will I see more visitors?', a: 'Most shop owners see the first improvements within 4–8 weeks, and growth keeps building month after month. Google and AI need a little time to notice your new content. Because good results take time, the sooner you start, the bigger the head start you get over your competitors.' },
          { q: 'Will the articles sound like me? Can they be in my language?', a: 'Yes. PostingExpress.ai learns your writing style from your website. You can choose the language for each article.' },
          { q: 'Do I have to approve every article?', a: "It's up to you. Turn on full autopilot, or have each article wait for your OK. You can edit anything before it goes live." },
          { q: 'Will AI-written articles get my site penalised by Google?', a: "No. Google doesn't penalise content just because AI helped write it. It penalises thin, spammy or copied content. Our articles are based on your own website and business, written for real customer questions, and you can review and edit each one before it goes live. We never use link farms or mass-produced filler pages." },
          { q: 'How does the 7-day free trial work?', a: "Type your website and start your trial. You add a card, Apple Pay or Google Pay, but today's charge is $0. You get your own dashboard, 1 full scan, 1 quick refresh, and 3 AI articles. About 50% of each report section is readable until your first payment. Cancel before day 7 and you pay nothing." },
          { q: 'What happens when the trial ends?', a: 'On day 7 your plan starts and you are charged its full price. You get the full report, full scans, weekly articles and autopilot.' },
          { q: 'Can I cancel anytime?', a: "Of course. No contracts, no hidden fees. Cancel with one click, and everything we've published stays on your website." },
          { q: 'What happens to my published articles if I cancel?', a: 'They stay yours. Every article we published to your website stays there and belongs 100% to you, even after you cancel. Your plan stays active until the end of the billing period you already paid for, and after that no new articles are written.' }
        ])
      ]
    }
  ]
}

/*
 * The module plans (SEO & GEO Scan, AI Content). Once they are on sale (useModuleSales in the page), the page shows
 * the list below in place of the one above: the same questions, word for word, with the answers rewritten that read
 * differently when the two are sold apart (MODULE_FAQ_ANSWERS), and the questions only modules raise added after
 * the ones about the trial (MODULE_FAQ_EXTRA). It is a list of its own, with an id of its own, so a version of the
 * old list that staff saved can never be shown in its place, and staff can change it like any other text. The
 * numbers of the trial, the sizes and the team seats are filled in by the page from the settings the server counts
 * with.
 *
 * When the plans from before the modules are gone for good, move these answers into the list above and delete this.
 */
/** The answers that read differently with modules, by their question. */
const MODULE_FAQ_ANSWERS: Record<string, string> = {
  // How many people can be invited depends on the size: on Explore there is one seat.
  'Can my staff help manage it?': 'Yes. Invite team members from Settings, just like adding staff accounts in your store admin, and choose what each person can see and do. The number of team seats depends on the size of your plan: {seats}.',
  // Cafe24 is live (as Beta) since December 2026.
  'Which website platforms do you support?': 'We can check any website. Articles publish straight to Shopify, Wix and WordPress blogs (WooCommerce included) and to Cafe24 shops, and SHOPLINE is coming soon. On any other platform you can copy each article and paste it in.',
  'How does the 7-day free trial work?': "Type your website, pick SEO & GEO Scan, AI Content or both, and start your trial. You add a card, Apple Pay or Google Pay, but today's charge is $0. With SEO & GEO Scan you get {trialFull} full scan and {trialLite} quick refresh, and about half of each report section is readable until SEO & GEO Scan is paid. With AI Content you get {trialArticles} AI articles. Cancel before day 7 and you pay nothing.",
  'What happens when the trial ends?': 'On day 7 the plans you picked start and you are charged their full price. With SEO & GEO Scan the full report opens and your monthly scans start. With AI Content your monthly articles and Autopilot start.',
  // One of the two can be stopped alone, by the customer, and it ends at the renewal.
  'Can I cancel anytime?': "Of course. No contracts, no hidden fees. Cancel with one click, and everything we've published stays on your website. You can also stop one plan and keep the other: it runs until your next renewal and ends on that day."
}
/**
 * The questions only the module list has, shown after the question named in `after`. The first and the third are
 * also on the Pricing page (app/pages/pricing.vue), word for word. The last one is for the customers of the plans
 * sold before the modules.
 */
const MODULE_FAQ_EXTRA = {
  after: 'What happens when the trial ends?',
  rows: [
    { q: 'Can I take only SEO & GEO Scan, or only AI Content?', a: 'Yes. Each one is sold by itself and has its own size: {sizes}. You can add the other one later in Plan & billing.' },
    { q: 'Do I need SEO & GEO Scan to use AI Content?', a: 'No. AI Content reads your website by itself to learn what you sell and which keywords to write for. With SEO & GEO Scan as well, you also see how Google and the AI assistants find your business, and what to fix first.' },
    { q: 'What if I need more scans or articles?', a: 'Move that plan up a size in Plan & billing. The bigger size starts right away, and you pay only the difference for the days left until your renewal.' },
    { q: 'Can I move to a smaller size?', a: 'Yes. Write to support@postingexpress.ai and we set the smaller size to start at your next renewal. Until then you keep the size you have, and nothing is refunded.' },
    { q: 'What happens to my reports if I stop SEO & GEO Scan?', a: 'If you stop SEO & GEO Scan and keep AI Content, every report made so far stays in your dashboard, under Reports. New scans start again when you add SEO & GEO Scan back.' },
    // The switch offer (shared/utils/planSwitch.ts). The last day is not typed in: it is 30 days after each
    // customer's own notice, and their email and their Plan & billing page name it.
    { q: 'I signed up before SEO & GEO Scan and AI Content were sold separately. What changes for me?', a: 'Nothing, unless you want it to. Your plan stays as it is. If its price ever changes, we tell you at least 30 days before. If you would rather take the new plans, open Plan & billing and switch, until the last day named there and in the email we sent you. On the day you switch, the new plans start and are charged in full, and we refund the unused part of your last payment to your card. In a free trial nothing is charged until the trial ends. A switch cannot be undone.' }
  ]
}
const faqList = pageTextItems(faqText).find(f => f.id === 'faqs') as PageTextList
Object.assign(faqText.values!, {
  trialFull: 'how many full scans a free trial of SEO & GEO Scan includes, taken from the trial settings, such as 1',
  trialLite: 'how many quick refreshes a free trial of SEO & GEO Scan includes, taken from the trial settings, such as 1',
  trialArticles: 'how many AI articles a free trial of AI Content includes, taken from the trial settings, such as 3',
  sizes: 'the names of the sizes, taken from the plan settings, such as Explore, Growth and Accelerate',
  seats: 'how many team seats each size has, taken from the plan settings'
})
faqText.sections.push({
  id: 'modules', name: 'Module plans (shown in place of the questions above, once SEO & GEO Scan and AI Content are on sale)', fields: [
    pageList('faqsModules', 'The questions', 'question', faqList.columns,
      faqList.original.flatMap((row) => {
        const own = MODULE_FAQ_ANSWERS[row.q!] ? { q: row.q!, a: MODULE_FAQ_ANSWERS[row.q!]! } : { ...row }
        return row.q === MODULE_FAQ_EXTRA.after ? [own, ...MODULE_FAQ_EXTRA.rows] : [own]
      }),
      { help: '{aiChecks} is what a full scan asks at each size of SEO & GEO Scan. {trialFull}, {trialLite} and {trialArticles} are what a free trial includes. {sizes} are the names of the sizes, and {seats} is how many team seats each has.' })
  ]
})
