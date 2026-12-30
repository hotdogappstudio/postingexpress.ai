/** One example shop used by the public dashboard and report previews. Every number here is made up. */

type Status = 'good' | 'fair' | 'poor'
const status = (score: number): Status => score >= 8 ? 'good' : score >= 5 ? 'fair' : 'poor'

const seoScores: Record<string, { score: number; detail: string }> = {
  titles: { score: 5, detail: phrase('14 of 38 pages have no Google description') },
  speed: { score: 4, detail: phrase('Homepage takes 5.8s to open on a phone') },
  mobile: { score: 8, detail: phrase('Buttons and text are easy to use on a phone') },
  errors: { score: 6, detail: phrase('3 links lead to missing pages') },
  https: { score: 10, detail: phrase('Padlock shows on every page') },
  headings: { score: 7, detail: phrase('5 pages have more than one main heading') },
  images: { score: 3, detail: phrase('34 photos have no description') },
  indexing: { score: 8, detail: phrase('Sitemap found, 36 of 38 pages on Google') }
}

const geoScores: Record<string, { score: number; detail: string }> = {
  mentions: { score: 4, detail: phrase('Mentioned in 2 of 5 AI assistants') },
  crawlers: { score: 9, detail: phrase('ChatGPT, Gemini and Claude can read your site') },
  schema: { score: 3, detail: phrase('Products and opening hours are not labelled') },
  answers: { score: 4, detail: phrase('Few pages answer common customer questions') },
  details: { score: 6, detail: phrase('Opening hours differ on Google and your site') },
  reviews: { score: 5, detail: phrase('3 trusted local sites mention you') },
  freshness: { score: 2, detail: phrase('Last article was published 7 months ago') },
  languages: { score: 5, detail: phrase('English only, most customers read Chinese') }
}

const withScores = (list: typeof seoCriteria, scores: Record<string, { score: number; detail: string }>) =>
  list.map(c => ({ id: c.id, name: c.name, icon: c.icon, ...scores[c.id]!, status: status(scores[c.id]!.score) }))

const seoChecks = withScores(seoCriteria, seoScores)
const geoChecks = withScores(geoCriteria, geoScores)

/** The sample of "How AI reads your landing pages": a RagDiagnosis whose questions take their text from `questions` below. */
interface SampleRag {
  rating: number
  pages: Omit<RagPage, 'url'>[]
  questions: Omit<RagQuestion, 'text'>[]
}

// Worked out by the rules a real scan uses (see scoreOutOf100), so the sample adds up the way a real report does.
const scores = { seo: scoreOutOf100(seoChecks), geo: scoreOutOf100(geoChecks), pagesCrawled: 38, issues: [...seoChecks, ...geoChecks].reduce((s, c) => s + (10 - c.score), 0) }

