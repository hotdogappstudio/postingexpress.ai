// Builds the SEOExpress.ai introduction deck as a .pptx that Google Slides opens directly.
// Kept next to the deck so a translated version can be made by changing the words below and running it again.
//
// It needs the "pptxgenjs" package, which is not one of the website's packages on purpose. Install it in a folder
// outside this project (npm install pptxgenjs), copy this file there, then:
//   node build-deck.cjs <output.pptx> <folder with the screenshots, i.e. marketing/shots>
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
  sky: '0369A1', skySoft: 'E0F2FE', link: '1A0DAB'
}

const pptx = new PptxGenJS()
pptx.layout = 'LAYOUT_WIDE' // 13.333 x 7.5 in, 16:9
pptx.title = 'SEOExpress.ai introduction'
pptx.company = 'SEOExpress.ai'
pptx.theme = { headFontFace: FONT, bodyFontFace: FONT }

const W = 13.333
const MX = 0.65
const CW = W - MX * 2
let pageNo = 0
// DECK_ONLY=3,7 builds only those slides, to find the one a problem is on.
const ONLY = process.env.DECK_ONLY ? new Set(process.env.DECK_ONLY.split(',').map(Number)) : null
const want = n => !ONLY || ONLY.has(n)

// ---------- small building blocks ----------
const text = (s, value, o) => s.addText(value, { fontFace: FONT, color: C.ink, margin: 0, valign: 'top', ...o })
const card = (s, x, y, w, h, o = {}) => s.addShape(pptx.ShapeType.roundRect, {
  x, y, w, h, rectRadius: o.radius ?? 0.16, fill: { color: o.fill ?? C.white }, line: { color: o.line ?? C.border, width: o.lineWidth ?? 1 }
})
/** How wide a pill has to be for its label. */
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
/** A row of pills, wrapping to a new row when the width runs out. Returns the y under the last row. */
const pillRow = (s, labels, x, y, maxW, o = {}) => {
  const size = o.size ?? 11
  const h = o.h ?? 0.36
  const gap = o.gap ?? 0.14
  let cx = x
  let cy = y
  for (const label of labels) {
    const w = pillW(label, size)
    if (cx + w > x + maxW + 0.001) { cx = x; cy += h + gap }
    pill(s, label, cx, cy, { ...o, w, h, size })
    cx += w + gap
  }
  return cy + h
}
// A circle takes no corner radius: PowerPoint refuses to open a file where an ellipse has one.
const badge = (s, label, x, y, o = {}) => s.addText(label, {
  ...(o.round ? { shape: pptx.ShapeType.ellipse } : { shape: pptx.ShapeType.roundRect, rectRadius: 0.1 }), x, y, w: o.d ?? 0.5, h: o.d ?? 0.5, margin: 0,
  align: 'center', valign: 'middle', fontFace: FONT, fontSize: o.size ?? 16, bold: true, color: o.color ?? C.primary,
  fill: { color: o.fill ?? C.primarySoft }, line: { color: o.fill ?? C.primarySoft, width: 1 }
})
/** Bullet points in one text box. Each item is a string, or [bold lead, rest]. */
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
  const pad = 0.1
  const h = (w - pad * 2) / ratio + pad * 2
  card(s, x, y, w, h, { radius: 0.14 })
  s.addImage({ path: shot(file), x: x + pad, y: y + pad, w: w - pad * 2, h: h - pad * 2 })
  return h
}

/** A normal slide: cream background, small purple line, heading, and the name and page number at the bottom. */
function page(eyebrow, title, o = {}) {
  const s = pptx.addSlide()
  pageNo += 1
  const dark = !!o.dark
  s.background = { color: dark ? C.primary : C.cream }
  if (eyebrow) text(s, eyebrow.toUpperCase(), { x: MX, y: 0.5, w: CW, h: 0.3, fontSize: 12, bold: true, color: dark ? C.amber : C.primary })
  if (title) text(s, title, { x: MX, y: 0.84, w: CW, h: 0.62, fontSize: 28, bold: true, color: dark ? C.white : C.ink })
  wordmark(s, MX, 6.98, 11, dark ? { seo: C.amber, rest: C.white } : {})
  text(s, String(pageNo), { x: W - MX - 1, y: 6.98, w: 1, h: 0.25, fontSize: 10, color: dark ? C.white : C.muted, align: 'right' })
  return s
}

