// Builds the creator deck: an English presentation a YouTuber can walk through with their audience,
// showing why SEOExpress.ai is worth introducing, next to Soro, SEO.AI and Semrush.
//
// Needs the "pptxgenjs" package, installed outside this project (see build-deck.cjs). Then:
//   node build-deck-creators.cjs <output.pptx> <marketing/shots folder>
// DECK_FONT=Verdana builds a copy in a wider font, to check that no text overflows its box.
// DECK_ONLY=3,7 builds only those slides.
const PptxGenJS = require('pptxgenjs')
const path = require('path')

const [OUT, SHOTS] = process.argv.slice(2)
const FONT = process.env.DECK_FONT || 'Plus Jakarta Sans'
const shot = name => path.join(SHOTS, name)

const C = {
  cream: 'FFFAF3', white: 'FFFFFF', ink: '1F1B2E', muted: '6B6880', border: 'E9E4DA', box: 'F6F3EE',
  primary: '6C47FF', primarySoft: 'F1EDFF', primaryDark: '5335D9',
  amber: 'FCD34D', amberSoft: 'FEF3C7', amberDark: '92400E',
  emerald: '059669', emeraldSoft: 'D1FAE5', rose: 'E11D48', roseSoft: 'FFE4E6', roseMid: 'FB7185',
  sky: '0369A1', skySoft: 'E0F2FE'
}

const pptx = new PptxGenJS()
pptx.layout = 'LAYOUT_WIDE'
pptx.title = 'SEOExpress.ai for creators'
pptx.company = 'SEOExpress.ai'
pptx.theme = { headFontFace: FONT, bodyFontFace: FONT }

const W = 13.333
const MX = 0.65
const CW = W - MX * 2
let pageNo = 0
const ONLY = process.env.DECK_ONLY ? new Set(process.env.DECK_ONLY.split(',').map(Number)) : null
const want = n => !ONLY || ONLY.has(n)

const text = (s, value, o) => s.addText(value, { fontFace: FONT, color: C.ink, margin: 0, valign: 'top', ...o })
const card = (s, x, y, w, h, o = {}) => s.addShape(pptx.ShapeType.roundRect, {
  x, y, w, h, rectRadius: o.radius ?? 0.16, fill: { color: o.fill ?? C.white }, line: { color: o.line ?? C.border, width: o.lineWidth ?? 1 }
})
const pillW = (label, size) => label.length * size * 0.0096 + 0.36
const pill = (s, label, x, y, o = {}) => {
  const size = o.size ?? 11
  const w = o.w ?? pillW(label, size)
  const h = o.h ?? 0.36
  s.addText(label, {
    shape: pptx.ShapeType.roundRect, rectRadius: h / 2, x, y, w, h, margin: 0, align: 'center', valign: 'middle', wrap: false,
    fontFace: FONT, fontSize: size, bold: o.bold ?? true, color: o.color ?? C.primary,
    fill: { color: o.fill ?? C.primarySoft }, line: { color: o.line ?? o.fill ?? C.primarySoft, width: 1 }
  })
  return w
}
const badge = (s, label, x, y, o = {}) => s.addText(label, {
  ...(o.round ? { shape: pptx.ShapeType.ellipse } : { shape: pptx.ShapeType.roundRect, rectRadius: 0.1 }), x, y, w: o.d ?? 0.5, h: o.d ?? 0.5, margin: 0,
  align: 'center', valign: 'middle', fontFace: FONT, fontSize: o.size ?? 16, bold: true, color: o.color ?? C.primary,
  fill: { color: o.fill ?? C.primarySoft }, line: { color: o.fill ?? C.primarySoft, width: 1 }
})
const bullets = (s, items, x, y, w, h, o = {}) => {
  const size = o.size ?? 13
  const runs = []
  for (const item of items) {
    const [lead, rest] = Array.isArray(item) ? item : [null, item]
    const first = { bullet: { characterCode: '25CF', indent: o.indent ?? 16 }, paraSpaceAfter: o.gap ?? 9 }
    if (lead) {
      runs.push({ text: lead + ' ', options: { ...first, bold: true, color: o.leadColor ?? C.ink } })
      runs.push({ text: rest, options: { breakLine: true, color: o.color ?? C.muted } })
    } else {
      runs.push({ text: rest, options: { ...first, breakLine: true, color: o.color ?? C.ink } })
    }
  }
  text(s, runs, { x, y, w, h, fontSize: size, lineSpacingMultiple: 1.08 })
}
const wordmark = (s, x, y, size, o = {}) => text(s, [
  { text: 'SEO', options: { color: o.seo ?? C.primary } }, { text: 'Express.ai', options: { color: o.rest ?? C.ink } }
], { x, y, w: o.w ?? 3, h: size / 72 * 1.4, fontSize: size, bold: true, align: o.align ?? 'left' })
/** A screenshot inside a white frame. `ratio` is the picture's width divided by its height. */
const framed = (s, file, x, y, w, ratio) => {
  const pad = 0.08
  const h = (w - pad * 2) / ratio + pad * 2
  card(s, x, y, w, h, { radius: 0.12 })
  s.addImage({ path: shot(file), x: x + pad, y: y + pad, w: w - pad * 2, h: h - pad * 2 })
  return h
}

