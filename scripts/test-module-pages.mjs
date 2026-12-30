// What the public pages say once the product is sold in modules (SEO & GEO Scan, AI Content, Social Publish): the
// lists of the price picker (shared/utils/moduleFeatures.ts), the compare chart (moduleComparison in
// shared/utils/planCompare.ts), what a free trial includes, and the module lines of the pages staff can edit.
// Everything is held against the tables the server enforces (plans.ts, schemas.ts) and the prices (modules.ts), so a
// page can never promise a number the product does not give.
// Plain rules and file reads: no database, no network, no AI.
//   npm run test:module-pages
import { build } from 'esbuild'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

const dir = mkdtempSync(join(tmpdir(), 'module-pages-'))
const out = join(dir, 'all.mjs')
await build({
  stdin: {
    contents: [
      "export * from './shared/utils/moduleFeatures.ts'",
      "export { moduleComparison, planComparison } from './shared/utils/planCompare.ts'",
      "export { MODULES, MODULES_ON_SALE, MODULE_TERMS_DAY, POPULAR_SIZE, moduleOnSale, modulePrice, lowestModulePrice } from './shared/utils/modules.ts'",
      "export { EXTRA_MODULE, MODULE_IDS } from './shared/utils/entitlements.ts'",
      "export { BLOG_PLATFORM_LIVE } from './shared/utils/blogPlatforms.ts'",
      "export { PLANS, SCAN_QUOTAS, AI_SCAN_LIMITS, AI_ASSISTANTS, KEYWORD_LIMITS, ACTION_LIMITS, PLAN_EXTRAS, TRIAL_QUOTA, planFeatures, planIncludes } from './shared/utils/plans.ts'",
      "export { TRIAL_ARTICLES, TRIAL_IMAGE_LIMIT, TRIAL_IDEA_REQUESTS } from './shared/utils/schemas.ts'",
      "export { homeText } from './shared/pages/home.ts'",
      "export { faqText } from './shared/pages/faq.ts'",
      "export { pageTextItems, resolvePageText } from './shared/utils/pageText.ts'",
      "export { sitePage, fillPageText } from './shared/utils/sitePages.ts'"
    ].join('\n'),
    resolveDir: process.cwd(), loader: 'ts'
  },
  bundle: true, format: 'esm', platform: 'node', outfile: out, logLevel: 'error'
})
const m = await import(pathToFileURL(out).href)
const read = file => readFileSync(file, 'utf8')
const test = (name, run) => { run(); console.log(`✓ ${name}`) }

const SIZES = Object.keys(m.PLANS)
const bySize = cell => SIZES.map(cell)
// A row has stars around the words the list shows in bold (held in a test of its own, below). Everything else here is
// about the words alone: `features` is moduleFeatures without the stars.
const words = text => text.replaceAll('**', '')
const features = (module, size) => m.moduleFeatures(module, size).map(f => ({ ...f, text: words(f.text) }))
const texts = (module, size) => features(module, size).map(f => f.text)
const row = (module, size, match) => {
  const found = features(module, size).filter(f => match.test(f.text))
  assert.equal(found.length, 1, `${module} ${size}: exactly one row matches ${match}`)
  return found[0]
}

// ---------- The lists of the price picker ----------

test('every size of a module has the same rows in the same order', () => {
  const rows = { scan: 13, content: 9, social: 6 }
  for (const module of m.MODULE_IDS) {
    for (const size of SIZES) assert.equal(features(module, size).length, rows[module], `${module} ${size}: ${rows[module]} rows`)
    // A row a size does not include is listed in the same place, with the words of the size that has it.
    const top = texts(module, 'agency')
    for (const size of SIZES) features(module, size).forEach((f, i) => { if (!f.included) assert.equal(f.text, top[i], `${module} ${size} row ${i + 1}: crossed out where it is offered`) })
    assert.ok(features(module, 'agency').every(f => f.included), `${module}: the largest size has every row`)
    assert.equal(new Set(top).size, top.length, `${module}: no row twice`)
  }
})

test('SEO & GEO Scan: scans, the AI check and the analysis, with the numbers of its own size', () => {
  for (const size of SIZES) {
    const q = m.SCAN_QUOTAS[size]
    const ai = m.AI_SCAN_LIMITS[size]
    const kw = m.KEYWORD_LIMITS[size]
    const list = texts('scan', size)
    assert.equal(list[0], `${q.full} full ${q.full > 1 ? 'scans' : 'scan'} + ${q.lite} quick refreshes per month`)
    assert.equal(list[1], `${q.full} AI visibility ${q.full > 1 ? 'checks' : 'check'} per month, one in every full scan`)
    assert.match(list[2], new RegExp(`^Each check asks (1|up to ${ai.engines}|all ${ai.engines}) AI assistants? .*${ai.questions} customer questions`))
    assert.match(list[3], /^Choose from ChatGPT, /)
    assert.equal(list[4], 'SEO & GEO optimization suggestions')
    assert.equal(list[5], `Keyword analysis: your top ${kw.ranked} Google rankings & up to ${kw.planMax} keywords to target`)
    // The rows the plan cards have too are the cards' own rows, so the two can never say different things.
    const card = m.planFeatures(size).map(f => words(f.text))
    for (const i of [0, 1, 2, 3, 4, 5, 6]) assert.ok(card.includes(list[i]), `scan ${size}: "${list[i]}" is a row of the plan card`)
    assert.ok(!list.some(t => /article|post/i.test(t)), `scan ${size}: nothing of AI Content or Social Publish`)
  }
})