// ================= 1. Title =================
if (want(1)) {
  const s = pptx.addSlide()
  pageNo += 1
  s.background = { color: C.cream }
  wordmark(s, MX, 0.6, 22)
  pill(s, 'SEO + GEO autopilot, built for Asia', MX, 1.72, { size: 12, h: 0.4 })
  text(s, [
    { text: 'More customers', options: { breakLine: true } },
    { text: 'from Google & ' }, { text: 'AI', options: { color: C.primary } }, { text: ',', options: { breakLine: true } },
    { text: 'while you sleep.' }
  ], { x: MX, y: 2.32, w: 6.7, h: 2.1, fontSize: 42, bold: true, lineSpacingMultiple: 0.98 })
  text(s, "SEOExpress.ai writes your articles, checks what ChatGPT and other AI assistants say about your business, and tells you what to fix. In plain words, in your customers' language.",
    { x: MX, y: 4.58, w: 6.1, h: 1.3, fontSize: 15, color: C.muted, lineSpacingMultiple: 1.15 })
  pillRow(s, ['7-day free trial', '$0 today', 'Set up in 2 minutes'], MX, 6.0, 6.5, { fill: C.white, line: C.border, color: C.ink, size: 11 })
  text(s, 'www.seoexpress.ai', { x: MX, y: 6.62, w: 4, h: 0.35, fontSize: 15, bold: true, color: C.primary })
  framed(s, 'hero-collage.png', 7.5, 1.35, 5.2, 1170 / 950)
  text(s, 'From the home page of www.seoexpress.ai', { x: 7.5, y: 5.72, w: 5.2, h: 0.25, fontSize: 10, color: C.muted, align: 'center' })
}

// ================= 2. The problem =================
if (want(2)) {
  const s = page('The problem', 'A lovely website. So where are the customers?')
  const pains = [
    ['I post blogs but nobody reads them', 'Hours of writing, and the visitor counter barely moves.', C.rose, C.roseSoft],
    ['ChatGPT recommends my competitor', "Customers ask AI for advice, and it doesn't know you exist.", C.amberDark, C.amberSoft],
    ['SEO agencies are way too expensive', "$1,000 to $3,000 a month, for reports you don't understand.", C.sky, C.skySoft],
    ["I don't have time for marketing", "You're busy running the business. Marketing always comes last.", C.primary, C.primarySoft]
  ]
  const gap = 0.25
  const w = (CW - gap * 3) / 4
  pains.forEach(([title, body, fg, bg], i) => {
    const x = MX + i * (w + gap)
    card(s, x, 1.85, w, 3.25)
    badge(s, '“', x + 0.28, 2.12, { d: 0.62, size: 30, color: fg, fill: bg })
    text(s, title, { x: x + 0.28, y: 2.98, w: w - 0.56, h: 0.95, fontSize: 16, bold: true, lineSpacingMultiple: 1.05 })
    text(s, body, { x: x + 0.28, y: 3.98, w: w - 0.56, h: 0.95, fontSize: 12, color: C.muted, lineSpacingMultiple: 1.15 })
  })
  card(s, MX, 5.4, CW, 1.1, { fill: C.primarySoft, line: C.primarySoft })
  text(s, [
    { text: 'Customers now look in two places: Google and AI assistants. ', options: { bold: true } },
    { text: 'A small business has to show up in both, without an agency budget or a marketing team.', options: { color: C.muted } }
  ], { x: MX + 0.4, y: 5.4, w: CW - 0.8, h: 1.1, fontSize: 15, valign: 'middle', lineSpacingMultiple: 1.15 })
}