function page(eyebrow, title, o = {}) {
  const s = pptx.addSlide()
  pageNo += 1
  const dark = !!o.dark
  s.background = { color: dark ? C.primary : C.cream }
  if (eyebrow) text(s, eyebrow.toUpperCase(), { x: MX, y: 0.42, w: CW, h: 0.28, fontSize: 12, bold: true, color: dark ? C.amber : C.primary })
  if (title) text(s, title, { x: MX, y: 0.72, w: CW, h: o.titleH ?? 0.52, fontSize: o.titleSize ?? 26, bold: true, color: dark ? C.white : C.ink })
  wordmark(s, MX, 7.05, 11, dark ? { seo: C.amber, rest: C.white } : {})
  text(s, String(pageNo), { x: W - MX - 1, y: 7.05, w: 1, h: 0.24, fontSize: 10, color: dark ? C.white : C.muted, align: 'right' })
  return s
}

const R = {
  wide: 2480 / 1560,
  home: 2480 / 1460,
  languages: 1728 / 972,
  sections: 2480 / 1490,
  seoaiPrice: 2480 / 1470,
  semrushHome: 2480 / 1362,
  semrushPrice: 2480 / 1480,
  dash: 2480 / 1396
}

// ================= 1. Title =================
if (want(1)) {
  const s = pptx.addSlide()
  pageNo += 1
  s.background = { color: C.cream }
  wordmark(s, MX, 0.55, 20)
  pill(s, 'A walkthrough for creators and their audience', MX, 1.55, { size: 12, h: 0.4 })
  text(s, [
    { text: 'Why SEOExpress.ai', options: { breakLine: true } },
    { text: 'is worth introducing.' }
  ], { x: MX, y: 2.2, w: 6.6, h: 1.7, fontSize: 36, bold: true, lineSpacingMultiple: 1.0 })
  text(s, 'A full SEO and GEO service for small businesses: it scans the website, checks what AI assistants say, writes the articles, and keeps working after the owner walks away.',
    { x: MX, y: 4.1, w: 6.15, h: 1.25, fontSize: 15, color: C.muted, lineSpacingMultiple: 1.15 })
  text(s, 'Compared here with Soro, SEO.AI and Semrush, from their public pages.',
    { x: MX, y: 5.45, w: 6.15, h: 0.4, fontSize: 13, color: C.ink })
  text(s, 'www.seoexpress.ai', { x: MX, y: 6.35, w: 4, h: 0.35, fontSize: 15, bold: true, color: C.primary })
  framed(s, 'compare/seoexpress-home.png', 7.35, 1.45, 5.3, R.home)
  text(s, 'The SEOExpress.ai home page', { x: 7.35, y: 5.05, w: 5.3, h: 0.25, fontSize: 11, color: C.muted, align: 'center' })
}