test('AI Content: articles, pictures, Autopilot and publishing, with the numbers of its own size', () => {
  for (const size of SIZES) {
    const list = texts('content', size)
    assert.equal(list[0], `${m.PLANS[size].articlesPerMonth} articles per month, each written for both SEO & GEO`)
    assert.deepEqual(list.slice(1, 3), ['A cover picture with every article', 'Autopilot plans, writes and publishes your articles'])
    assert.match(list[3], /^Publish straight to Shopify, Wix, WordPress and Cafe24$/, 'only the platforms that are switched on')
    assert.ok(!list.some(t => /scan|backlink|keyword analysis|social post/i.test(t)), `content ${size}: nothing of SEO & GEO Scan or Social Publish`)
  }
  // The same words as the rows of the plans' compare chart.
  const chart = m.planComparison().flatMap(g => g.rows.map(r => r.label))
  for (const t of texts('content', 'growth').slice(1, 5)) assert.ok(chart.includes(t), `"${t}" is a row of the plans' chart`)
})

test('Social Publish: the posts of its size, which is always AI Content\'s', () => {
  for (const size of SIZES) {
    assert.equal(texts('social', size)[0], `${m.ACTION_LIMITS.social_posts.plans[size]} sets of social posts per month, one set for each article`)
    assert.equal(texts('social', size)[1], `${m.ACTION_LIMITS.x_posts.plans[size]} posts to X per month`)
    assert.equal(m.ACTION_LIMITS.social_posts.plans[size], m.PLANS[size].articlesPerMonth, 'one set for each article of the size')
  }
})

test('the extras of the bigger sizes are on the list of the module they belong to, and nowhere else', () => {
  const EXTRA_ROW = { backlinks: /^Backlink analysis/, rivals: /^Competitor gap/, ux: /^UX suggestions$/, personas: /^Target audience personas$/ }
  assert.deepEqual(Object.keys(EXTRA_ROW).sort(), Object.keys(m.EXTRA_MODULE).sort(), 'every extra has a row')
  for (const [extra, match] of Object.entries(EXTRA_ROW)) {
    for (const size of SIZES) {
      assert.equal(row(m.EXTRA_MODULE[extra], size, match).included, m.planIncludes(size, extra), `${extra} at ${size}`)
      for (const other of m.MODULE_IDS.filter(id => id !== m.EXTRA_MODULE[extra])) assert.ok(!texts(other, size).some(t => match.test(t)), `${extra} is not on the list of ${other}`)
    }
  }
})

test('websites, people and the Accelerate perks follow each module\'s own size', () => {
  for (const module of m.MODULE_IDS) {
    for (const size of SIZES) {
      const p = m.PLANS[size]
      assert.equal(row(module, size, /^Works on /).text, p.siteLimit > 1 ? `Works on up to ${p.siteLimit} websites` : 'Works on 1 website')
      assert.equal(row(module, size, /team seat/).text, `${p.seatLimit} team ${p.seatLimit > 1 ? 'seats' : 'seat'}`)
      for (const perk of [/^Dedicated onboarding specialist$/, /^API & custom CMS webhooks$/]) {
        assert.deepEqual({ ...row(module, size, perk), text: '' }, { text: '', included: size === 'agency', account: true }, `${module} ${size}: an Accelerate perk, marked as the account's`)
      }
      // Nothing else is marked as the account's.
      assert.equal(features(module, size).filter(f => f.account).length, 2)
    }
  }
  assert.deepEqual(bySize(s => m.PLANS[s].siteLimit), [1, 2, 5])
  assert.deepEqual(bySize(s => m.PLANS[s].seatLimit), [1, 3, 6])
})

test('in bold: exactly what differs from one size to the next', () => {
  // The owner's rule (29 December 2026): compare the sizes, and put in bold what varies between them. That is every
  // amount, and the name of everything only the bigger sizes have. The stars in a row mark those words.
  const raw = (module, size) => m.moduleFeatures(module, size)
  assert.deepEqual(raw('scan', 'agency').map(f => f.text), [
    '**12 full scans** + **30 quick refreshes** per month',
    '**12 AI visibility checks** per month, one in every full scan',
    'Each check asks up to **6 AI assistants** of your choice **20 customer questions** each',
    'Choose from ChatGPT, Gemini, DeepSeek, Perplexity, Claude, Meta AI & Grok',
    'SEO & GEO optimization suggestions',
    'Keyword analysis: your top **50 Google rankings** & up to **25 keywords** to target',
    '**Backlink analysis**: total links, referring domains & top linking sites',
    '**Competitor gap**: the Google keywords your competitors are found for and you are not',
    '**UX suggestions**',
    'Works on up to **5 websites**',
    '**6 team seats**',
    '**Dedicated onboarding specialist**',
    '**API & custom CMS webhooks**'
  ])
  assert.deepEqual(raw('content', 'agency').map(f => f.text), [
    '**40 articles** per month, each written for both SEO & GEO',
    'A cover picture with every article',
    'Autopilot plans, writes and publishes your articles',
    'Publish straight to Shopify, Wix, WordPress and Cafe24',
    '**Target audience personas**',
    'Works on up to **5 websites**',
    '**6 team seats**',
    '**Dedicated onboarding specialist**',
    '**API & custom CMS webhooks**'
  ])
  assert.deepEqual(raw('scan', 'starter').slice(0, 3).map(f => f.text), [
    '**1 full scan** + **4 quick refreshes** per month',
    '**1 AI visibility check** per month, one in every full scan',
    'Each check asks **1 AI assistant** of your choice **5 customer questions**'
  ])
  assert.equal(raw('content', 'starter')[5].text, 'Works on **1 website**')
  // The rule, row by row, so a new row cannot forget it: a row has bold words when its words or its tick differ
  // between the sizes, and only then.
  for (const module of m.MODULE_IDS) {
    raw(module, 'agency').forEach((_, i) => {
      const rows = SIZES.map(size => raw(module, size)[i])
      const differs = new Set(rows.map(f => `${words(f.text)}|${f.included}`)).size > 1
      for (const f of rows) {
        assert.equal(f.text.includes('**'), differs, `${module} row ${i + 1} "${words(f.text)}": bold exactly when it differs between sizes`)
        // Every pair of stars holds words, with no space right inside: otherwise the page would show the stars.
        const parts = f.text.split('**')
        assert.ok(parts.length % 2 === 1 && parts.every((part, n) => n % 2 === 0 || (part && part === part.trim())), f.text)
      }
    })
  }
  // Both kinds of price card draw the bold (PageText), and a crossed-out row is shown as its words alone.
  for (const file of ['app/components/ModulePriceCards.vue', 'app/components/PricingCards.vue']) {
    const card = read(file)
    assert.ok(/<PageText v-if="f\.included" tag="span"[^>]*bold="font-extrabold text-foreground" :text="f\.text" \/>/.test(card), `${file}: an included row is drawn with its bold words`)
    assert.ok(/<s>\{\{ plainPageText\(f\.text\) \}\}<\/s>/.test(card), `${file}: a crossed-out row has no stars`)
    assert.ok(!/\{\{ f\.text \}\}/.test(card), `${file}: no row is shown as typed, stars and all`)
  }
})

