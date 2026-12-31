// Checks the languages of the website: the rules that pick a visitor's language, and the translations in i18n/phrases/.
// Run: node scripts/test-i18n.mjs
import { build } from 'esbuild'
import { pathToFileURL } from 'node:url'
import { mkdtempSync, readFileSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import assert from 'node:assert/strict'
import { collectPhrases, phrasesOf, placeholders } from './i18n-phrases.mjs'

const out = join(mkdtempSync(join(tmpdir(), 'i18n-')), 'bundle.mjs')
await build({ stdin: { contents: "export * from './shared/utils/uiLanguages.ts'; export * from './shared/utils/phrases.ts'; export * from './shared/utils/uiTranslate.ts'; export * from './shared/utils/learnGuides.ts'", resolveDir: process.cwd(), loader: 'ts' }, bundle: true, format: 'esm', platform: 'node', outfile: out, logLevel: 'error' })
const {
  UI_LANGUAGES, UI_LANGUAGE_DEFAULT, builtUiLanguages, liveUiLanguages, uiLanguage, isBuiltUiLanguage, isLiveUiLanguage, uiLanguageTag, normalizeUiLanguage,
  languageOfPath, pathWithoutLanguage, pathInLanguage, browserLanguages, detectUiLanguage, languageForCountry, isCrawler,
  phrase, fillPhrase, translatePhrase, filledPhrase, filledPhraseOf,
  UI_LANGUAGE_FONTS, GLOSSARY_TERMS, TRANSLATE_KEEP, translateStyleOf, translateSystemPrompt, translateUserPrompt, translationProblem, tidyTranslation, readTranslations, translateBatches,
  learnCollectionName, learnFolder, learnLanguages, learnProbeLanguage, textFingerprint, fileGuideSource, editorGuideSource, editorCardSource
} = await import(pathToFileURL(out).href)

// ---------- The list of languages ----------
assert.equal(UI_LANGUAGE_DEFAULT, 'en')
assert.equal(uiLanguage('en').status, 'live', 'English is always on')
assert.equal(new Set(UI_LANGUAGES.map(l => l.code)).size, UI_LANGUAGES.length, 'every language is listed once')
for (const l of UI_LANGUAGES) {
  assert.match(l.code, /^[a-z]{2,3}(-[a-z]{2,4})?$/, `${l.code} is written in small letters, as in an address`)
  assert.ok(['live', 'preview', 'off'].includes(l.status))
  assert.ok(l.own && l.name && l.tag)
  assert.doesNotThrow(() => new Intl.DateTimeFormat(l.tag), `${l.tag} is a language dates can be written in`)
}
assert.ok(liveUiLanguages().every(l => builtUiLanguages().includes(l)), 'a language that is on is also built')
assert.ok(isBuiltUiLanguage('en') && isLiveUiLanguage('en'))
assert.ok(!isBuiltUiLanguage('xx') && !isBuiltUiLanguage(null) && !isBuiltUiLanguage(''))
assert.equal(uiLanguageTag('zh-tw'), 'zh-TW')
assert.equal(uiLanguage('zh-hk'), undefined)
assert.equal(normalizeUiLanguage('zh-HK'), 'zh-tw')
assert.equal(normalizeUiLanguage('zh-hk'), 'zh-tw')
assert.equal(normalizeUiLanguage('jp'), 'jp')
assert.equal(normalizeUiLanguage('unknown'), null)
assert.equal(uiLanguageTag('zh-hk'), 'zh-TW')
assert.equal(uiLanguageTag('nonsense'), 'en')
console.log('✓ the list of languages')

// ---------- Addresses ----------
const built = builtUiLanguages().find(l => l.code !== 'en')
if (built) {
  assert.equal(languageOfPath(`/${built.code}/pricing`), built.code)
  assert.equal(languageOfPath(`/${built.code}`), built.code)
  assert.equal(pathWithoutLanguage(`/${built.code}/pricing`), '/pricing')
  assert.equal(pathWithoutLanguage(`/${built.code}`), '/')
  assert.equal(pathInLanguage('/pricing', built.code), `/${built.code}/pricing`)
  assert.equal(pathInLanguage('/', built.code), `/${built.code}`)
  assert.equal(pathInLanguage(`/${built.code}/pricing`, 'en'), '/pricing')
}
assert.equal(languageOfPath('/pricing'), null, 'English has no language in its address')
assert.equal(languageOfPath('/jam/pricing'), null, 'a page whose name starts like a language is not that language')
assert.equal(pathWithoutLanguage('/pricing'), '/pricing')
console.log('✓ addresses')

// ---------- A new visitor's language ----------
assert.deepEqual(browserLanguages('zh-TW,zh;q=0.9,en;q=0.8').slice(0, 2), ['zh-TW', 'zh'])
assert.deepEqual(browserLanguages('en;q=0.5, ja'), ['ja', 'en'], 'the order is the one the browser prefers')
assert.deepEqual(browserLanguages(''), [])
// The country of the visitor's internet address decides first (Japan → Japanese), even when the browser is English.
assert.equal(languageForCountry('JP'), 'jp')
assert.equal(languageForCountry('jp'), 'jp', 'country letters are not case-sensitive')
assert.equal(languageForCountry('KR'), 'kr')
assert.equal(languageForCountry('TW'), 'zh-tw')
assert.equal(languageForCountry('HK'), 'zh-tw')
assert.equal(languageForCountry('MO'), 'zh-tw')
assert.equal(languageForCountry('CN'), 'zh-cn')
assert.equal(languageForCountry('TH'), 'th')
assert.equal(languageForCountry('MY'), 'ms')
assert.equal(languageForCountry('VN'), 'vi')
assert.equal(languageForCountry('ID'), 'id')
assert.equal(languageForCountry('PH'), 'tl')
assert.equal(languageForCountry('SG'), null, 'Singapore follows the browser (English is the usual business language)')
assert.equal(languageForCountry('US'), null)
assert.equal(languageForCountry(''), null)
assert.equal(detectUiLanguage('en-US,en;q=0.9', 'JP'), 'jp', 'a visitor in Japan is shown Japanese, whatever the browser says')
assert.equal(detectUiLanguage('', 'JP'), 'jp')
assert.equal(detectUiLanguage('fr-FR,fr;q=0.9', 'JP'), 'jp')
assert.equal(detectUiLanguage('en-US,en;q=0.9', 'TH'), 'th')
for (const country of ['HK', 'TW', 'MO']) assert.equal(detectUiLanguage('en-US,en;q=0.9', country), 'zh-tw')
for (const tag of ['zh-HK', 'zh-Hant', 'zh-MO', 'zh_Hant_HK', 'yue', 'yue-HK', 'zh-yue']) assert.equal(detectUiLanguage(tag), 'zh-tw')
assert.equal(detectUiLanguage('zh-Hans'), 'zh-cn')
assert.equal(detectUiLanguage('fr-FR,fr;q=0.9', 'FR'), 'en', 'a country we have no language for is English')
assert.equal(detectUiLanguage('fr-FR,fr;q=0.9', 'SG'), 'en', 'Singapore with a French browser is English (we have no French)')
assert.equal(detectUiLanguage('zh-CN,zh;q=0.9', 'SG'), 'zh-cn', 'Singapore with a Chinese browser follows the browser')
for (const l of UI_LANGUAGES) {
  // Whatever a browser asks for, the answer is a language that is switched on.
  for (const country of ['', 'US', 'FR']) assert.ok(isLiveUiLanguage(detectUiLanguage(`${l.tag},en;q=0.5`, country)), `${l.tag} in ${country || 'no country'}`)
  // With no country (or a country we do not map), a language that is switched on is what its own browser name leads to.
  if (l.status === 'live') assert.equal(detectUiLanguage(`${l.tag},en;q=0.5`), l.code, `a browser that asks for ${l.tag} gets ${l.code}`)
}
assert.ok(isCrawler('Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)'))
assert.ok(isCrawler('Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; GPTBot/1.2; +https://openai.com/gptbot)'))
assert.ok(!isCrawler('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1'))
assert.ok(!isCrawler(undefined))
console.log('✓ a new visitor\'s language')

// ---------- Putting a sentence together ----------
assert.equal(phrase('Monthly'), 'Monthly')
assert.equal(fillPhrase('{count} of {limit} used', { count: 3, limit: 10 }), '3 of 10 used')
assert.equal(fillPhrase('Hello {name}'), 'Hello {name}', 'nothing to put in')
assert.equal(fillPhrase('By signing up you agree to the {terms}.', { name: 'x' }), 'By signing up you agree to the {terms}.', 'a {word} without a value is left for the page')
assert.equal(fillPhrase('{a}{a}', { a: 0 }), '00', 'zero is a value')
assert.equal(translatePhrase(undefined, 'Add a website'), 'Add a website')
assert.equal(translatePhrase({}, 'Add a website'), 'Add a website', 'a sentence that is not translated yet stays English')
assert.equal(translatePhrase({ 'Add a website': '' }, 'Add a website'), 'Add a website', 'an empty translation is no translation')
assert.equal(translatePhrase({ '{count} websites': '{count} 個網站' }, '{count} websites', { count: 3 }), '3 個網站')
assert.equal(translatePhrase({ '{a} before {b}': '{b} 之後是 {a}' }, '{a} before {b}', { a: 1, b: 2 }), '2 之後是 1', 'a language may turn the order round')
assert.equal(translatePhrase({ toString: 'x' }, 'constructor'), 'constructor')
// A form's message with a number that is fixed when the website starts (see filledPhrase).
{
  const made = filledPhrase('Use at most {max} letters, not {typed}.', { max: 40, typed: 'more' })
  assert.equal(made, 'Use at most 40 letters, not more.', 'it gives the English with the values in')
  assert.deepEqual(filledPhraseOf(made), { english: 'Use at most {max} letters, not {typed}.', values: { max: 40, typed: 'more' } }, 'and remembers how it was made')
  assert.equal(filledPhraseOf('Use at most 41 letters, not more.'), undefined, 'a text that was never made is not known')
  assert.equal(translatePhrase({ 'Use at most {max} letters, not {typed}.': '最多 {max} 個字，不能{typed}。' }, made), '最多 40 個字，不能more。', 'the finished text is translated from how it was made')
  assert.equal(translatePhrase({}, made), made, 'not translated yet: it stays English')
  assert.equal(translatePhrase(undefined, made), made, 'English stays as it is')
  assert.equal(translatePhrase({ [made]: '直接翻譯' }, made), '直接翻譯', 'a translation of the finished text itself comes first')
  assert.equal(filledPhrase('Use at most {max} letters, not {typed}.', { max: 80, typed: 'more' }), 'Use at most 80 letters, not more.', 'the same sentence with other numbers is another text')
  assert.equal(translatePhrase({ 'Use at most {max} letters, not {typed}.': '最多 {max} 個字' }, 'Use at most 80 letters, not more.'), '最多 80 個字')
}
console.log('✓ putting a sentence together')

// ---------- Translating with AI: what it is told, and the checks on what it answers ----------
{
  assert.equal(translateStyleOf('app/pages/pricing.vue'), 'marketing')
  assert.equal(translateStyleOf('app/pages/app/billing.vue'), 'product')
  assert.equal(translateStyleOf('app/components/dash/ScanBar.vue'), 'product')
  assert.equal(translateStyleOf('server/services/sites.service.ts'), 'product')
  assert.equal(translateStyleOf('app/pages/terms.vue'), 'legal')
  assert.ok(TRANSLATE_KEEP.includes('PostingExpress.ai') && TRANSLATE_KEEP.includes('Growth'), 'the brand and the plan names are kept')
  assert.equal(new Set(GLOSSARY_TERMS.map(g => g.term)).size, GLOSSARY_TERMS.length, 'every term is listed once')
  const system = translateSystemPrompt('zh-tw', { Autopilot: '自動駕駛' })
  assert.match(system, /書面語/)
  assert.ok(system.includes('Traditional Chinese') && system.includes('Autopilot → 自動駕駛') && system.includes('PostingExpress.ai'))
  assert.deepEqual(JSON.parse(translateUserPrompt([{ english: 'Save', style: 'product', where: 'a.vue' }, { english: 'From {Google}', style: 'marketing', marks: true, values: ['count'] }])),
    { 1: { text: 'Save', style: 'product', where: 'a.vue' }, 2: { text: 'From {Google}', style: 'marketing', marks: true, values: ['count'] } })

  const ok = (english, translated, more = {}) => assert.equal(translationProblem({ english, ...more }, translated), null, `"${translated}" is a fine translation of "${english}"`)
  const bad = (english, translated, more = {}) => assert.ok(translationProblem({ english, ...more }, translated), `"${translated}" is not accepted for "${english}"`)
  ok('{count} websites', '{count} 個網站')
  ok('{a} before {b}', '{b} 之後是 {a}')
  bad('{count} websites', '3 個網站')
  bad('{count} websites', '{數量} 個網站')
  bad('Save', '')
  bad('Save', undefined)
  bad('Save', '<b>儲存</b>')
  ok('Cancel **any time** on the [billing page](/app/billing).', '隨時可在[帳務頁面](/app/billing)**取消**。')
  bad('Cancel **any time**.', '隨時取消。')
  bad('See the [billing page](/app/billing).', '請看[帳務頁面](/app/pricing)。')
  bad('Line one\nLine two', '第一行 第二行')
  ok('More customers from {Google} & {{AI}}, while you sleep.', '睡覺時也能從 {Google} 和 {{AI}} 帶來更多客人。', { marks: true })
  bad('More customers from {Google} & {{AI}}, while you sleep.', '睡覺時也能從 Google 和 {{AI}} 帶來更多客人。', { marks: true })
  ok('{checks} every {month}', '每{月}{checks}', { marks: true, values: ['checks'] })
  bad('{checks} every {month}', '每{月}{檢查}', { marks: true, values: ['checks'] })
  assert.equal(tidyTranslation(' or ', '或'), ' 或 ', 'spaces at the ends are kept')

  const items = [{ english: 'Save', style: 'product' }, { english: '{count} left', style: 'product' }, { english: 'Close', style: 'product' }]
  const read = readTranslations('```json\n{"1": "儲存", "2": "剩下三個", "3": {"text": "關閉"}}\n```', items)
  assert.deepEqual([...read.done], [[0, '儲存'], [2, '關閉']])
  assert.deepEqual([...read.failed.keys()], [1], 'a translation that lost its value is asked for again')
  assert.equal(readTranslations('sorry, I cannot', items).failed.size, 3, 'an answer that is not JSON gives nothing')

  const many = Array.from({ length: 95 }, (_, i) => ({ english: `Sentence ${i}` }))
  assert.deepEqual(translateBatches(many).map(b => b.length), [40, 40, 15])
  assert.equal(translateBatches([{ english: 'x'.repeat(5000) }, { english: 'y'.repeat(5000) }]).length, 2, 'long texts are not sent together')
  for (const code of Object.keys(UI_LANGUAGE_FONTS)) assert.ok(uiLanguage(code), `${code} is one of the languages`)
}
console.log('✓ translating with AI')

// ---------- Reading the code for the sentences ----------
{
  const read = source => phrasesOf(source)
  assert.deepEqual(read(`{{ tx('Add a website') }} <input :placeholder="tx('Your name')">`).phrases.map(p => p.english), ['Add a website', 'Your name'])
  assert.deepEqual(read(`const a = [{ label: phrase("Monthly") }, { label: phrase(\`Yearly\`) }]`).phrases.map(p => p.english), ['Monthly', 'Yearly'])
  assert.deepEqual(read(`throw createError({ statusCode: 404, message: st(event, 'Website not found.') })`).phrases.map(p => p.english), ['Website not found.'])
  assert.deepEqual(read(`tx('It\\'s done', { n })`).phrases.map(p => p.english), ['It\'s done'])
  assert.deepEqual(read(`{ error: filledPhrase('Use at most {max} letters.', { max: 40 }) }; throw sayError(409, '{domain} is taken.', { domain })`).phrases.map(p => p.english), ['Use at most {max} letters.', '{domain} is taken.'])
  assert.deepEqual(read(`tx(item.label)`), { phrases: [], problems: [] }, 'text from a list is marked where the list is')
  assert.deepEqual(read(`  // tx('An example')\n * tx('Another')`).phrases, [], 'examples in comments do not count')
  assert.deepEqual(read(`context(x); syntax('y'); obj.tx('z')`).phrases, [], 'only the helpers themselves')
  assert.equal(read('tx(`Hello ${name}`)').problems.length, 1)
  assert.equal(read(`tx('Hello ' + name)`).problems.length, 1)
  assert.equal(read(`tx('Fish &amp; chips')`).problems.length, 1)
  assert.equal(read(`tx('')`).problems.length, 1)
}
const { phrases, problems, marks } = await collectPhrases()
assert.deepEqual(problems, [], `text written in a way the translator cannot read:\n${problems.join('\n')}`)
console.log(`✓ reading the code: ${phrases.size} sentences`)

// ---------- The text staff can change, and telling search engines about the languages ----------
const pagesOut = join(mkdtempSync(join(tmpdir(), 'i18n-pages-')), 'bundle.mjs')
await build({ stdin: { contents: "export * from './shared/utils/languageLinks.ts'; export { SITE_PAGES } from './shared/utils/sitePages.ts'; export { PAGE_TEXTS } from './shared/utils/pageTexts.ts'", resolveDir: process.cwd(), loader: 'ts' }, bundle: true, format: 'esm', platform: 'node', outfile: pagesOut, logLevel: 'error' })
const { SITE_PAGES, PAGE_TEXTS, pageAddress, languageLinks, previewLocale, sitemapXml } = await import(pathToFileURL(pagesOut).href)
assert.ok(!languageLinks('https://example.com', '/pricing').some(link => link.href.includes('/zh-hk/')))
{
  // The original of every text staff can change is among the sentences to translate, so are the titles and descriptions.
  let texts = 0
  for (const def of PAGE_TEXTS) {
    const values = Object.keys(def.values ?? {})
    const check = (english, box, where) => {
      if (!english.trim()) return assert.ok(!phrases.has(english), 'an empty box is not a sentence')
      texts++
      assert.ok(phrases.get(english)?.some(f => f.startsWith('shared/pages/')), `${def.path} ${where}: "${english.slice(0, 50)}" is translated, and listed under the page's file`)
      if (box.marks) {
        assert.ok(marks.get(english)?.marks, `${def.path} ${where}: its curly braces highlight words`)
        for (const v of values) assert.ok(marks.get(english).values.includes(v), `${def.path} ${where}: {${v}} is still a value`)
      }
    }
    for (const section of def.sections) {
      for (const item of section.fields) {
        if (item.kind !== 'list') check(item.original, item, item.id)
        else for (const row of item.original) for (const column of item.columns) check(row[column.id], column, `${item.id}.${column.id}`)
      }
    }
  }
  assert.ok(texts > 0)
  for (const [english, how] of marks) {
    assert.ok(phrases.has(english) && how.marks === true && Array.isArray(how.values))
    assert.equal(translationProblem({ english, ...how }, english), null, 'the English passes its own check')
  }
  for (const page of SITE_PAGES) {
    for (const english of [page.title, page.description]) assert.ok(phrases.get(english)?.includes('shared/utils/sitePages.ts'), `${page.path}: "${english.slice(0, 50)}" is translated`)
    for (const english of [page.name, page.summary]) assert.ok(!phrases.get(english)?.includes('shared/utils/sitePages.ts'), `${page.path}: the name and summary are for llms.txt and the admin area, which stay English`)
  }
  console.log(`✓ the text staff can change: ${texts} texts of ${PAGE_TEXTS.length} page(s), ${SITE_PAGES.length} titles and descriptions`)
}
{
  const site = 'https://www.postingexpress.ai'
  const english = [{ code: 'en', tag: 'en' }]
  const two = [{ code: 'en', tag: 'en' }, { code: 'zh-tw', tag: 'zh-TW' }]

  // The address of a page in a language.
  assert.equal(pageAddress(site, '/', 'en'), site, 'the home page has no slash at the end')
  assert.equal(pageAddress(site, '/pricing'), `${site}/pricing`)
  assert.equal(pageAddress(site, '/pricing', 'zh-tw'), `${site}/zh-tw/pricing`)
  assert.equal(pageAddress(site, '/', 'zh-tw'), `${site}/zh-tw`)

  // The links between the language versions of a page.
  assert.deepEqual(languageLinks(site, '/pricing', english), [], 'with one language there is nothing to tell')
  assert.deepEqual(languageLinks(site, '/pricing', two), [
    { hreflang: 'en', href: `${site}/pricing` },
    { hreflang: 'zh-TW', href: `${site}/zh-tw/pricing` },
    { hreflang: 'x-default', href: `${site}/pricing` }
  ])
  assert.deepEqual(languageLinks(site, '/', two).map(l => l.href), [site, `${site}/zh-tw`, site])
  const now = languageLinks(site, '/pricing')
  assert.deepEqual(now.map(l => l.hreflang), liveUiLanguages().length > 1 ? [...liveUiLanguages().map(l => l.tag), 'x-default'] : [], 'only the languages that are switched on')
  for (const l of UI_LANGUAGES) if (l.status !== 'live') assert.ok(!now.some(link => link.hreflang === l.tag), `${l.name} is not switched on, so no page names it`)

  // The language in link previews.
  assert.equal(previewLocale('en'), undefined, 'English pages do not say it, as before')
  assert.equal(previewLocale('zh-tw'), 'zh_TW')
  assert.equal(previewLocale('jp'), 'ja_JP')
  assert.equal(previewLocale('nonsense'), undefined)
  for (const l of UI_LANGUAGES) if (l.code !== 'en') assert.match(previewLocale(l.code), /^[a-z]{2,3}_[A-Z]{2}$/, `${l.code} has a language and a country`)

  // The sitemap. With English alone it is letter for letter what it was before the website had languages.
  const pages = SITE_PAGES.map(p => ({ path: p.path, priority: p.priority }))
  const guides = [{ path: '/learn/what-is-seo', lastmod: '2026-11-02', priority: 0.7 }, { path: '/learn/no-date', priority: 0.7 }]
  const escape = s => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', '\'': '&apos;' })[c])
  const asBefore = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${[
    ...pages.map(p => ({ loc: `${site}${p.path === '/' ? '' : p.path}`, priority: p.priority })),
    ...guides.map(a => ({ loc: `${site}${a.path}`, lastmod: a.lastmod, priority: 0.7 }))
  ].map(u => `  <url><loc>${escape(u.loc)}</loc>${u.lastmod ? `<lastmod>${u.lastmod}</lastmod>` : ''}<priority>${u.priority}</priority></url>`).join('\n')}\n</urlset>\n`
  assert.equal(sitemapXml(site, pages, guides, english), asBefore)
  assert.equal(sitemapXml(site, pages, guides), sitemapXml(site, pages, guides, liveUiLanguages()), 'the real sitemap follows the languages that are switched on')
  if (liveUiLanguages().length === 1) assert.equal(sitemapXml(site, pages, guides), asBefore)
  assert.ok(sitemapXml('https://x.test', [{ path: '/a&b', priority: 1 }], [], english).includes('<loc>https://x.test/a&amp;b</loc>'))

  const xml = sitemapXml(site, pages, guides, two)
  assert.ok(xml.includes('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">'))
  assert.equal(xml.match(/<url>/g).length, pages.length * 2 + guides.length, 'every page once per language, every guide once')
  const versions = `<xhtml:link rel="alternate" hreflang="en" href="${site}/pricing"/><xhtml:link rel="alternate" hreflang="zh-TW" href="${site}/zh-tw/pricing"/><xhtml:link rel="alternate" hreflang="x-default" href="${site}/pricing"/>`
  assert.ok(xml.includes(`  <url><loc>${site}/pricing</loc><priority>0.8</priority>${versions}</url>\n  <url><loc>${site}/zh-tw/pricing</loc><priority>0.8</priority>${versions}</url>`), 'both versions of a page name all the versions')
  assert.ok(xml.includes(`  <url><loc>${site}</loc><priority>1</priority><xhtml:link rel="alternate" hreflang="en" href="${site}"/><xhtml:link rel="alternate" hreflang="zh-TW" href="${site}/zh-tw"/>`))
  assert.ok(xml.includes(`  <url><loc>${site}/learn/what-is-seo</loc><lastmod>2026-11-02</lastmod><priority>0.7</priority></url>`), 'a guide without translations is listed in English only, with no language versions')
  assert.ok(!xml.includes('/zh-tw/learn/what-is-seo'))
  assert.ok(xml.includes(`<loc>${site}/zh-tw/learn</loc>`) && xml.includes(`<loc>${site}/zh-tw/learn/how-we-test</loc>`), 'the Learn index and "How we test" are normal pages')

  // A translated guide is listed like a public page: once per language, each naming all the versions.
  const translatedGuides = [{ ...guides[0], everyLanguage: true }, guides[1]]
  const withGuides = sitemapXml(site, pages, translatedGuides, two)
  assert.equal(withGuides.match(/<url>/g).length, pages.length * 2 + 3, 'the translated guide twice, the other once')
  const guideVersions = `<xhtml:link rel="alternate" hreflang="en" href="${site}/learn/what-is-seo"/><xhtml:link rel="alternate" hreflang="zh-TW" href="${site}/zh-tw/learn/what-is-seo"/><xhtml:link rel="alternate" hreflang="x-default" href="${site}/learn/what-is-seo"/>`
  assert.ok(withGuides.includes(`  <url><loc>${site}/learn/what-is-seo</loc><lastmod>2026-11-02</lastmod><priority>0.7</priority>${guideVersions}</url>\n  <url><loc>${site}/zh-tw/learn/what-is-seo</loc><lastmod>2026-11-02</lastmod><priority>0.7</priority>${guideVersions}</url>`), 'both versions of a translated guide name all the versions')
  assert.ok(withGuides.includes(`  <url><loc>${site}/learn/no-date</loc><priority>0.7</priority></url>`) && !withGuides.includes('/zh-tw/learn/no-date'))
  assert.equal(sitemapXml(site, pages, translatedGuides, english), asBefore, 'with English alone a translated guide is listed as before')

  // A guide opened at another language's address points to the English one only when it has no translation there,
  // and a translated guide tells search engines about every language.
  const guidePage = readFileSync('app/pages/learn/[slug].vue', 'utf8')
  assert.match(guidePage, /useSeoPage\(\{[^}]*englishOnly: article\.language !== addressLanguage,/)
  assert.match(guidePage, /useSeoPage\(\{[^}]*everyLanguage: article\.everyLanguage,/)
  console.log('✓ telling search engines about the languages')
}

// ---------- The translations ----------
for (const language of builtUiLanguages()) {
  if (language.code === UI_LANGUAGE_DEFAULT) continue
  const file = `i18n/phrases/${language.code}.json`
  assert.ok(existsSync(file), `${file} is there (a language that is built needs its file, even an empty one: {})`)
  assert.ok(existsSync(`i18n/glossary/${language.code}.json`), `i18n/glossary/${language.code}.json is there (the language's word list, even an empty one: {})`)
  const table = JSON.parse(readFileSync(file, 'utf8'))
  assert.ok(table && typeof table === 'object' && !Array.isArray(table), `${file} is a list of sentences`)
  let translated = 0
  for (const [english, text] of Object.entries(table)) {
    assert.equal(typeof text, 'string', `${file}: "${english}" is text`)
    assert.ok(text.trim(), `${file}: "${english}" is not empty`)
    if (language.code === 'zh-tw' && phrases.has(english)) {
      assert.doesNotMatch(text, /嘅|我哋|你哋|佢哋|而家|唔使|搞掂|睇吓|呢個|邊度|幫你搞定/, `${file}: use written Chinese for "${english}"`)
    }
    // In a text whose curly braces highlight words, the words inside are translated: it has its own check.
    if (marks.has(english)) assert.equal(translationProblem({ english, ...marks.get(english) }, text), null, `${file}: "${english}" keeps its highlighted words and values in its translation`)
    else assert.deepEqual(placeholders(text), placeholders(english), `${file}: "${english}" keeps the same {words} in its translation`)
    assert.ok(!/<\/?[a-z][^>]*>/i.test(text) || /<\/?[a-z][^>]*>/i.test(english), `${file}: "${english}" has no HTML in its translation`)
    if (phrases.has(english)) translated++
  }
  const missing = [...phrases.keys()].filter(english => !table[english])
  if (language.status === 'live') {
    assert.deepEqual(missing.slice(0, 20), [], `${language.name} is switched on, so every sentence needs a translation (${missing.length} missing). Run: npm run i18n:translate`)
  }
  console.log(`✓ ${language.name}: ${translated} of ${phrases.size} sentences translated${language.status === 'live' ? '' : ` (${language.status}, so it may be incomplete)`}`)
}