// ================= 3. SEO vs GEO =================
if (want(3)) {
  const s = page('Two ways customers find you', 'SEO vs GEO: why you need both')
  const w = 5.62
  const y = 1.75
  const h = 3.95
  const xs = [MX, W - MX - w]
  const cards = [
    { tag: 'SEO', fg: C.sky, bg: C.skySoft, label: 'Search Engine Optimization', title: 'Get found on Google',
      points: ['Customers type a search on Google', 'Your website shows up near the top', 'They click through and visit your site'],
      where: 'Google, Bing and other search engines' },
    { tag: 'GEO', fg: C.emerald, bg: C.emeraldSoft, label: 'Generative Engine Optimization', title: 'Get recommended by AI',
      points: ['Customers ask an AI assistant for advice', 'AI answers with a few trusted names', 'Your business is one of them'],
      where: 'ChatGPT, Gemini, Perplexity, DeepSeek, Claude and Meta AI' }
  ]
  cards.forEach((c, i) => {
    const x = xs[i]
    card(s, x, y, w, h)
    pill(s, c.tag, x + 0.3, y + 0.3, { w: 0.85, h: 0.5, size: 16, color: c.fg, fill: c.bg })
    text(s, c.label.toUpperCase(), { x: x + 1.32, y: y + 0.28, w: w - 1.6, h: 0.22, fontSize: 9, bold: true, color: C.muted })
    text(s, c.title, { x: x + 1.32, y: y + 0.5, w: w - 1.6, h: 0.36, fontSize: 18, bold: true })
    card(s, x + 0.3, y + 1.02, w - 0.6, 1.22, { fill: C.box, line: C.box, radius: 0.12 })
    if (i === 0) {
      card(s, x + 0.45, y + 1.14, w - 0.9, 0.36, { radius: 0.18, line: C.white })
      text(s, 'coffee shop near me', { x: x + 0.65, y: y + 1.14, w: w - 1.3, h: 0.36, fontSize: 11, color: C.muted, valign: 'middle' })
      badge(s, '#1', x + 0.5, y + 1.64, { d: 0.44, size: 11, color: C.ink, fill: C.amber, round: true })
      text(s, [
        { text: 'yourshop.com', options: { fontSize: 9, color: C.emerald, breakLine: true } },
        { text: 'Your Shop — Fresh Coffee & Brunch', options: { fontSize: 12, bold: true, color: C.link } }
      ], { x: x + 1.08, y: y + 1.6, w: w - 1.6, h: 0.52, valign: 'middle' })
    } else {
      s.addText("Where's a good coffee shop near me?", {
        shape: pptx.ShapeType.roundRect, rectRadius: 0.14, x: x + w - 0.45 - 3.25, y: y + 1.12, w: 3.25, h: 0.34, margin: 0,
        align: 'center', valign: 'middle', fontFace: FONT, fontSize: 10.5, color: C.white, fill: { color: C.primary }, line: { color: C.primary, width: 1 }
      })
      card(s, x + 0.45, y + 1.54, 4.3, 0.6, { radius: 0.12, line: C.white })
      text(s, [
        { text: 'Many locals recommend ' }, { text: 'Your Shop', options: { bold: true, color: C.primary } },
        { text: ' for fresh coffee and a cosy brunch.' }
      ], { x: x + 0.6, y: y + 1.54, w: 4.0, h: 0.6, fontSize: 10.5, valign: 'middle' })
    }
    bullets(s, c.points, x + 0.3, y + 2.42, w - 0.6, 0.95, { size: 12, gap: 4 })
    text(s, [{ text: 'Where it works: ', options: { bold: true, color: C.ink } }, { text: c.where }],
      { x: x + 0.3, y: y + 3.42, w: w - 0.6, h: 0.4, fontSize: 10.5, color: C.muted })
  })
  badge(s, '+', W / 2 - 0.3, y + h / 2 - 0.3, { d: 0.6, size: 24, color: C.white, fill: C.primary, round: true })
  card(s, MX, 5.92, CW, 0.82, { fill: C.primary, line: C.primary })
  text(s, [
    { text: 'SEO + GEO = more customers from every direction.  ', options: { bold: true, fontSize: 16 } },
    { text: 'SEOExpress.ai does both for you.', options: { fontSize: 13 } }
  ], { x: MX + 0.4, y: 5.92, w: CW - 0.8, h: 0.82, color: C.white, valign: 'middle', align: 'center' })
}

// ================= 4. How it works =================
if (want(4)) {
  const s = page('How it works', 'Type in your website. We do the rest.')
  const steps = [
    ['Type your website', 'Paste your link and tell us your market. No code, no developer, nothing to install to see your first report.', 'About 1 minute', 'FDE68A'],
    ['Get your plan', 'SEOExpress.ai reads your pages, checks Google and the AI assistants, and plans the articles and fixes that will help most.', 'First report in about a minute', 'DDD6FE'],
    ['Let it run on autopilot', 'Articles are written and published on the schedule you choose. Approve each one yourself, or let Autopilot handle it.', 'Every week', 'A7F3D0']
  ]
  const gap = 0.25
  const w = (CW - gap * 2) / 3
  steps.forEach(([title, body, time, bg], i) => {
    const x = MX + i * (w + gap)
    card(s, x, 1.8, w, 3.0)
    badge(s, String(i + 1), x + 0.3, 2.08, { d: 0.62, size: 20, color: C.ink, fill: bg })
    text(s, title, { x: x + 0.3, y: 2.92, w: w - 0.6, h: 0.38, fontSize: 18, bold: true })
    text(s, body, { x: x + 0.3, y: 3.34, w: w - 0.6, h: 0.98, fontSize: 12, color: C.muted, lineSpacingMultiple: 1.15 })
    text(s, time, { x: x + 0.3, y: 4.4, w: w - 0.6, h: 0.28, fontSize: 11.5, bold: true, color: C.primary })
  })
  text(s, 'Works with the website you already have', { x: MX, y: 5.08, w: CW, h: 0.3, fontSize: 13, bold: true })
  pillRow(s, ['Shopify', 'Wix', 'WordPress', 'SHOPLINE (coming soon)', 'Any other website'], MX, 5.46, CW,
    { fill: C.white, line: C.border, color: C.ink, size: 12, h: 0.42 })
  text(s, 'Articles publish straight to Shopify, Wix and WordPress blogs (WooCommerce included) once you connect your blog with a key from your store. SHOPLINE is coming soon. On any other website, copy and paste the finished article.',
    { x: MX, y: 6.1, w: CW, h: 0.5, fontSize: 10.5, color: C.muted })
}