// ---------- The AI questions ----------

test('the AI questions of a full scan and of a month are worked out from the allowance tables', () => {
  for (const size of SIZES) {
    const asked = m.aiQuestionsAsked(size)
    assert.equal(asked.perScan, m.AI_SCAN_LIMITS[size].engines * m.AI_SCAN_LIMITS[size].questions)
    assert.equal(asked.perMonth, asked.perScan * m.SCAN_QUOTAS[size].full)
  }
  // The numbers the owner's plan of the modules expects. If a table changes, this says so.
  assert.deepEqual(bySize(s => m.aiQuestionsAsked(s).perScan), [5, 30, 120])
  assert.deepEqual(bySize(s => m.aiQuestionsAsked(s).perMonth), [5, 90, 1440])
})

// ---------- The compare chart ----------

for (const cycle of ['monthly', 'yearly']) {
  const chart = m.moduleComparison(cycle)
  const group = module => chart.find(g => g.module === module)
  const cells = (module, label) => {
    const found = group(module).rows.find(r => r.label === label)
    assert.ok(found, `${module ?? 'account'}: the chart has the row "${label}"`)
    return SIZES.map(s => found.cells[s])
  }

  test(`${cycle}: the chart is grouped by module, with only the modules on sale`, () => {
    assert.deepEqual(chart.map(g => g.module), [...m.MODULE_IDS.filter(m.moduleOnSale), null])
    assert.deepEqual(chart.map(g => g.title), [...m.MODULE_IDS.filter(m.moduleOnSale).map(id => m.MODULES[id].name), 'Account and support'])
    assert.ok(!chart.some(g => g.module === 'social') || m.moduleOnSale('social'), 'Social Publish is not advertised before it is sold')
    for (const g of chart) {
      assert.equal(new Set(g.rows.map(r => r.label)).size, g.rows.length, `${g.title}: no row twice`)
      for (const r of g.rows) assert.deepEqual(Object.keys(r.cells), SIZES, `${g.title}, ${r.label}: one cell for every size, in order`)
    }
  })

  test(`${cycle}: a module's first row is its price at each size, read from MODULES`, () => {
    for (const g of chart.filter(g => g.module)) {
      assert.equal(g.rows[0].label, cycle === 'yearly' ? 'Price per month, billed yearly' : 'Price per month')
      assert.deepEqual(SIZES.map(s => g.rows[0].cells[s]), SIZES.map(s => `$${m.MODULES[g.module][cycle][s]}`))
    }
    // The page writes the money and the numbers its own way.
    const own = m.moduleComparison(cycle, undefined, usd => `US$${usd}`, n => `#${n}`)
    assert.equal(own[0].rows[0].cells.starter, `US$${m.modulePrice('scan', 'starter', cycle)}`)
    assert.equal(own[0].rows.find(r => r.label === 'AI questions asked per month').cells.agency, '#1440')
  })

  test(`${cycle}: the numbers of SEO & GEO Scan and AI Content are the allowance tables'`, () => {
    assert.deepEqual(cells('scan', 'Full scans per month'), bySize(s => String(m.SCAN_QUOTAS[s].full)))
    assert.deepEqual(cells('scan', 'Quick refreshes per month'), bySize(s => String(m.SCAN_QUOTAS[s].lite)))
    assert.deepEqual(cells('scan', 'AI visibility checks per month, one in every full scan'), bySize(s => String(m.SCAN_QUOTAS[s].full)))
    assert.deepEqual(cells('scan', 'AI assistants asked in each check'), bySize((s) => {
      const asked = m.AI_SCAN_LIMITS[s].engines
      return asked === 1 ? '1' : asked >= m.AI_ASSISTANTS ? `All ${asked}` : `Up to ${asked}`
    }))
    assert.deepEqual(cells('scan', 'Customer questions asked to each AI assistant'), bySize(s => String(m.AI_SCAN_LIMITS[s].questions)))
    assert.deepEqual(cells('scan', 'AI questions asked in each full scan'), ['5', '30', '120'])
    assert.deepEqual(cells('scan', 'AI questions asked per month'), ['5', '90', '1,440'])
    assert.deepEqual(cells('scan', 'Keyword analysis: your top Google rankings'), bySize(s => `Top ${m.KEYWORD_LIMITS[s].ranked}`))
    assert.deepEqual(cells('scan', 'Keyword analysis: keywords to target'), bySize(s => `Up to ${m.KEYWORD_LIMITS[s].planMax}`))
    assert.deepEqual(cells('content', 'Articles per month'), bySize(s => String(m.PLANS[s].articlesPerMonth)))
    for (const module of chart.filter(g => g.module).map(g => g.module)) {
      assert.deepEqual(cells(module, 'Websites it works on'), bySize(s => (m.PLANS[s].siteLimit > 1 ? `Up to ${m.PLANS[s].siteLimit}` : '1')))
      assert.deepEqual(cells(module, 'Team seats'), bySize(s => String(m.PLANS[s].seatLimit)))
    }
    assert.deepEqual(cells(null, 'Dedicated onboarding specialist'), [false, false, true])
    assert.deepEqual(cells(null, 'API & custom CMS webhooks'), [false, false, true])
    assert.deepEqual(cells(null, '7-day free trial'), [true, true, true])
  })

  test(`${cycle}: the line under SEO & GEO Scan says why the price differs, with the numbers of the code`, () => {
    const small = m.aiQuestionsAsked('starter').perScan
    const large = m.aiQuestionsAsked('agency').perScan
    assert.equal(group('scan').note, `Every question we ask an AI assistant is paid for. An Explore scan asks ${small}, an Accelerate scan asks ${large}, and Accelerate runs ${m.SCAN_QUOTAS.agency.full} scans a month instead of ${m.SCAN_QUOTAS.starter.full}. That is why the price differs.`)
    assert.ok(chart.filter(g => g.module !== 'scan').every(g => !g.note), 'only SEO & GEO Scan has a line')
  })

  test(`${cycle}: the chart and the lists of the price picker say the same`, () => {
    for (const g of chart.filter(g => g.module)) {
      for (const size of SIZES) {
        for (const f of features(g.module, size).filter(f => !f.account)) {
          const same = g.rows.find(r => r.label === f.text)
          // A row that is a sentence with the size's number in it ("12 articles per month…") has no twin by name.
          if (same) assert.equal(same.cells[size], f.included, `${g.title} ${size}: "${f.text}" is a ${f.included ? 'tick' : 'cross'} in both`)
          else assert.ok(f.included, `${g.title} ${size}: "${f.text}" is crossed out on the list, so the chart has it as a row`)
        }
      }
      // What the chart crosses out, the list of that size crosses out too, and nothing else.
      for (const r of g.rows) for (const size of SIZES) {
        if (r.cells[size] === false) assert.ok(features(g.module, size).some(f => f.text === r.label && !f.included), `${g.title} ${size}: "${r.label}" is crossed out on the list`)
      }
    }
  })
}

