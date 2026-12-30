/**
 * Real full-scan numbers for seoexpress.ai (redhair1129@gmail.com account, scan Dec 15, 2026).
 * Used on the public home and results pages as “we practice what we sell” proof.
 * Re-copy from that account’s latest done full scan when the scores are updated on purpose.
 */
export const OWN_SITE_DOMAIN = 'seoexpress.ai'

export const ownReport = {
  domain: OWN_SITE_DOMAIN,
  /** The day of the scan the numbers below are from. */
  scanDay: { year: 2026, month: 12, day: 15 },
  scores: { seo: 90, geo: 87, pagesCrawled: 50, issues: 17, aiMeasured: true as const },
  summary: phrase('Technically strong: fast on phones, secure, and open to every AI crawler. The next gains are trust signals — backlinks, non-brand AI recommendations, and clearer page titles.'),
  tiles: [
    { label: phrase('AI visibility'), value: '87', ring: 87, delta: phrase('out of 100') },
    { label: phrase('AI mention rate'), value: '75%', delta: phrase('of AI answers') },
    { label: phrase('Website health'), value: '90%', delta: phrase('{count} fixes'), deltaValues: { count: 17 } },
    { label: phrase('Pages checked'), value: '50', delta: phrase('on your website') },
    { label: phrase('Google visitors'), value: '491', delta: phrase('last 28 days') },
    { label: phrase('Keywords'), value: '15', delta: phrase('ranking on Google') },
    { label: phrase('Backlinks'), value: '12', delta: phrase('from {count} sites'), deltaValues: { count: 10 } }
  ],
  engines: [
    { name: 'ChatGPT', rate: 40 },
    { name: 'Google Gemini', rate: 55 },
    { name: 'Perplexity', rate: 30 },
    { name: 'DeepSeek', rate: 23 },
    { name: 'Claude', rate: 46 },
    { name: 'Meta AI', rate: 46 }
  ],
  // "Your latest scan", in the order and the words of the real Home. The real last line says how many questions the
  // AI assistants were asked; that number was not copied from this scan, so the line says its AI score instead.
  activity: [
    { icon: 'settings', tone: 'bg-emerald-100 text-emerald-700', title: phrase('Read 50 pages of seoexpress.ai'), meta: phrase('Website health') },
    { icon: 'search', tone: 'bg-violet-100 text-violet-700', title: phrase('Found {count} keywords you rank for on Google'), values: { count: 15 }, meta: phrase('Google Search') },
    { icon: 'link', tone: 'bg-sky-100 text-sky-700', title: phrase('Found 12 backlinks from 10 websites'), meta: phrase('Backlinks') },
    { icon: 'sparkle', tone: 'bg-fuchsia-100 text-fuchsia-700', title: phrase('AI (GEO) scored 87/100'), meta: phrase('AI visibility') }
  ]
}