// ================= 5. Core services =================
if (want(5)) {
  const s = page('Core services', 'Your full-time marketing helper')
  const services = [
    ['Website scan and report', 'Two scores out of 100, 16 checks and a 13-section report on how Google and AI see your website.', C.amberDark, C.amberSoft],
    ['AI visibility check', 'Asks ChatGPT, Gemini, DeepSeek, Perplexity, Claude and Meta AI real customer questions about your business.', C.emerald, C.emeraldSoft],
    ['Articles for SEO and GEO', 'Long, helpful articles in your brand voice, written to rank on Google and to be quoted by AI.', C.primary, C.primarySoft],
    ['Keyword and backlink analysis', 'Where you rank today, which keywords to target on which page, and which websites link to you.', C.sky, C.skySoft],
    ['A fix list in plain words', 'Biggest wins first. Each fix says why it matters and gives you the text or code to paste.', C.rose, C.roseSoft],
    ['Autopilot', 'Plans your month, writes on your schedule and publishes to your blog, while you stay in control.', C.primary, C.primarySoft]
  ]
  const gap = 0.25
  const w = (CW - gap * 2) / 3
  const h = 2.25
  services.forEach(([title, body, fg, bg], i) => {
    const x = MX + (i % 3) * (w + gap)
    const y = 1.8 + Math.floor(i / 3) * (h + gap)
    card(s, x, y, w, h)
    badge(s, String(i + 1), x + 0.28, y + 0.28, { d: 0.5, size: 15, color: fg, fill: bg })
    text(s, title, { x: x + 0.95, y: y + 0.28, w: w - 1.2, h: 0.5, fontSize: 15.5, bold: true, valign: 'middle' })
    text(s, body, { x: x + 0.28, y: y + 1.0, w: w - 0.56, h: 1.05, fontSize: 12, color: C.muted, lineSpacingMultiple: 1.15 })
  })
}

// ================= 6. Scan and report =================
if (want(6)) {
  const s = page('Core service 1: scan and report', 'One scan shows how Google and AI see you')
  bullets(s, [
    ['Two scores out of 100:', 'Google (SEO) and AI (GEO), updated with every scan.'],
    ['16 checks:', '8 for Google and 8 for AI, each scored out of 10, the same for every website.'],
    ['A 13-section report:', 'performance, site audit, keywords, content plan, backlinks, UX and more, in plain words.'],
    ['What to fix first:', 'the biggest wins on top, with the text or code ready to paste.']
  ], MX, 1.85, 4.85, 3.7, { size: 13.5, gap: 12 })
  const stats = [['2', 'scores out of 100'], ['16', 'Google and AI checks'], ['13', 'report sections']]
  stats.forEach(([n, label], i) => {
    const x = MX + i * 1.65
    card(s, x, 5.62, 1.5, 1.05, { fill: C.primarySoft, line: C.primarySoft })
    text(s, n, { x, y: 5.68, w: 1.5, h: 0.5, fontSize: 24, bold: true, color: C.primary, align: 'center', valign: 'middle' })
    text(s, label, { x: x + 0.08, y: 6.2, w: 1.34, h: 0.4, fontSize: 9.5, color: C.muted, align: 'center' })
  })
  const fh = framed(s, 'dashboard.png', 5.85, 1.8, 6.83, 2480 / 1396)
  text(s, 'The dashboard, shown with sample data', { x: 5.85, y: 1.8 + fh + 0.1, w: 6.83, h: 0.25, fontSize: 10, color: C.muted, align: 'center' })
}

// ================= 7. AI visibility =================
if (want(7)) {
  const s = page('Core service 2: AI visibility', "See who AI recommends, and whether it's you")
  const fh = framed(s, 'ai-visibility-crop.png', MX, 1.8, 6.6, 2340 / 1126)
  text(s, 'A sample report. The blurred rows unlock on a paid plan.', { x: MX, y: 1.8 + fh + 0.1, w: 6.6, h: 0.25, fontSize: 10, color: C.muted, align: 'center' })
  text(s, 'The AI assistants we ask', { x: MX, y: 5.62, w: 6.6, h: 0.28, fontSize: 12, bold: true })
  // Six pills of one width, so they always sit on one row above the page footer.
  ;['ChatGPT', 'Gemini', 'DeepSeek', 'Perplexity', 'Claude', 'Meta AI'].forEach((label, i) =>
    pill(s, label, MX + i * 1.116, 5.98, { w: 1.02, h: 0.38, size: 10, fill: C.white, line: C.border, color: C.ink }))
  bullets(s, [
    ['Real customer questions.', 'We ask up to 6 AI assistants the questions your customers would ask about your kind of business.'],
    ['Asked at least twice.', 'Every question is repeated, and asked a third time when two answers disagree.'],
    ['Who wins instead of you.', 'See your mention rate, your share of voice and the competitors AI names.'],
    ['A tip for each platform.', 'Where each assistant gets its answers, and which crawler your website should allow.']
  ], 7.65, 1.85, 5.03, 4.7, { size: 13.5, gap: 13 })
}