// ================= 2. Who it is for =================
if (want(2)) {
  const s = page('Who this is for', 'Made for the owner, not for an SEO team')
  const people = [
    ['A local shop', 'A café, salon, clinic or restaurant that wants nearby customers to find it on Google, and to be named when someone asks an AI assistant.', C.primary, C.primarySoft],
    ['An online store', 'A Shopify or WordPress shop that needs product pages, speed and articles looked after, without hiring an agency.', C.sky, C.skySoft],
    ['A business in Asia', 'Customers search in Cantonese, Traditional Chinese, Japanese, Korean, Thai and more. The articles have to sound local.', C.emerald, C.emeraldSoft],
    ['Someone with no time', 'The owner is running the business. Marketing gets what is left of the evening, which is usually nothing.', C.amberDark, C.amberSoft]
  ]
  const gap = 0.22
  const w = (CW - gap * 3) / 4
  people.forEach(([title, body, fg, bg], i) => {
    const x = MX + i * (w + gap)
    card(s, x, 1.55, w, 3.55)
    badge(s, String(i + 1), x + 0.24, 1.78, { d: 0.5, size: 16, color: fg, fill: bg })
    text(s, title, { x: x + 0.24, y: 2.48, w: w - 0.48, h: 0.7, fontSize: 16, bold: true })
    text(s, body, { x: x + 0.24, y: 3.22, w: w - 0.48, h: 1.6, fontSize: 12.5, color: C.muted, lineSpacingMultiple: 1.15 })
  })
  card(s, MX, 5.32, CW, 1.4, { fill: C.primarySoft, line: C.primarySoft })
  text(s, [
    { text: 'The useful question for a viewer is simple. ', options: { bold: true } },
    { text: 'Does this tool only write blog posts, or does it also find what is wrong with the website, explain it, and keep checking?', options: { color: C.muted } }
  ], { x: MX + 0.4, y: 5.32, w: CW - 0.8, h: 1.4, fontSize: 16, valign: 'middle', lineSpacingMultiple: 1.15 })
}

// ================= 3. Not just a writer =================
if (want(3)) {
  const s = page('The difference', 'Full SEO, full GEO, and an AI article writer')
  text(s, 'Some tools only write AI articles. The SEO and GEO work underneath the website is left undone. SEOExpress.ai does that work, then writes on top of it.',
    { x: MX, y: 1.38, w: CW, h: 0.6, fontSize: 15, color: C.muted })
  const cols = [
    ['SEO', 'Get found on Google', ['Website scan and two scores', 'Speed, titles, tags and broken links', 'Keyword research for the local market', 'A fix list, biggest wins first'], C.sky, C.skySoft],
    ['GEO', 'Get recommended by AI', ['Asks ChatGPT, Gemini, DeepSeek and others', 'See who AI names instead of you', 'Labels and FAQs that AI can read', 'Advice for each AI platform'], C.emerald, C.emeraldSoft],
    ['Articles', 'Written for both', ['Topics from the website\'s own keywords', '1,900 to 2,500 words, in the brand voice', 'An FAQ that AI assistants can quote', 'Published on the schedule you set'], C.primary, C.primarySoft]
  ]
  const gap = 0.22
  const w = (CW - gap * 2) / 3
  cols.forEach(([tag, title, points, fg, bg], i) => {
    const x = MX + i * (w + gap)
    card(s, x, 2.15, w, 4.5)
    pill(s, tag, x + 0.28, 2.38, { w: 1.35, h: 0.38, size: 13, color: fg, fill: bg })
    text(s, title, { x: x + 0.28, y: 2.92, w: w - 0.56, h: 0.42, fontSize: 18, bold: true })
    bullets(s, points, x + 0.28, 3.5, w - 0.56, 2.8, { size: 13.5, gap: 10 })
  })
}