// ---------- The free trial ----------

test('what a free trial includes is read from the trial settings', () => {
  assert.deepEqual(m.MODULE_TRIAL, { full: m.TRIAL_QUOTA.full, lite: m.TRIAL_QUOTA.lite, articles: m.TRIAL_ARTICLES, pictures: m.TRIAL_IMAGE_LIMIT, ideas: m.TRIAL_IDEA_REQUESTS })
  assert.equal(m.MODULE_TRIAL.ideas, m.ACTION_LIMITS.topic_ideas.trial)
  // The sentences are written for these numbers ("1 full scan", "3 AI articles, each with 1 cover picture"). When
  // one changes, change the words in moduleFeatures.ts, pricing.vue, free-check.vue and shared/pages/faq.ts with it.
  assert.equal(m.MODULE_TRIAL.full, 1, 'the sentences say "full scan", not "full scans"')
  assert.equal(m.MODULE_TRIAL.lite, 1, 'the sentences say "quick refresh", not "quick refreshes"')
  assert.equal(m.MODULE_TRIAL.pictures, 1, 'the sentences say "picture", not "pictures"')
  assert.ok(m.MODULE_TRIAL.articles > 1 && m.MODULE_TRIAL.ideas > 1, 'the sentences say "articles" and "sets"')
  assert.equal(m.moduleTrialLine('scan'), '1 full scan and 1 quick refresh of your website. About half of the report is readable during the trial, and all of it opens once SEO & GEO Scan is paid.')
  assert.equal(m.moduleTrialLine('content'), '3 AI articles for your website, each with 1 cover picture, and 3 sets of topic ideas.')
})

test('the trial of a pick names only the modules picked', () => {
  const lines = pick => m.pickTrialLines(pick).map(l => l.name)
  assert.deepEqual(lines({ scan: 'growth', content: 'growth', social: false }), ['SEO & GEO Scan', 'AI Content'])
  assert.deepEqual(lines({ scan: 'starter', content: null, social: false }), ['SEO & GEO Scan'])
  assert.deepEqual(lines({ scan: null, content: 'agency', social: true }), ['AI Content'], 'Social Publish has no trial of its own')
  assert.deepEqual(lines({ scan: null, content: null, social: false }), [])
  // Scans belong to SEO & GEO Scan: a trial of AI Content alone promises none.
  assert.ok(!/scan|report/i.test(m.pickTrialLines({ scan: null, content: 'growth', social: false })[0].text))
})

// ---------- The text staff can change ----------

const items = def => Object.fromEntries(m.pageTextItems(def).map(i => [i.id, i]))

test('home page: the module lines are fields of their own, so an old saved line cannot replace them', () => {
  const home = items(m.homeText)
  const old = home.writeSteps.original
  const now = home.writeStepsModules.original
  assert.equal(now.length, old.length, 'still six steps, each with its picture')
  assert.equal(home.writeStepsModules.fixed, true)
  const changed = now.map((r, i) => r.title !== old[i].title || r.body !== old[i].body)
  assert.deepEqual(changed, [false, true, true, false, false, true], 'three steps are reworded, the others are word for word the same')
  assert.match(now[1].body, /^SEO & GEO Scan finds the keywords/)
  assert.match(now[2].body, /AI Content writes \{articlesLow\} to \{articlesHigh\} articles a month, depending on the size you pick\./)
  assert.match(now[5].body, /With SEO & GEO Scan, each scan shows where you stand/)
  assert.match(home.priceTextModules.original, /SEO & GEO Scan, AI Content, or both/)
  // A version of the old lines that staff saved changes nothing of the module lines.
  const saved = m.resolvePageText(m.homeText, { priceText: 'Our three plans start at $39.', writeSteps: old.map(r => ({ ...r, body: 'Your plan includes 4 articles.' })) })
  assert.equal(saved.priceTextModules, home.priceTextModules.original)
  assert.deepEqual(saved.writeStepsModules, now)
  // The prices of the home page are {fromPrice}, which the page fills in: no dollar amount is typed in a line.
  for (const id of ['minuteOffer']) assert.match(home[id].original, /\{fromPrice\}/)
  assert.ok(home.compare.original.some(r => /\{fromPrice\}/.test(r.with)) && home.options.original.some(r => /\{fromPrice\}/.test(r.ours)))
  const page = read('app/pages/index.vue')
  assert.match(page, /modules\.value \? lowestModulePrice\(\) : Math\.min\(\.\.\.Object\.values\(PLANS\)\.map\(p => p\.yearly\)\)/, 'the lowest price is read from what is on sale')
  assert.match(page, /modules\.value \? rows<'title' \| 'body'>\('writeStepsModules'\) : rows<'title' \| 'body'>\('writeSteps'\)/)
  assert.match(page, /modules \? t\('priceTextModules'\) : t\('priceText'\)/)
  assert.match(page, /modules \? t\('priceLinkModules'\) : t\('priceLink'\)/)
})