// ================= 8. Articles =================
if (want(8)) {
  const s = page('Core service 3: articles on autopilot', 'Articles written for Google and for AI')
  bullets(s, [
    ['One article, two jobs.', 'Each article targets a keyword your customers search for, and ends with an FAQ that AI assistants can quote.'],
    ['It sounds like you.', 'SEOExpress.ai reads your website to learn your brand voice. Growth and Accelerate also write for your target audience.'],
    ['Plan my month.', 'Topic ideas come from your own keyword data and go onto a content calendar.'],
    ['You stay in control.', 'Approve and edit every article before it goes live, or switch on Autopilot.'],
    ['4, 12 or 40 articles a month,', 'depending on your plan.']
  ], MX, 1.85, 6.15, 4.8, { size: 13, gap: 11 })
  const x = 7.25
  const y = 1.8
  const w = W - MX - x
  card(s, x, y, w, 4.75)
  text(s, 'WHAT EVERY ARTICLE INCLUDES', { x: x + 0.35, y: y + 0.32, w: 3.2, h: 0.3, fontSize: 9, bold: true, color: C.muted, valign: 'middle' })
  pill(s, 'Ready to publish', x + w - 0.35 - 1.5, y + 0.3, { w: 1.5, h: 0.32, size: 9.5, color: C.emerald, fill: C.emeraldSoft })
  text(s, 'Best flowers for a first date in Hong Kong', { x: x + 0.35, y: y + 0.8, w: w - 0.7, h: 0.75, fontSize: 18, bold: true, lineSpacingMultiple: 1.05 })
  const checks = ['Main keyword in the title', '1,900 to 2,500 words, complete and helpful', 'An FAQ section that AI assistants can quote', 'A picture with a description for Google', 'Written in your brand voice and language']
  checks.forEach((label, i) => {
    const cy = y + 1.75 + i * 0.56
    badge(s, '✓', x + 0.35, cy, { d: 0.36, size: 12, color: C.emerald, fill: C.emeraldSoft, round: true })
    text(s, label, { x: x + 0.88, y: cy, w: w - 1.2, h: 0.36, fontSize: 12.5, valign: 'middle' })
  })
}

// ================= 9. Built for Asia: languages =================
if (want(9)) {
  const s = page('Built for Asia', "Speaks your customers' language", { dark: true })
  text(s, 'Most SEO tools work best in English. SEOExpress.ai is tuned for Asian markets: articles are written naturally, not translated word for word.',
    { x: MX, y: 1.52, w: 11.2, h: 0.7, fontSize: 15, color: C.white, lineSpacingMultiple: 1.15 })
  const langs = [
    ['廣東話', 'Cantonese'], ['繁體中文', 'Traditional Chinese (Taiwan)'], ['简体中文', 'Simplified Chinese'],
    ['日本語', 'Japanese'], ['한국어', 'Korean'], ['ภาษาไทย', 'Thai'],
    ['Tiếng Việt', 'Vietnamese'], ['Bahasa Indonesia', 'Indonesian'], ['Bahasa Melayu', 'Malay'],
    ['Filipino', 'Filipino'], ['English', 'English']
  ]
  const w = 2.0
  const h = 0.74
  const gap = 0.16
  langs.forEach(([own, english], i) => {
    const x = MX + (i % 3) * (w + gap)
    const y = 2.55 + Math.floor(i / 3) * (h + gap)
    card(s, x, y, w, h, { line: C.white, radius: 0.12 })
    text(s, [
      { text: own, options: { fontSize: 13.5, bold: true, breakLine: true } },
      { text: english, options: { fontSize: 8.5, color: C.muted } }
    ], { x: x + 0.16, y, w: w - 0.24, h, valign: 'middle' })
  })
  // The twelfth place in the grid says there are more.
  const mx = MX + 2 * (w + gap)
  const my = 2.55 + 3 * (h + gap)
  s.addText('+ 20 more languages', {
    shape: pptx.ShapeType.roundRect, rectRadius: 0.12, x: mx, y: my, w, h, margin: 0, align: 'center', valign: 'middle',
    fontFace: FONT, fontSize: 11.5, bold: true, color: C.ink, fill: { color: C.amber }, line: { color: C.amber, width: 1 }
  })
  text(s, 'Including Hindi, Arabic, French and Spanish.', { x: MX, y: 6.2, w: 6.4, h: 0.3, fontSize: 11, color: C.white })

  const x = 7.45
  const cw = W - MX - x
  card(s, x, 2.55, cw, 3.44, { fill: C.cream, line: C.cream })
  text(s, 'SAMPLE ARTICLE IN CANTONESE', { x: x + 0.35, y: 2.85, w: 3, h: 0.32, fontSize: 9, bold: true, color: C.muted, valign: 'middle' })
  pill(s, 'Ready to publish', x + cw - 0.35 - 1.5, 2.85, { w: 1.5, h: 0.32, size: 9.5, color: C.emerald, fill: C.emeraldSoft })
  text(s, '你好！', { x: x + 0.35, y: 3.38, w: 2, h: 0.3, fontSize: 12, bold: true, color: C.primary })
  text(s, '香港邊度買靚花？10間人氣花店推介', { x: x + 0.35, y: 3.72, w: cw - 0.7, h: 0.85, fontSize: 19, bold: true, lineSpacingMultiple: 1.1 })
  text(s, '想即日送花俾屋企人或者朋友？呢10間花店款式靚、價錢公道，仲可以即日送貨添！', { x: x + 0.35, y: 4.56, w: cw - 0.7, h: 0.75, fontSize: 12.5, color: C.muted, lineSpacingMultiple: 1.2 })
  ;['Local keyword research', 'Native tone and idioms'].forEach((label, i) =>
    pill(s, label, x + 0.35 + i * 2.27, 5.42, { w: 2.15, h: 0.32, size: 9.5, fill: C.white, line: C.border, color: C.muted }))
  text(s, 'Written like a local, not a translator.', { x, y: 6.2, w: cw, h: 0.3, fontSize: 11, bold: true, color: C.white, align: 'right' })
}