// ================= 4. Six differences =================
if (want(4)) {
  const s = page('Why SEOExpress.ai', 'Six things that set us apart')
  const points = [
    ['SEO, GEO and AI articles in one', 'Many tools only write AI articles and skip the SEO and GEO basics underneath. We scan the site, research keywords and check the AI assistants first, then write.', C.primary, C.primarySoft],
    ['A 13-section report', 'Up to about 20 minutes of reading, and one of the most complete analyses on the market: 16 checks, AI visibility, speed, site audit, keywords, backlinks, UX and more.', C.amberDark, C.amberSoft],
    ['A Learn centre for every level', 'SEO and GEO guides from first steps to expert techniques, at beginner, intermediate and advanced level, so the owner understands what is being done.', C.sky, C.skySoft],
    ['All-round, not just a blog writer', 'From what visitors see to what only Google and AI can see: speed, tags, hidden labels, crawler access. It finds the issues and helps tackle them one by one.', C.rose, C.roseSoft],
    ['Set it once, it posts by itself', 'Pick the keywords and a posting pattern: set weekdays, every few days, or daily. Autopilot plans, writes and publishes to a Shopify or WordPress blog.', C.emerald, C.emeraldSoft],
    ['A weekly wrap-up by email', 'Every week Autopilot re-checks the website and emails how the scores moved, the fixes still waiting, and this month\'s articles, so the owner knows when to come back.', C.primary, C.primarySoft]
  ]
  const gap = 0.16
  const w = (CW - 0.25) / 2
  const h = 1.48
  points.forEach(([title, body, fg, bg], i) => {
    const x = MX + (i % 2) * (w + 0.25)
    const y = 1.42 + Math.floor(i / 2) * (h + gap)
    card(s, x, y, w, h)
    badge(s, String(i + 1), x + 0.24, y + 0.24, { d: 0.5, size: 16, color: fg, fill: bg })
    text(s, title, { x: x + 0.9, y: y + 0.18, w: w - 1.14, h: 0.32, fontSize: 15, bold: true, valign: 'middle' })
    text(s, body, { x: x + 0.9, y: y + 0.54, w: w - 1.14, h: 0.84, fontSize: 12, color: C.muted, lineSpacingMultiple: 1.12 })
  })
  text(s, 'Not a single content tool: an all-round service, from the back end of the website to the front.',
    { x: MX, y: 6.58, w: CW, h: 0.28, fontSize: 12, bold: true, color: C.primary, align: 'center' })
}

// ================= 5. The other tools =================
if (want(5)) {
  const s = page('The tools people compare', 'Three well-known names, three different jobs')
  const items = [
    ['compare/soro-home.png', 'Soro', 'trysoro.com', 'An SEO content autopilot. It researches keywords, writes articles and publishes them, aimed at Google and ChatGPT.', R.wide],
    ['compare/seoai-home.png', 'SEO.AI', 'seo.ai', 'An AI SEO agent that writes and publishes content, and sells one website in one language on its starting plan.', R.wide],
    ['compare/semrush-home.png', 'Semrush', 'semrush.com', 'A large research suite for marketers and agencies. It measures visibility. The owner, or an SEO, still does the work.', R.semrushHome]
  ]
  const gap = 0.2
  const w = (CW - gap * 2) / 3
  items.forEach(([file, name, site, body, ratio], i) => {
    const x = MX + i * (w + gap)
    const h = framed(s, file, x, 1.42, w, ratio)
    text(s, name, { x, y: 1.42 + h + 0.12, w, h: 0.3, fontSize: 16, bold: true })
    text(s, site, { x, y: 1.42 + h + 0.42, w, h: 0.22, fontSize: 11, color: C.primary })
    text(s, body, { x, y: 1.42 + h + 0.68, w, h: 1.15, fontSize: 12, color: C.muted, lineSpacingMultiple: 1.12 })
  })
  text(s, 'Screenshots of the public home pages, taken on 11 December 2026.',
    { x: MX, y: 6.62, w: CW, h: 0.24, fontSize: 11, color: C.muted })
}