test('FAQ page: the module list has the old questions in their order, the answers modules change, and the questions only modules raise', () => {
  const faq = items(m.faqText)
  const old = faq.faqs.original
  const now = faq.faqsModules.original
  const oldQuestions = old.map(r => r.q)
  const answer = (list, q) => list.find(r => r.q === q).a
  assert.deepEqual(now.filter(r => oldQuestions.includes(r.q)).map(r => r.q), oldQuestions, 'the old questions, in the same order')
  const changed = oldQuestions.filter(q => answer(now, q) !== answer(old, q))
  assert.deepEqual(changed, ['Can my staff help manage it?', 'Which website platforms do you support?', 'How does the 7-day free trial work?', 'What happens when the trial ends?', 'Can I cancel anytime?'])
  // The questions only modules raise come right after the ones about the trial (asked by the owner, 29 December 2026).
  const extra = ['Can I take only SEO & GEO Scan, or only AI Content?', 'Do I need SEO & GEO Scan to use AI Content?', 'What if I need more scans or articles?', 'Can I move to a smaller size?', 'What happens to my reports if I stop SEO & GEO Scan?', 'I signed up before SEO & GEO Scan and AI Content were sold separately. What changes for me?']
  const at = now.findIndex(r => r.q === 'What happens when the trial ends?')
  assert.deepEqual(now.slice(at + 1, at + 1 + extra.length).map(r => r.q), extra)
  assert.equal(now.length, old.length + extra.length)
  assert.equal(new Set(now.map(r => r.q)).size, now.length, 'no question twice')
  // The two that are also on the Pricing page say the same there, word for word.
  const pricing = read('app/pages/pricing.vue')
  for (const q of ['Can I take only SEO & GEO Scan, or only AI Content?', 'What if I need more scans or articles?']) {
    assert.ok(pricing.includes(`tx('${q}')`) && pricing.includes(`tx('${answer(now, q)}'`), `the Pricing page has "${q}" with the same answer`)
  }
  // No size name and no number of seats is typed in: the page fills them in from the plan settings.
  assert.ok(answer(now, 'Can I take only SEO & GEO Scan, or only AI Content?').includes('{sizes}'))
  const staff = answer(now, 'Can my staff help manage it?')
  assert.ok(staff.includes('{seats}') && !/\d/.test(staff) && !/Explore|Growth|Accelerate/.test(staff))
  for (const value of ['sizes', 'seats']) assert.ok(m.faqText.values[value], `the page explains {${value}}`)
  // A smaller size is set by our team, for the renewal; one plan can be stopped alone; the reports stay.
  assert.match(answer(now, 'Can I move to a smaller size?'), /support@seoexpress\.ai.*next renewal.*nothing is refunded/)
  assert.match(answer(now, 'Can I cancel anytime?'), /stop one plan and keep the other: it runs until your next renewal/)
  assert.match(answer(now, 'What happens to my reports if I stop SEO & GEO Scan?'), /every report made so far stays in your dashboard/)
  assert.match(answer(now, 'Which website platforms do you support?'), /Cafe24/)
  // A customer of the plans sold before the modules: staying changes nothing, a switch refunds the unused part only,
  // and no last day is typed in (it is 30 days after each customer's own notice).
  const before = answer(now, 'I signed up before SEO & GEO Scan and AI Content were sold separately. What changes for me?')
  // No price is promised for ever (the owner, 29 December 2026): only the 30 days' notice the Terms give.
  const NOTICE = 'If its price ever changes, we tell you at least 30 days before.'
  assert.match(before, /Your plan stays as it is\. If its price ever changes, we tell you at least 30 days before\..*refund the unused part of your last payment.*cannot be undone/)
  assert.ok(!before.includes('at the same price'))
  assert.ok(!/\d{4}|\b\d+ days/.test(before.replace(NOTICE, '')), 'no date and no number of days of the offer typed in')
  assert.equal(m.BLOG_PLATFORM_LIVE.cafe24, true, 'the answer names Cafe24 because it is live')
  const trial = now.find(r => r.q === 'How does the 7-day free trial work?').a
  for (const value of ['trialFull', 'trialLite', 'trialArticles']) {
    assert.ok(trial.includes(`{${value}}`), `the trial answer takes {${value}} from the settings`)
    assert.ok(m.faqText.values[value], `the page explains {${value}}`)
  }
  assert.ok(!/\b\d+ (full scan|quick refresh|AI articles)/.test(trial), 'no number of the trial is typed in')
  const page = read('app/pages/faq.vue')
  assert.match(page, /modules\.value \? rows<'q' \| 'a'>\('faqsModules'\) : rows<'q' \| 'a'>\('faqs'\)/)
  assert.match(page, /trialFull: MODULE_TRIAL\.full,\s*trialLite: MODULE_TRIAL\.lite,\s*trialArticles: MODULE_TRIAL\.articles/)
  assert.match(page, /sizes: computed\(\(\) => listInWords\(Object\.values\(PLANS\)\.map\(p => p\.name\), tx\)\)/)
  assert.match(page, /seats: computed\(\(\) => Object\.values\(PLANS\)\.map\(p => tx\('\{checks\} on \{plan\}'[^]*?p\.seatLimit/)
})

test('the module lines do not speak of the old plans, of extra credits, or with exclamation marks', () => {
  const home = items(m.homeText)
  const faq = items(m.faqText)
  const lines = [
    ...m.MODULE_IDS.flatMap(module => SIZES.flatMap(size => texts(module, size))),
    ...['monthly', 'yearly'].flatMap(cycle => m.moduleComparison(cycle).flatMap(g => [g.title, g.note ?? '', ...g.rows.map(r => r.label)])),
    m.moduleTrialLine('scan'), m.moduleTrialLine('content'),
    ...home.writeStepsModules.original.flatMap(r => [r.title, r.body]), home.priceTextModules.original, home.priceLinkModules.original,
    // Every answer the module list has and the old list has not, and the questions it adds.
    ...faq.faqsModules.original.filter(r => !faq.faqs.original.some(o => o.q === r.q && o.a === r.a)).flatMap(r => [r.q, r.a])
  ]
  for (const line of lines) {
    assert.ok(!/!/.test(line), `no exclamation mark: "${line}"`)
    assert.ok(!/extra credit|top up|Your plan includes|every plan|three plans/i.test(line), `nothing of the old plans: "${line}"`)
    // "$0 today" is not a price of ours.
    assert.ok(!/\$[1-9]/.test(line), `no price typed in: "${line}"`)
  }
})

test('the Pricing page\'s title and description take their price from what is on sale', () => {
  const page = m.sitePage('/pricing')
  assert.match(page.title, /from US\{fromPrice\}\/mo/)
  assert.match(page.description, /From US\{fromPrice\}\/mo billed yearly\./)
  assert.ok(page.values?.fromPrice, 'the page explains {fromPrice}')
  assert.equal(m.fillPageText(page.title, { fromPrice: `$${m.lowestModulePrice()}` }), 'SEO Software Pricing from US$7/mo — SEOExpress.ai')
  assert.equal(m.fillPageText(page.description, { fromPrice: `$${m.lowestModulePrice()}` }), 'Compare SEOExpress.ai plans for small businesses. From US$7/mo billed yearly. Start a 7-day free trial with US$0 due today.')
  const low = Math.min(...Object.values(m.PLANS).map(p => p.yearly))
  assert.equal(m.fillPageText(page.title, { fromPrice: `$${low}` }), 'SEO Software Pricing from US$39/mo — SEOExpress.ai', 'before the modules it uses the lowest yearly plan')
  assert.equal(m.fillPageText(page.description, { fromPrice: `$${low}` }), 'Compare SEOExpress.ai plans for small businesses. From US$39/mo billed yearly. Start a 7-day free trial with US$0 due today.', 'before the modules it uses the lowest yearly plan')
  assert.match(read('app/pages/pricing.vue'), /const fromPrice = modules\.value \? lowestModulePrice\(\) : Math\.min\(\.\.\.Object\.values\(PLANS\)\.map\(p => p\.yearly\)\)\s*useSeoPage\(\{\s*path: '\/pricing',\s*values: \{ fromPrice: `\$\$\{fromPrice\}` \}/)
})

// ---------- The pages ----------

test('the price cards: the module picker behind the switch, without "Beta", the trial button and the kept pick', () => {
  const cards = read('app/components/PricingCards.vue')
  assert.match(cards, /<ModulePriceCards v-if="modules" :billing="billing" :fold="fold" @update:billing="emit\('update:billing', \$event\)" \/>\s*<div v-else class="mx-auto grid max-w-6xl gap-6 lg:grid-cols-3"/, 'the plan cards stay as they were behind v-else')
  assert.match(cards, /const modules = useModuleSales\(\)/)
  const picker = read('app/components/ModulePriceCards.vue')
  assert.match(picker, /ref<ModulePick>\(\{ scan: POPULAR_SIZE, content: POPULAR_SIZE, social: false \}\)/, 'the pick it starts with')
  assert.match(picker, /<ModulePicker v-model="pick" :cycle="billing" :popular="POPULAR_SIZE"/)
  assert.match(picker, /<template #details="\{ module, size \}">/)
  assert.match(picker, /moduleFeatures\(module, size, tx\)/, 'the lists are the ones of moduleFeatures, in the reader\'s language')
  // Prices and plans never say "Beta" (the owner, 29 December 2026: "cannot be testing or un-sure for pricing"):
  // not the price cards, the plan survey and its buttons, the sign-up box, Plan & billing or the switch page. It is
  // the one exception to "just released = Beta" (.cursor/rules/beta-before-new.mdc).
  for (const file of ['app/components/ModulePriceCards.vue', 'app/components/PricingCards.vue', 'app/components/ModulePicker.vue', 'app/components/ModuleCompare.vue', 'app/components/PlanCompare.vue', 'app/components/PlanSurvey.vue', 'app/components/PlanSurveyButton.vue', 'app/pages/pricing.vue', 'app/pages/scan.vue', 'app/pages/app/billing.vue', 'app/pages/app/switch.vue']) {
    assert.ok(!/tx\('Beta'\)|tx\('New'\)/.test(read(file)), `${file}: no "Beta" and no "New" on prices and plans`)
  }
  assert.ok(!/tx\('New'\)/.test(picker), 'never "New" before the owner says so')
  assert.match(picker, /const PICK_KEY = 'seoexpress-module-pick'/)
  assert.match(picker, /localStorage\.setItem\(PICK_KEY, JSON\.stringify\(\{ scan: pick\.value\.scan, content: pick\.value\.content, social: pick\.value\.social, cycle: props\.billing \}\)\)/)
  assert.match(picker, /function keep\(\) \{\s*try \{[^}]*localStorage\.setItem[^]*?\} catch \{/, 'a browser that keeps nothing does not break the page')
  assert.match(picker, /onMounted\(\(\) => \{[^]*localStorage\.getItem\(PICK_KEY\)[^]*watch\(\[pick, \(\) => props\.billing\], keep/, 'only in the browser, and again whenever the pick or the billing choice changes')
  assert.match(picker, /<NuxtLinkLocale to="\/#start"[^>]*>\s*<span[^>]*>\{\{ tx\('Start 7-day free trial'\) \}\}<\/span>\s*<TrialCancelLine/)
  assert.match(picker, /moduleOnSale\('social'\)/, 'Social Publish is listed only once it is sold')
})

test('Growth is the size picked at the start and marked "Most popular", and its column of the chart is highlighted', () => {
  // Set by the owner on 29 December 2026. One constant, so the cards, the sign-up box and the chart cannot disagree.
  assert.equal(m.POPULAR_SIZE, 'growth')
  assert.ok(SIZES.includes(m.POPULAR_SIZE))
  // The sign-up box opens with the same pick as the price cards, and shows the same mark.
  const signup = read('app/pages/scan.vue')
  assert.match(signup, /ref<ModulePick>\(\{ scan: POPULAR_SIZE, content: POPULAR_SIZE, social: false \}\)/)
  assert.match(signup, /<ModulePicker v-if="moduleSales"[^>]*:popular="POPULAR_SIZE"/)
  // Plan & billing is for a customer who already chose: no size is pushed there.
  assert.doesNotMatch(read('app/pages/app/billing.vue'), /:popular=|POPULAR_SIZE/)
  // The picker marks the size it is given, and none without one.
  const picker = read('app/components/ModulePicker.vue')
  assert.match(picker, /popular\?: PlanId/)
  assert.match(picker, /popular: s === props\.popular/)
  assert.match(picker, /<span v-if="s\.popular"[^>]*\btruncate\b[^>]*>\{\{ tx\('Most popular'\) \}\}<\/span>/, 'the mark never grows wider than its size on a phone')
  assert.doesNotMatch(picker, /'growth'/, 'the picker does not know which size it is')
  // The chart: the whole column, heading and cells, on phones too.
  const chart = read('app/components/ModuleCompare.vue')
  assert.match(chart, /popular: id === POPULAR_SIZE/)
  assert.match(chart, /role="columnheader"[^>]*:class="band\(c\.popular\)"/)
  assert.match(chart, /role="cell"[^>]*:class="band\(c\.popular\)"/)
  assert.match(chart, /<p v-if="c\.popular"[^>]*>\{\{ tx\('Most popular'\) \}\}<\/p>/)
  assert.doesNotMatch(chart, /'growth'/)
})

test('the two module boxes have a colour each: SEO & GEO Scan purple, AI Content yellow and orange', () => {
  // Asked by the owner on 29 December 2026: two purple boxes were hard to tell apart.
  const picker = read('app/components/ModulePicker.vue')
  assert.match(picker, /scan: \{ box: 'border-primary bg-secondary\/60', on: 'border-primary[^']*', idle: '[^']*', mark: 'bg-primary text-white' \}/)
  assert.match(picker, /content: \{ box: 'border-amber-400 bg-amber-50', on: 'border-amber-500[^']*', idle: '[^']*', mark: 'bg-amber-400 text-amber-950' \}/, 'dark letters on the yellow mark: white cannot be read there')
  assert.match(picker, /:class="m\.size \? m\.tone\.box : 'border-border bg-white'"/, 'a module that is not ticked stays white')
  assert.match(picker, /s\.on \? m\.tone\.on : m\.tone\.idle/)
  assert.match(picker, /<span v-if="s\.popular"[^>]*:class="m\.tone\.mark"/)
  // The lists under a box follow its colour.
  const cards = read('app/components/ModulePriceCards.vue')
  assert.match(cards, /f\.included \? tickTone\(l\.module\) : 'text-zinc-300'/)
  assert.match(cards, /:class="foldTone\(l\.module\)"/)
})

test('no price is typed into a module page: they are read from MODULES', () => {
  for (const file of ['app/components/ModulePriceCards.vue', 'app/components/ModuleCompare.vue', 'shared/utils/moduleFeatures.ts']) {
    assert.ok(!/\$\s?\d|\b(15|30|129|103|36|29)\b(?!px)/.test(read(file).replace(/\/\/[^\n]*|<!--[^]*?-->|\/\*[^]*?\*\//g, '').replace(/class="[^"]*"|:class="[^"]*"|'[^']*(max-sm|text-|grid-cols)[^']*'/g, '')), `${file} has no price in it`)
  }
  const compare = read('app/components/PlanCompare.vue')
  assert.match(compare, /<ModuleCompare v-if="modules" :billing="billing" \/>\s*<div v-else role="table"/, 'the plans\' chart stays as it was behind v-else')
  assert.match(read('app/components/ModuleCompare.vue'), /moduleComparison\(props\.billing, tx, usd => formatUsd\(usd, uiTag\(\)\), n => n\.toLocaleString\(uiTag\(\)\)\)/)
})

test('the other public pages change only behind the switch', () => {
  for (const file of ['app/pages/pricing.vue', 'app/pages/how-it-works.vue', 'app/pages/free-check.vue', 'app/pages/results.vue', 'app/pages/faq.vue', 'app/pages/index.vue', 'app/components/PageCta.vue', 'app/components/NextPages.vue', 'app/components/home/StepPicture.vue', 'app/pages/learn/[slug].vue']) {
    assert.match(read(file), /const modules = useModuleSales\(\)/, `${file} asks the switch`)
  }
  const llms = read('server/routes/llms.txt.get.ts')
  assert.match(llms, /'\/pricing': modulesBuyable\(\) \? modulePrices\(\) : planPrices\(\)/, 'llms.txt asks the server\'s switch')
  assert.match(llms, /MODULES_ON_SALE\.map\(m => /, 'and names only the modules on sale')
  // The sentences of the plans sold before the modules are still there, word for word, for the live website.
  const still = {
    'app/pages/pricing.vue': ['Yes! Every plan starts with a 7-day free trial.', 'Compare the plans', 'Everything each plan includes, side by side. A tick means it is part of the plan.'],
    'app/pages/how-it-works.vue': ['Choose by your plan', 'How many you can include in each full scan depends on your plan.'],
    'app/pages/free-check.vue': ['What you\\\'ll get in your free trial'],
    'app/pages/results.vue': ['The blurred parts unlock when you subscribe.', 'The full report opens with your first payment.', '{plans} plans'],
    'app/components/PageCta.vue': ['a health check, article plan and AI visibility score'],
    'app/components/NextPages.vue': ['Three plans. Every one starts with a 7-day free trial.'],
    'app/components/home/StepPicture.vue': ['Your {plan} plan includes {quota} articles a month.']
  }
  for (const [file, sentences] of Object.entries(still)) for (const s of sentences) assert.ok(read(file).includes(s), `${file} still says "${s}"`)
})

test('the Terms and the Cancellation Policy: the text of the separate plans only behind the switch, the old text word for word', () => {
  const terms = read('app/pages/terms.vue').replace(/\r\n/g, '\n')
  const policy = read('app/pages/cancellation-policy.vue').replace(/\r\n/g, '\n')
  for (const [name, page] of [['terms', terms], ['cancellation policy', policy]]) {
    assert.match(page, /const modules = useModuleSales\(\)/, `${name} asks the switch`)
    assert.match(page, /const sections = computed\(\(\) => \(modules\.value \? sectionsModules : sectionsBefore\)\)/, name)
    // "Last updated" is the day of the release for the new text, and the old day for the old text.
    assert.match(page, /modules\.value \? `\$\{MODULE_TERMS_DAY\}T00:00:00Z` : '2026-12-01T00:00:00Z'/, name)
    // The old text is in front of the new, untouched.
    assert.ok(page.indexOf('const sectionsBefore') < page.indexOf('const sectionsModules'), name)
  }
  assert.match(m.MODULE_TERMS_DAY, /^\d{4}-\d{2}-\d{2}$/)
  const before = page => page.slice(page.indexOf('const sectionsBefore'), page.indexOf('\n]\n', page.indexOf('const sectionsBefore')))
  for (const s of ['Features vary by plan and may change as we improve the product.', 'Free trials convert to a paid plan unless you cancel before the trial ends', 'Fees are non-refundable except where required by law or stated otherwise in writing']) {
    assert.ok(before(terms).includes(s), `the Terms still say "${s}"`)
  }
  for (const s of ['Cancelling your monthly subscription', 'If you do nothing, your subscription starts on day 7 and you are charged the full monthly price of your plan', 'Log in and go to Settings → Billing → Cancel subscription']) {
    assert.ok(before(policy).includes(s), `the Cancellation Policy still says "${s}"`)
  }
  const after = page => page.slice(page.indexOf('\n]\n', page.indexOf('const sectionsBefore')))
  // The owner's nine answers of 29 December 2026.
  const newTerms = after(terms)
  assert.ok(newTerms.includes('Fees are non-refundable except where required by law, or where our Cancellation Policy describes a refund'), 'Q1')
  assert.ok(newTerms.includes('Moving between monthly and yearly starts a new billing period for all your plans on that day.'), 'Q2')
  assert.ok(newTerms.includes('Write to support@seoexpress.ai before your renewal day.'), 'Q3')
  assert.ok(newTerms.includes('Your plan (Explore, Growth or Accelerate) stays as it is for as long as you keep it.') && !/same price/.test(newTerms), 'Q6')
  assert.ok(newTerms.includes('If a payment fails, your plans stay open for 3 days while you update your card. After that they are paused until the payment goes through'), 'Q7')
  assert.ok(newTerms.includes('we tell you by email at least 30 days before it takes effect'), 'Q8')
  // The two new sections follow the billing; the one about changes to the terms comes before the last.
  assert.match(newTerms, /if \(section\.id === 'billing'\) return \[billing, changing, plansBefore\]/)
  assert.match(newTerms, /if \(section\.id === 'law'\) return \[changes, section\]/)
  const newPolicy = after(policy)
  assert.ok(newPolicy.includes('except where required by law or described under "Switching from a plan from before" below'), 'Q1')
  assert.ok(newPolicy.includes('every article already written stays in your dashboard, where you can read and copy it'), 'Q4')
  assert.ok(newPolicy.includes('your account data and reports are kept for 90 days in case you come back, then deleted as described in our Privacy Policy.'), 'Q5')
  assert.ok(newPolicy.includes('A discount code for your first payment stays for the first payment of your new plans. Any other code ends with your old plan'), 'Q9')
  assert.ok(!newPolicy.includes('publish or copy it first'), 'no article is locked away')
  // The mended sentences: a yearly payer is charged a year, and the way to cancel names the page and the button that exist.
  assert.ok(newPolicy.includes('for one month, or for one year if you chose to pay yearly') && !newPolicy.includes('full monthly price'))
  assert.ok(newPolicy.includes('Log in, open Plan & billing and choose "Cancel plan"') && !newPolicy.includes('Settings → Billing'))
  const billingPage = read('app/pages/app/billing.vue')
  for (const button of ['Cancel plan', 'Change my plans']) assert.ok(billingPage.includes(`tx('${button}')`), `Plan & billing has the button "${button}"`)
  // The owner's example is the one the rules are tested with (scripts/test-plan-switch.mjs): 12 of 31 days of $99.
  assert.ok(newPolicy.includes('12 of the 31 days are unused, so $38.32 is refunded'))
  assert.equal(Math.round(9900 * 12 / 31), 3832)
  // The numbers the policy names are the ones the code uses.
  assert.match(read('server/services/billing/fulfil.ts'), /const GRACE_DAYS = 3\b/)
  assert.match(read('shared/utils/planSwitch.ts'), /export const SWITCH_OFFER_DAYS = 30\b/)
  // Nothing about prices and plans carries a label.
  for (const page of [terms, policy]) assert.ok(!/tx\('(Beta|New)'\)/.test(page))
})

console.log('All module page checks passed.')