// ================= 10. Built for Asia: in the product =================
if (want(10)) {
  const s = page('Built for Asia', 'What Asia-first means in the product')
  const points = [
    ['Three kinds of Chinese, not one', 'Hong Kong Cantonese, Taiwan Traditional Chinese and Simplified Chinese are written the way local customers read and search, each in its own voice.', C.primary, C.primarySoft],
    ['Keyword research for your market', 'Real Google search data for Hong Kong, Taiwan, Japan, Korea, Singapore, Malaysia, Thailand, Vietnam, Indonesia and the Philippines, in the local language.', C.sky, C.skySoft],
    ['The AI assistants Asia uses', 'DeepSeek is tracked alongside ChatGPT, Gemini, Perplexity, Claude and Meta AI, so you see every place your customers ask.', C.emerald, C.emeraldSoft],
    ['Fits the way Asian shops work', 'Step-by-step help for Shopify, Wix and WordPress stores, and sign-in with Google, Facebook or LINE.', C.amberDark, C.amberSoft]
  ]
  const gap = 0.25
  const w = (CW - gap) / 2
  const h = 2.1
  points.forEach(([title, body, fg, bg], i) => {
    const x = MX + (i % 2) * (w + gap)
    const y = 1.8 + Math.floor(i / 2) * (h + gap)
    card(s, x, y, w, h)
    badge(s, String(i + 1), x + 0.3, y + 0.3, { d: 0.5, size: 15, color: fg, fill: bg })
    text(s, title, { x: x + 1.0, y: y + 0.3, w: w - 1.3, h: 0.5, fontSize: 17, bold: true, valign: 'middle' })
    text(s, body, { x: x + 0.3, y: y + 1.0, w: w - 0.6, h: 0.95, fontSize: 13, color: C.muted, lineSpacingMultiple: 1.15 })
  })
  text(s, 'Made for small businesses in Hong Kong · Taipei · Tokyo · Seoul · Bangkok · Ho Chi Minh City · Singapore',
    { x: MX, y: 6.5, w: CW, h: 0.3, fontSize: 11.5, bold: true, color: C.primary, align: 'center' })
}

// ================= 11. What makes us different =================
if (want(11)) {
  const s = page('Why SEOExpress.ai', 'Six things that set us apart')
  const points = [
    ['SEO, GEO and AI articles in one', 'Many tools only write AI articles and skip the SEO and GEO basics underneath. We scan your site, research keywords and check the AI assistants first, then write.', C.primary, C.primarySoft],
    ['A 13-section report', 'Up to about 20 minutes of reading, and one of the most complete analyses on the market: 16 checks, AI visibility, speed, site audit, keywords, backlinks, UX and more.', C.amberDark, C.amberSoft],
    ['A Learn centre for every level', 'SEO and GEO guides for beginner, intermediate and advanced readers, in plain English, so you understand what is being done to your website and why.', C.sky, C.skySoft],
    ['All-round, not just a blog writer', 'From what visitors see to what only Google and AI can see: speed, tags, hidden labels, crawler access. We find the issues and help you tackle them one by one.', C.rose, C.roseSoft],
    ['Set it once, it posts by itself', 'Pick your keywords and a posting pattern: set weekdays, every few days or daily. Autopilot plans, writes and publishes to your Shopify, Wix or WordPress blog.', C.emerald, C.emeraldSoft],
    ['A weekly wrap-up by email', "Every week Autopilot re-checks your website and emails you how your scores moved, the fixes still waiting and this month's articles, so you know when to come back.", C.primary, C.primarySoft]
  ]
  const gap = 0.16
  const w = (CW - 0.25) / 2
  const h = 1.48
  points.forEach(([title, body, fg, bg], i) => {
    const x = MX + (i % 2) * (w + 0.25)
    const y = 1.7 + Math.floor(i / 2) * (h + gap)
    card(s, x, y, w, h)
    badge(s, String(i + 1), x + 0.28, y + 0.26, { d: 0.56, size: 17, color: fg, fill: bg })
    text(s, title, { x: x + 1.08, y: y + 0.2, w: w - 1.36, h: 0.32, fontSize: 15, bold: true, valign: 'middle' })
    text(s, body, { x: x + 1.08, y: y + 0.56, w: w - 1.36, h: 0.84, fontSize: 11.5, color: C.muted, lineSpacingMultiple: 1.13 })
  })
  text(s, 'Not a single content tool: an all-round service, from the back end of your website to the front.',
    { x: MX, y: 6.56, w: CW, h: 0.3, fontSize: 11.5, bold: true, color: C.primary, align: 'center' })
}