// ================= 6. Versus Soro =================
if (want(6)) {
  const s = page('Compared with Soro', 'Soro writes and posts. SEOExpress.ai also fixes the site.')
  const h = framed(s, 'compare/soro-pricing.png', MX, 1.45, 6.35, R.wide)
  text(s, 'trysoro.com/pricing, 11 December 2026. The $18 price is shown with a 77% sale.',
    { x: MX, y: 1.45 + h + 0.1, w: 6.35, h: 0.42, fontSize: 11, color: C.muted })
  bullets(s, [
    ['What Soro is good at.', 'Daily publishing, keyword research, and connecting to several website platforms.'],
    ['Where it stops.', 'Its public pages describe writing, scoring and posting articles. They do not show a website scan with Google and AI scores, or a fix list for the pages already live.'],
    ['What SEOExpress.ai adds.', 'A scan of the whole site, 16 Google and AI checks, questions asked to the AI assistants, and a plain to-do list for speed, tags, labels and crawler access.'],
    ['Languages.', 'Soro advertises 50+ languages. SEOExpress.ai is built around how Asian customers actually write and search, including Cantonese beside Traditional and Simplified Chinese.']
  ], 7.25, 1.48, 5.4, 5.2, { size: 12.5, gap: 9 })
}

// ================= 7. Versus SEO.AI =================
if (want(7)) {
  const s = page('Compared with SEO.AI', 'SEO.AI starts at $149 for one site in one language')
  const h = framed(s, 'compare/seoai-pricing.png', MX, 1.42, 6.45, R.seoaiPrice)
  text(s, 'seo.ai/pricing, 11 December 2026. Prices exclude VAT.',
    { x: MX, y: 1.42 + h + 0.08, w: 6.45, h: 0.28, fontSize: 11, color: C.muted })
  bullets(s, [
    ['What SEO.AI sells.', 'An AI agent that plans, writes and publishes content, and targets Google and ChatGPT visibility.'],
    ['The language limit.', 'The $149 plan is for one website in one language. More websites or languages move to $299, for up to 3 websites or languages.'],
    ['What SEOExpress.ai does differently.', 'Plans start at $49 a month, or $39 billed yearly, and article languages are part of the product, not a reason to buy a larger plan.'],
    ['The rest of the service.', 'The owner also gets the website scan, the AI visibility check, the fix list, the Learn centre and the weekly email.']
  ], 7.35, 1.48, 5.3, 5.2, { size: 12.5, gap: 9 })
}

// ================= 8. Versus Semrush =================
if (want(8)) {
  const s = page('Compared with Semrush', 'Semrush measures. SEOExpress.ai does the work.')
  const h = framed(s, 'compare/semrush-pricing.png', MX, 1.42, 6.55, R.semrushPrice)
  text(s, 'semrush.com pricing, monthly view, 11 December 2026.',
    { x: MX, y: 1.42 + h + 0.08, w: 6.55, h: 0.28, fontSize: 11, color: C.muted })
  bullets(s, [
    ['What Semrush is.', 'A professional toolkit: keyword research, site audit, rank tracking, and AI visibility on the plans that include it.'],
    ['The price on that page.', 'The SEO plan is $139.95 a month. On that plan, tracking performance in AI search is shown as not included. Starter, with AI visibility, is $199 a month.'],
    ['Who it is built for.', 'Marketers and agencies who know what to do with a large set of reports.'],
    ['What a small business gets here.', 'SEOExpress.ai turns the scan into a plain fix list, writes the articles, and can publish them. From $49 a month.']
  ], 7.45, 1.48, 5.2, 5.2, { size: 12.5, gap: 9 })
}