// ---------- The Learn guides in the other languages ----------
{
  const { splitGuide, joinGuide, pieceProblem, guideProblems, learnTranslationProblems } = await import('./learn-translations.mjs')

  // Where a language's guides are kept, and the fingerprint that tells whether a translation is up to date.
  assert.equal(learnCollectionName('en'), 'learn')
  assert.equal(learnCollectionName('zh-tw'), 'learn_zh_tw')
  assert.equal(learnFolder('jp'), 'learn/jp')
  assert.deepEqual(learnLanguages(), liveUiLanguages().map(l => l.code))
  assert.equal(learnProbeLanguage(), liveUiLanguages().find(l => l.code !== 'en')?.code ?? null)
  assert.match(textFingerprint('a'), /^[0-9a-f]{16}$/)
  assert.equal(textFingerprint('same'), textFingerprint('same'))
  assert.notEqual(textFingerprint('a guide'), textFingerprint('a guide.'))
  assert.equal(fileGuideSource('---\r\ntitle: "A"\r\n---\r\n\r\nText\r\n'), fileGuideSource('---\ntitle: "A"\n---\n\nText\n'), 'line endings do not count')
  const written = { title: 'A', description: 'B', takeaways: ['c'], faq: [{ q: 'd', a: 'e' }], cta: { text: 'f', button: 'g' }, body: 'Text' }
  assert.equal(editorGuideSource(written), editorGuideSource({ ...written, body: 'Text\r\n' }))
  for (const change of [{ title: 'A2' }, { description: 'B2' }, { takeaways: ['c2'] }, { faq: [{ q: 'd', a: 'e2' }] }, { cta: { text: 'f', button: 'g2' } }, { body: 'Text 2' }]) {
    assert.notEqual(editorGuideSource(written), editorGuideSource({ ...written, ...change }), `a changed ${Object.keys(change)[0]} makes the translation out of date`)
  }
  assert.equal(editorCardSource(written), editorCardSource({ ...written, body: 'other' }), 'a card only shows the title and the summary')
  assert.notEqual(editorCardSource(written), editorCardSource({ ...written, title: 'A2' }))

  // A guide taken apart and put back together is the same guide; with other words, only the words differ.
  const sample = [
    '---', 'title: "What is \\"SEO\\"?"', 'level: beginner', 'readMinutes: 10', 'paths: ["beginner:1"]', 'takeaways:', '  - "First point."', 'faq:', '  - q: "Why?"', '    a: "Because."',
    'cta:', '  text: "Try it."', '  button: "Check my site free"', '  to: "/tools/robots-checker"', '---', '',
    '**SEO** is how you get found. See [the glossary](/learn/seo-glossary) and `robots.txt`.', '',
    '## A heading', '', '- one', '1. two', '', '| Term | Meaning |', '|---|---|', '| **Crawl** | To read a page |', '',
    '```html', '<title>Not translated</title>', '```', '',
    '::callout{type="tip" title="A tip"}', 'Inside the box.', '::', '',
    '::ranking-table', '---', 'title: "Ranked"', 'headers: ["Effort", "Cost"]', 'rows:', '  - name: "Reviews"', '    score: 9', '    cells: ["Low", "Free"]', 'source: "A study (2023)"', '---', '::', ''
  ].join('\n')
  const cut = splitGuide(sample)
  assert.equal(joinGuide(cut, cut.pieces.map(p => p.en)), sample)
  assert.deepEqual(cut.pieces.map(p => p.en), [
    'What is "SEO"?', 'First point.', 'Why?', 'Because.', 'Try it.', 'Check my site free',
    '**SEO** is how you get found. See [the glossary](/learn/seo-glossary) and `robots.txt`.', 'A heading', 'one', 'two', '| Term | Meaning |', '| **Crawl** | To read a page |',
    'A tip', 'Inside the box.', 'Ranked', 'Effort', 'Cost', 'Reviews', 'Low', 'Free', 'A study (2023)'
  ], 'code samples, numbers, addresses and the layout are not pieces of text')
  const other = joinGuide(cut, cut.pieces.map(p => (p.kind === 'row' ? p.en.replace('Term', 'Wort').replace('Meaning', 'Sinn') : `x${p.en}`)))
  assert.deepEqual(splitGuide(other).between, cut.between, 'a translation has exactly the build of its English guide')
  assert.ok(other.includes('title: "xWhat is \\"SEO\\"?"') && other.includes('<title>Not translated</title>') && other.includes('to: "/tools/robots-checker"'))

  // What the check catches in one translated piece.
  const text = { id: 1, kind: 'text', en: 'See **our guide** on [schema](/learn/schema-markup-guide) and `robots.txt`, updated in 2023.' }
  assert.equal(pieceProblem(text, '2023 年更新的 [schema](/learn/schema-markup-guide) **教學** 和 `robots.txt`。', 'zh-tw'), null)
  assert.match(pieceProblem(text, '', 'jp'), /no translation/)
  assert.match(pieceProblem(text, text.en, 'jp'), /still English/)
  assert.match(pieceProblem(text, '2023 年更新的 [schema](/learn/schema) **教學** 和 `robots.txt`。', 'zh-tw'), /links must keep their addresses/)
  assert.match(pieceProblem(text, '2023 年更新的 [schema](/learn/schema-markup-guide) **教學** 和 `robot.txt`。', 'zh-tw'), /copied exactly/)
  assert.match(pieceProblem(text, '更新的 [schema](/learn/schema-markup-guide) **教學** 和 `robots.txt`。', 'zh-tw'), /number 2023/)
  assert.match(pieceProblem(text, '2023 年更新的 [schema](/learn/schema-markup-guide) 教學 和 `robots.txt`。', 'zh-tw'), /bold/)
  assert.match(pieceProblem(text, '2023 年更新的 [schema](/learn/schema-markup-guide) **教學。**和 `robots.txt`', 'zh-tw'), /will show as stars/)
  assert.match(pieceProblem(text, '2023 年更新的 [schema](/learn/schema-markup-guide) **这个教學** 和 `robots.txt`。', 'zh-tw'), /Simplified characters/)
  assert.match(pieceProblem(text, 'Updated in 2023: [schema](/learn/schema-markup-guide), **our guide**, `robots.txt` and more of that for you.', 'ms'), /reads as English/)
  assert.equal(pieceProblem({ id: 2, kind: 'stat-row.source', en: 'Backlinko, analysis of 4 million Google search results (2023)' }, 'Backlinko、Google の検索結果 400 万件の分析（2023 年）', 'jp'), null, 'a large number may be written the way the language writes it')
  const row = { id: 3, kind: 'row', en: '| **Crawl** | To read a page |' }
  assert.equal(pieceProblem(row, '| **クロール** | ページを読み取ること |', 'jp'), null)
  assert.match(pieceProblem(row, '| **クロール** | ページを | 読み取ること |', 'jp'), /keeps its 2 cells/)
  assert.match(pieceProblem({ id: 4, kind: 'callout.title', en: 'A tip' }, 'ヒント "一言"', 'jp'), /cannot hold/)

  // A translated guide file is compared with its English: the same build, and every piece passes.
  const english = '---\ntitle: "A guide about crawling for small shops"\n---\n\nSearch engines **crawl** your pages before they can show them to anyone.\n'
  const japanese = '---\ntitle: "小さなお店のためのクロール入門ガイド"\ntranslatedFrom: "0123456789abcdef"\n---\n\n検索エンジンは、ページを表示する前にまず**クロール**します。\n'
  assert.deepEqual(guideProblems(english, japanese, 'jp'), [])
  assert.match(guideProblems(english, japanese.replace('\n検索', '\n## 追加\n\n検索'), 'jp')[0], /build differs/)

  // The guides themselves: every English guide can be taken apart, and every language that is on has all of them, up to date.
  const { problems, notes } = await learnTranslationProblems()
  for (const note of notes) console.log(`✓ guides in ${note}`)
  assert.deepEqual(problems, [], 'the translated Learn guides (content/learn/<language>/) are complete and up to date. To redo one: scripts/learn-translations.mjs')
}

console.log('\nAll language checks passed.')