// ================= 12. Versus other AI content tools =================
if (want(12)) {
  const s = page('Why SEOExpress.ai', 'More than just a content writer')
  const yes = { text: '✓', options: { color: C.emerald, bold: true, fontSize: 15, align: 'center' } }
  const no = { text: '✕', options: { color: C.roseMid, bold: true, fontSize: 13, align: 'center' } }
  const ours = { text: '✓', options: { color: C.primary, bold: true, fontSize: 16, align: 'center', fill: { color: C.primarySoft } } }
  const head = (t, o = {}) => ({ text: t, options: { bold: true, fontSize: 11.5, color: C.muted, align: 'center', ...o } })
  const features = [
    ['AI-written articles', 'Helpful articles written for you', true, true],
    ['Keyword research', 'Finds the words your customers really search for', true, true],
    ['Backlink analysis and link advice', 'Shows who links to you and where to earn more links', false, false],
    ['SEO fix suggestions for your pages', 'Tells you exactly what to change, with the text to paste', true, true],
    ['Target-audience personas', 'Writes for your real customers, not for everyone', false, true],
    ['UX and UI suggestions', 'Ways to make your website easier to use', false, false],
    ['AI visibility improvement (GEO)', 'Helps ChatGPT and other AI assistants recommend you', false, false],
    ['AI platform status', 'How you show up on ChatGPT, Gemini, Perplexity, DeepSeek and more', false, false]
  ]
  const rows = [[
    head('What you get', { align: 'left' }),
    { text: [{ text: 'SEO', options: { color: C.primary } }, { text: 'Express.ai', options: { color: C.ink } }], options: { bold: true, fontSize: 13, align: 'center', fill: { color: C.primarySoft } } },
    head('Typical tool A'), head('Typical tool B')
  ]]
  for (const [name, desc, a, b] of features) {
    rows.push([
      { text: [{ text: name, options: { bold: true, fontSize: 12, color: C.ink, breakLine: true } }, { text: desc, options: { fontSize: 9.5, color: C.muted } }], options: {} },
      ours, a ? yes : no, b ? yes : no
    ])
  }
  const count = col => `${features.filter(f => f[col]).length}/${features.length}`
  rows.push([
    { text: 'Total', options: { bold: true, fontSize: 12 } },
    { text: `${features.length}/${features.length}`, options: { bold: true, fontSize: 14, color: C.primary, align: 'center', fill: { color: C.primarySoft } } },
    { text: count(2), options: { bold: true, fontSize: 12, color: C.muted, align: 'center' } },
    { text: count(3), options: { bold: true, fontSize: 12, color: C.muted, align: 'center' } }
  ])
  s.addTable(rows, {
    x: MX, y: 1.62, w: CW, colW: [CW - 6.3, 2.1, 2.1, 2.1], rowH: [0.42, ...features.map(() => 0.5), 0.42],
    fontFace: FONT, color: C.ink, valign: 'middle', margin: [0, 0.1, 0, 0.14], fill: { color: C.white },
    border: { type: 'solid', pt: 0.75, color: C.border }
  })
  text(s, 'Tool A and Tool B stand for typical online AI content generators. The comparison is the one published on www.seoexpress.ai.',
    { x: MX, y: 6.55, w: CW, h: 0.3, fontSize: 9.5, color: C.muted })
}

// ================= 13. Versus an agency or doing it yourself =================
if (want(13)) {
  const s = page('Compare your options', 'SEOExpress.ai vs an agency vs doing it yourself')
  const options = [
    ['Price', 'From $39/mo billed yearly', '$1,000 to $3,000 a month', 'Free in money, costs your time'],
    ['Covers Google and AI assistants', 'Yes, SEO and GEO', 'Depends on the agency', 'Only if you learn both'],
    ['Tech skills needed', 'None', 'Usually none', 'Some'],
    ['Languages', '12+ Asian languages', 'Depends on the agency', 'Depends on you'],
    ['Free trial', '7 days, $0 today', 'Rarely', 'Not applicable'],
    ['Research data', 'All of it, yours to view anytime', 'Usually just a summary report', 'All yours, but a lot of work to gather']
  ]
  const head = (t, o = {}) => ({ text: t, options: { bold: true, fontSize: 12, color: C.muted, ...o } })
  const rows = [[
    head('Question to ask'),
    { text: [{ text: 'SEO', options: { color: C.primary } }, { text: 'Express.ai', options: { color: C.ink } }], options: { bold: true, fontSize: 14, fill: { color: C.primarySoft } } },
    head('SEO agency'), head('Do it yourself')
  ]]
  for (const [question, mine, agency, diy] of options) {
    rows.push([
      { text: question, options: { bold: true, fontSize: 13 } },
      { text: mine, options: { bold: true, fontSize: 13, color: C.primaryDark, fill: { color: C.primarySoft } } },
      { text: agency, options: { fontSize: 12, color: C.muted } },
      { text: diy, options: { fontSize: 12, color: C.muted } }
    ])
  }
  s.addTable(rows, {
    x: MX, y: 1.75, w: CW, colW: [3.3, 3.13, 2.8, 2.8], rowH: [0.5, ...options.map(() => 0.66)],
    fontFace: FONT, color: C.ink, valign: 'middle', margin: [0, 0.1, 0, 0.16], fill: { color: C.white },
    border: { type: 'solid', pt: 0.75, color: C.border }
  })
}