// ================= 9. Comparison table =================
if (want(9)) {
  const s = page('Side by side', 'What a small business actually gets')
  const head = (t, o = {}) => ({ text: t, options: { bold: true, fontSize: 11, color: C.muted, align: 'center', ...o } })
  const cell = (t, o = {}) => ({ text: t, options: { fontSize: 10.5, color: C.ink, align: 'center', ...o } })
  const ours = (t) => cell(t, { bold: true, color: C.primaryDark, fill: { color: C.primarySoft } })
  const rows = [[
    head('For the business owner', { align: 'left' }),
    { text: [{ text: 'SEO', options: { color: C.primary } }, { text: 'Express.ai' }], options: { bold: true, fontSize: 11.5, align: 'center', fill: { color: C.primarySoft } } },
    head('Soro'), head('SEO.AI'), head('Semrush')
  ]]
  const data = [
    ['Website scan with Google and AI scores', 'Yes, two scores out of 100', 'Article writing and posting', 'Content agent', 'Site Audit, for marketers'],
    ['Asks AI assistants about the business', 'Yes, up to 6 assistants', 'Writes to show up in ChatGPT', 'Targets ChatGPT visibility', 'On the plans that include it'],
    ['A long plain-language report', '13 sections, 16 checks', 'Not shown on its public pages', 'Not shown on its public pages', 'Detailed reports for SEOs'],
    ['Fix list for pages already live', 'Yes, with the text to paste', 'Optimises the articles it writes', 'Writes and optimises pages', 'Recommendations to act on'],
    ['Articles written and scheduled', 'Yes, on the owner\'s pattern', 'Yes, a new post each morning', 'Yes, on a publishing plan', 'Content tools the user operates'],
    ['Asian languages, written locally', 'Cantonese, Chinese, Japanese and more', 'Advertises 50+ languages', 'One language on the $149 plan', 'A research tool, not a local writer'],
    ['Guides from beginner to advanced', 'The Learn centre', 'Not shown on its public pages', 'Blog and free tools', 'Semrush Academy'],
    ['Starting monthly price, public page', 'From $49, or $39 billed yearly', 'From $18 on a 77% sale', '$149, one site, one language', '$139.95, AI search on higher plans']
  ]
  for (const [name, ...vals] of data) {
    rows.push([
      { text: name, options: { bold: true, fontSize: 10.5, color: C.ink } },
      ours(vals[0]), cell(vals[1], { color: C.muted }), cell(vals[2], { color: C.muted }), cell(vals[3], { color: C.muted })
    ])
  }
  s.addTable(rows, {
    x: MX, y: 1.38, w: CW, colW: [3.15, 2.55, 2.15, 2.25, 1.93],
    rowH: [0.4, ...data.map(() => 0.58)],
    fontFace: FONT, color: C.ink, valign: 'middle', margin: [0.04, 0.08, 0.04, 0.1], fill: { color: C.white },
    border: { type: 'solid', pt: 0.75, color: C.border }
  })
  text(s, 'Based on each company\'s public pages on 11 December 2026. "Not shown" means the public pages reviewed do not present that feature. Prices change.',
    { x: MX, y: 6.58, w: CW, h: 0.28, fontSize: 10.5, color: C.muted })
}

// ================= 10. The report =================
if (want(10)) {
  const s = page('The report', '13 sections, up to about 20 minutes to read')
  text(s, 'One of the most complete analyses a small business can get: what to fix first, 16 checks, AI visibility, speed, the site audit, keywords, content, titles, backlinks, GEO, UX, AI platforms, and the pages that were read.',
    { x: MX, y: 1.36, w: CW, h: 0.62, fontSize: 13.5, color: C.muted })
  const h = framed(s, 'compare/seoexpress-sections.png', 3.15, 2.08, 7.05, R.sections)
  text(s, 'The 13 sections, as listed on www.seoexpress.ai/results. Backlinks and UX suggestions are on Growth and Accelerate.',
    { x: MX, y: 2.08 + h + 0.1, w: CW, h: 0.26, fontSize: 11, color: C.muted, align: 'center' })
}