export const sampleReport = {
  scores,
  summary: phrase('Your shop looks great and works well on phones, but Google and AI assistants are missing a lot of what makes you special. Adding descriptions to your photos and products, labelling your opening hours and publishing a fresh article each week would bring the quickest gains.'),
  market: phrase('Hong Kong (Traditional Chinese & English)'),
  checks: { seo: seoChecks, geo: geoChecks },
  // where: the level of the report the fix is in (see FixLevel), as a real scan sorts them.
  topFixes: [
    { title: phrase('Add descriptions to 34 product photos'), why: phrase('Google and AI assistants cannot see pictures, so they skip products with no description.'), how: phrase('Open each product, click the photo and paste the description we wrote into "Alt text".'), impact: 'high', effort: phrase('Ready to paste'), area: 'seo', where: 'dashboard' },
    { title: phrase('Label your opening hours and address for Google and AI'), why: phrase('Labelled business details are easy for Google and AI to read correctly.'), how: phrase('Paste the small block of business data we wrote for you into your homepage.'), impact: 'high', effort: phrase('Ready to paste'), area: 'geo', where: 'code' },
    { title: phrase('Make your homepage load 2x faster'), why: phrase('Most visitors leave when a page takes more than 3 seconds on a phone.'), how: phrase('Shrink 9 large banner photos and remove one unused app.'), impact: 'medium', effort: phrase('5 min'), area: 'seo', where: 'code' },
    { title: phrase('Publish an article answering "same-day flower delivery"'), why: phrase('This is the question your customers ask ChatGPT most often.'), how: phrase('Approve the article we drafted for you. It goes straight to your blog.'), impact: 'high', effort: phrase('2 min'), area: 'geo', where: 'ongoing' },
    { title: phrase('Fix 3 links that lead to missing pages'), why: phrase('Broken links waste visitors and tell Google the site is not looked after.'), how: phrase('Redirect each one to the closest working page.'), impact: 'medium', effort: phrase('5 min'), area: 'seo', where: 'dashboard' },
    { title: phrase('Add Chinese versions of your top 5 pages'), why: phrase('Most of your local customers search in Traditional Chinese.'), how: phrase('We translate and publish them naturally, not word for word.'), impact: 'medium', effort: phrase('2 min'), area: 'geo', where: 'ongoing' }
  ] satisfies { title: string; why: string; how: string; impact: string; effort: string; area: string; where: 'dashboard' | 'code' | 'ongoing' }[],
  engines: [
    { name: 'ChatGPT', rate: 40 },
    { name: 'Google Gemini', rate: 20 },
    { name: 'Perplexity', rate: 0 },
    { name: 'DeepSeek', rate: 0 },
    { name: 'Claude', rate: 0 }
  ],
  questions: [
    { q: phrase('Best flower shop in Hong Kong for same-day delivery?'), you: true, rival: 'Ellermann Flowers' },
    { q: phrase('Where can I order a birthday bouquet in Kowloon?'), you: true, rival: 'Give Gift Boutique' },
    { q: phrase('Affordable wedding flowers Hong Kong'), you: false, rival: 'Flowers Vanessa' },
    { q: phrase('Flower shop open late near Causeway Bay'), you: false, rival: 'Bloom Bar HK' }
  ],
  // "How AI reads your landing pages". The questions are the four above, in the same order. Every text here is
  // translated when it is shown (see DemoReport): in a real report they are the customer's own words.
  rag: {
    rating: 60,
    pages: [
      {
        path: '/', reason: 'home', rating: 41, words: 420, passages: 9, issues: { context: 5, opening: 6, fact: 4, short: 3, heading: 2 },
        weak: [
          {
            heading: phrase('Welcome'), words: 36, issues: ['context', 'opening', 'short', 'heading'],
            text: phrase('We have been making people smile since 2009. Our team picks the freshest stems every morning and puts them together with love. Get in touch to find out more about what we can do for you.'),
            rewrite: phrase('Bloom & Co is a flower shop in Causeway Bay, Hong Kong, open since 2009. Our florists pick fresh stems every morning and make bouquets for birthdays, weddings and same-day delivery.')
          },
          {
            heading: phrase('Delivery'), words: 24, issues: ['opening', 'fact', 'short'],
            text: phrase('It depends on where you are. Most orders arrive quickly, and we will let you know if there is a delay. Fees may apply.'),
            rewrite: phrase('Bloom & Co delivers flowers across Hong Kong. Most orders arrive the same day, and a delivery fee is added at checkout, based on your district.')
          }
        ]
      },
      { path: '/birthday-flowers', reason: 'cited', rating: 78, words: 610, passages: 7, issues: { fact: 2, long: 1 }, weak: [] }
    ],
    questions: [
      { verdict: 'partly', page: '/', heading: phrase('Delivery'), cited: true, reason: phrase('The passage is about delivery, but gives no cut-off time for same-day orders.') },
      { verdict: 'answers', page: '/birthday-flowers', heading: phrase('Birthday bouquets delivered in Kowloon'), cited: true, reason: phrase('It names the bouquets, their prices and the Kowloon delivery area in one passage.') },
      { verdict: 'missing', page: null, heading: null, cited: false, reason: phrase('No passage on these pages is about wedding flowers or what they cost.') },
      { verdict: 'missing', page: null, heading: null, cited: false, reason: phrase('Your opening hours are not written in the text of these pages.') }
    ]
  } satisfies SampleRag,
  tiles: [
    { label: phrase('AI visibility'), value: String(scores.geo), ring: scores.geo, delta: phrase('out of 100') },
    { label: phrase('AI mention rate'), value: '12%', delta: phrase('of AI answers') },
    { label: phrase('Website health'), value: `${scores.seo}%`, delta: phrase('{count} fixes'), deltaValues: { count: scores.issues } },
    { label: phrase('Pages checked'), value: String(scores.pagesCrawled), delta: phrase('on your website') },
    { label: phrase('Google visitors'), value: '2.4K', delta: phrase('+18% vs before') },
    { label: phrase('Keywords'), value: '86', delta: phrase('ranking on Google') },
    { label: phrase('Backlinks'), value: '312', delta: phrase('from 41 sites') }
  ],
  googleTrend: [820, 860, 840, 900, 950, 1200, 1500, 1700, 1900, 2100, 2250, 2400],
  aiTrend: [0, 5, 10, 12, 20, 60, 120, 180, 240, 300, 360, 420],
  activity: [
    { icon: 'settings', tone: 'bg-emerald-100 text-emerald-700', title: phrase('Read 38 pages of your website'), meta: phrase('Website health'), time: phrase('Today, 9:02') },
    { icon: 'search', tone: 'bg-violet-100 text-violet-700', title: phrase('Found 86 keywords you rank for on Google'), meta: phrase('Google Search'), time: phrase('Today, 9:03') },
    { icon: 'link', tone: 'bg-sky-100 text-sky-700', title: phrase('Found 312 backlinks from 41 websites'), meta: phrase('Backlinks'), time: phrase('Today, 9:03') },
    { icon: 'sparkle', tone: 'bg-fuchsia-100 text-fuchsia-700', title: phrase('Asked AI assistants 20 questions about you'), meta: phrase('AI visibility'), time: phrase('Today, 9:04') }
  ]
}

export const sampleStatusTone = { good: 'bg-emerald-100 text-emerald-700', fair: 'bg-amber-100 text-amber-800', poor: 'bg-rose-100 text-rose-700' } as const
export const sampleBarTone = { good: 'bg-emerald-500', fair: 'bg-amber-400', poor: 'bg-rose-500' } as const
export const sampleSeverityTone = (s: string) => s === 'high' ? 'bg-rose-100 text-rose-700' : s === 'medium' ? 'bg-amber-100 text-amber-800' : 'bg-zinc-100 text-zinc-600'
/** How much a fix helps, in words. One whole phrase each, so every language can put the words in its own order. */
export const sampleImpactLabel = (s: string) => s === 'high' ? phrase('high impact') : s === 'medium' ? phrase('medium impact') : phrase('low impact')