// ================= 14. Pricing =================
if (want(14)) {
  const s = page('Pricing', 'Cheaper than one agency meeting')
  const plans = [
    { name: 'Explore', tag: 'For solo founders and local shops getting started.', monthly: 49, yearly: 39, features: [
      '1 website, 1 team seat', '4 articles a month', '1 full scan + 4 quick refreshes a month', 'AI check: 1 assistant, 5 questions',
      'Top 10 Google rankings, up to 10 keywords to target', 'SEO and GEO fix suggestions'] },
    { name: 'Growth', tag: 'For growing online stores and brands.', monthly: 99, yearly: 79, popular: true, features: [
      '2 websites, 3 team seats', '12 articles a month', '3 full scans + 12 quick refreshes a month', 'AI check: up to 3 assistants, 10 questions each',
      'Top 25 Google rankings, up to 20 keywords to target', 'Adds backlink analysis, audience personas and UX suggestions'] },
    { name: 'Accelerate', tag: 'For multi-brand owners and boutique agencies.', monthly: 249, yearly: 199, features: [
      '5 websites, 6 team seats', '40 articles a month', '12 full scans + 30 quick refreshes a month', 'AI check: all 6 assistants, 20 questions each',
      'Top 50 Google rankings, up to 25 keywords to target', 'Adds an onboarding specialist, API and custom CMS webhooks'] }
  ]
  const gap = 0.25
  const w = (CW - gap * 2) / 3
  const y = 1.72
  const h = 4.74
  plans.forEach((p, i) => {
    const x = MX + i * (w + gap)
    card(s, x, y, w, h, p.popular ? { line: C.primary, lineWidth: 2.25 } : {})
    if (p.popular) pill(s, 'Most popular', x + w - 0.3 - 1.3, y + 0.26, { w: 1.3, h: 0.32, size: 9.5, color: C.ink, fill: C.amber })
    text(s, p.name, { x: x + 0.3, y: y + 0.24, w: 2, h: 0.38, fontSize: 18, bold: true })
    text(s, p.tag, { x: x + 0.3, y: y + 0.66, w: w - 0.6, h: 0.42, fontSize: 10, color: C.muted, lineSpacingMultiple: 1.1 })
    text(s, [{ text: `$${p.monthly}`, options: { fontSize: 30, bold: true } }, { text: ' / month', options: { fontSize: 12, color: C.muted } }],
      { x: x + 0.3, y: y + 1.12, w: w - 0.6, h: 0.55, valign: 'bottom' })
    text(s, `or $${p.yearly} / month, billed yearly`, { x: x + 0.3, y: y + 1.7, w: w - 0.6, h: 0.26, fontSize: 10.5, bold: true, color: C.emerald })
    s.addShape(pptx.ShapeType.line, { x: x + 0.3, y: y + 2.08, w: w - 0.6, h: 0, line: { color: C.border, width: 1 } })
    bullets(s, p.features, x + 0.3, y + 2.2, w - 0.55, 2.3, { size: 11, gap: 5, indent: 12 })
  })
  text(s, '7-day free trial  ·  $0 today  ·  Cancel anytime  ·  Yearly billing saves 20%  ·  Prices in US dollars',
    { x: MX, y: 6.58, w: CW, h: 0.3, fontSize: 11.5, bold: true, color: C.primary, align: 'center' })
}

// ================= 15. Closing =================
if (want(15)) {
  const s = pptx.addSlide()
  pageNo += 1
  s.background = { color: C.primary }
  wordmark(s, 0, 1.25, 20, { seo: C.amber, rest: C.white, w: W, align: 'center' })
  text(s, [{ text: 'Go on holiday.', options: { breakLine: true } }, { text: 'Your website keeps growing.' }],
    { x: 1, y: 2.1, w: W - 2, h: 1.7, fontSize: 40, bold: true, color: C.white, align: 'center', valign: 'middle', lineSpacingMultiple: 1.0 })
  text(s, 'Start your 7-day free trial and see your first report in about a minute.',
    { x: 1.5, y: 3.95, w: W - 3, h: 0.45, fontSize: 16, color: C.white, align: 'center' })
  pill(s, 'www.seoexpress.ai', W / 2 - 2, 4.75, { w: 4, h: 0.72, size: 20, color: C.ink, fill: C.amber })
  text(s, '$0 today  ·  Cancel anytime  ·  No tech skills needed',
    { x: 1.5, y: 5.8, w: W - 3, h: 0.3, fontSize: 12.5, bold: true, color: C.white, align: 'center' })
}

pptx.writeFile({ fileName: OUT }).then(file => console.log(`saved ${file} (${pageNo} slides, font ${FONT})`))