// ================= 11. Learn centre =================
if (want(11)) {
  const s = page('The Learn centre', 'From first steps to expert techniques')
  const h = framed(s, 'compare/seoexpress-learn.png', MX, 1.42, 7.15, R.home)
  text(s, 'www.seoexpress.ai/learn', { x: MX, y: 1.42 + h + 0.1, w: 7.15, h: 0.26, fontSize: 11, color: C.muted, align: 'center' })
  bullets(s, [
    ['Beginner.', 'New to SEO or GEO. Plain English, no jargon. The live page lists 7 beginner guides.'],
    ['Intermediate.', 'The workflows that move rankings and AI mentions. 10 guides.'],
    ['Advanced.', 'Entities, retrieval, crawl data and measurement, for specialists. 2 guides.'],
    ['Why it matters.', 'A tool that only writes posts leaves the owner unable to judge the work. The guides explain the same ideas the report uses.']
  ], 8.1, 1.5, 4.55, 5.1, { size: 13, gap: 11 })
}

// ================= 12. Languages =================
if (want(12)) {
  const s = page('Built for Asia', 'Written like a local, not translated')
  const h = framed(s, 'compare/seoexpress-languages.png', MX, 1.42, 7.3, R.languages)
  text(s, 'www.seoexpress.ai/languages, showing a Cantonese sample.', { x: MX, y: 1.42 + h + 0.1, w: 7.3, h: 0.26, fontSize: 11, color: C.muted, align: 'center' })
  bullets(s, [
    ['Three kinds of Chinese.', 'Hong Kong Cantonese, Taiwan Traditional Chinese and Simplified Chinese, each in its own voice.'],
    ['More Asian languages.', 'Japanese, Korean, Thai, Vietnamese, Indonesian, Malay and Filipino, plus English.'],
    ['And 20 more.', 'Including Hindi, Arabic, French and Spanish.'],
    ['Local search data.', 'Google keyword research for Hong Kong, Taiwan, Japan, Korea, Singapore, Malaysia, Thailand, Vietnam, Indonesia and the Philippines.']
  ], 8.2, 1.5, 4.45, 5.1, { size: 13, gap: 11 })
}

// ================= 13. Autopilot and weekly email =================
if (want(13)) {
  const s = page('Autopilot', 'Set the keywords and the dates. Then leave it on.')
  const h = framed(s, 'dashboard.png', MX, 1.42, 6.7, R.dash)
  text(s, 'The dashboard, shown with sample data. Autopilot is the switch at the top.',
    { x: MX, y: 1.42 + h + 0.1, w: 6.7, h: 0.4, fontSize: 11, color: C.muted })
  bullets(s, [
    ['The schedule is the owner\'s.', 'Set weekdays, every few days, or one article a day. Keywords can go straight onto the calendar.'],
    ['Then it runs.', 'Autopilot plans the month, writes the articles, and publishes them to a connected Shopify or WordPress blog. The owner can still approve each one.'],
    ['Every week, an email.', 'After the weekly check, the owner gets the Google score and how it moved, the AI score, the fixes still waiting, and this month\'s articles.'],
    ['A reason to come back.', 'The email links to the report, so a drop or an unfinished fix is not left unseen. The weekly report can be turned off in Settings.']
  ], 7.6, 1.48, 5.05, 5.2, { size: 12.5, gap: 9 })
}

// ================= 14. Front and back =================
if (want(14)) {
  const s = page('All-round service', 'From what visitors see to what only Google sees')
  const left = [
    ['What visitors see', 'Speed on phone and desktop, page layout, headings, photos missing a description, and whether the next step is clear.', C.sky, C.skySoft],
    ['What only Google sees', 'Titles and descriptions in search results, broken links, site settings, and which pages were actually read.', C.primary, C.primarySoft],
    ['What only AI sees', 'Hidden labels, FAQs, and whether crawlers such as those used by AI assistants are allowed to read the site.', C.emerald, C.emeraldSoft],
    ['Then, one issue at a time', 'The fix list puts the biggest wins first. Each fix says why it matters and gives the text or code to paste.', C.amberDark, C.amberSoft]
  ]
  const gap = 0.2
  const w = (CW - gap) / 2
  const h = 2.15
  left.forEach(([title, body, fg, bg], i) => {
    const x = MX + (i % 2) * (w + gap)
    const y = 1.5 + Math.floor(i / 2) * (h + gap)
    card(s, x, y, w, h)
    badge(s, String(i + 1), x + 0.28, y + 0.28, { d: 0.48, size: 15, color: fg, fill: bg })
    text(s, title, { x: x + 0.92, y: y + 0.3, w: w - 1.2, h: 0.44, fontSize: 17, bold: true, valign: 'middle' })
    text(s, body, { x: x + 0.28, y: y + 0.98, w: w - 0.56, h: 0.95, fontSize: 13.5, color: C.muted, lineSpacingMultiple: 1.15 })
  })
  text(s, 'This is the part a blog writer alone does not cover: the website itself, front and back.',
    { x: MX, y: 6.2, w: CW, h: 0.32, fontSize: 14, bold: true, color: C.primary, align: 'center' })
}

// ================= 15. Pricing =================
if (want(15)) {
  const s = page('Pricing', 'A small-business price, with a 7-day free trial')
  const h = framed(s, 'compare/seoexpress-pricing.png', MX, 1.4, 7.4, R.home)
  text(s, 'www.seoexpress.ai/pricing, monthly prices.', { x: MX, y: 1.4 + h + 0.1, w: 7.4, h: 0.26, fontSize: 11, color: C.muted, align: 'center' })
  bullets(s, [
    ['Explore, $49.', '1 website, 4 articles a month, 1 AI assistant. $39 a month billed yearly.'],
    ['Growth, $99.', '2 websites, 12 articles, up to 3 AI assistants. Adds backlink analysis, personas and UX suggestions.'],
    ['Accelerate, $249.', '5 websites, 40 articles, all 6 AI assistants. $199 a month billed yearly.'],
    ['The trial.', '7 days, $0 today. Cancel any time. No tech skills needed.']
  ], 8.3, 1.5, 4.35, 5.0, { size: 13, gap: 11 })
}

// ================= 16. Closing =================
if (want(16)) {
  const s = pptx.addSlide()
  pageNo += 1
  s.background = { color: C.primary }
  wordmark(s, 0, 1.15, 20, { seo: C.amber, rest: C.white, w: W, align: 'center' })
  text(s, [{ text: 'Worth introducing', options: { breakLine: true } }, { text: 'because it does the whole job.' }],
    { x: 1, y: 2.05, w: W - 2, h: 1.55, fontSize: 32, bold: true, color: C.white, align: 'center', valign: 'middle' })
  text(s, 'Scan the website. Check what AI says. Fix what is hidden. Write in the customer\'s language. Then let it keep going.',
    { x: 1.6, y: 3.75, w: W - 3.2, h: 0.7, fontSize: 16, color: C.white, align: 'center' })
  pill(s, 'www.seoexpress.ai', W / 2 - 2, 4.7, { w: 4, h: 0.68, size: 20, color: C.ink, fill: C.amber })
  text(s, '7-day free trial   ·   $0 today   ·   Cancel anytime',
    { x: 1.5, y: 5.65, w: W - 3, h: 0.32, fontSize: 13, bold: true, color: C.white, align: 'center' })
}

pptx.writeFile({ fileName: OUT }).then(file => console.log(`saved ${file} (${pageNo} slides, font ${FONT})`))
