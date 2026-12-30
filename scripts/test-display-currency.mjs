// Prices as a visitor reads them: the local plan-card prices (same Dec 2026 rates as the $2,000 retainer line), the
// two currencies of Traditional Chinese, and no dollar written as a bare "$". Run: node scripts/test-display-currency.mjs
import { build } from 'esbuild'
import { pathToFileURL } from 'node:url'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import assert from 'node:assert/strict'

const out = join(mkdtempSync(join(tmpdir(), 'fx-')), 'bundle.mjs')
await build({
  stdin: { contents: "export * from './shared/utils/displayCurrency.ts'; export { UI_LANGUAGES, uiLanguageTag } from './shared/utils/uiLanguages.ts'", resolveDir: process.cwd(), loader: 'ts' },
  bundle: true, format: 'esm', platform: 'node', outfile: out, logLevel: 'error'
})
const {
  localCurrenciesFor, localAmountsFromUsd, formatLocalListFromUsd, formatLocalFromUsd, formatUsd, UI_LANGUAGES, uiLanguageTag
} = await import(pathToFileURL(out).href)

assert.deepEqual(localCurrenciesFor('en'), [], 'English has no second currency')
assert.deepEqual(localCurrenciesFor('jp').map(c => c.currency), ['JPY'])
// Traditional Chinese is read in Hong Kong, Macau and Taiwan: both currencies, always, Hong Kong's first. Nothing
// here takes the reader's country, so a VPN or a trip abroad cannot show the wrong one.
assert.deepEqual(localCurrenciesFor('zh-tw').map(c => c.currency), ['HKD', 'TWD'])
assert.equal(formatLocalListFromUsd.length, 3, 'the language and how it writes numbers, no country')

// Retainer check: $2,000 at these rates matches the translated line (rounded down to the thousand there).
assert.deepEqual(localAmountsFromUsd(2000, 'jp'), [322_000])
assert.deepEqual(localAmountsFromUsd(2000, 'zh-tw'), [15_000, 66_000])
assert.deepEqual(localAmountsFromUsd(2000, 'zh-cn'), [13_000])
assert.deepEqual(localAmountsFromUsd(2000, 'kr'), [2_650_000])
assert.deepEqual(localAmountsFromUsd(2000, 'th'), [67_000])
assert.deepEqual(localAmountsFromUsd(2000, 'ms'), [8000])
assert.deepEqual(localAmountsFromUsd(2000, 'id'), [36_000_000])
assert.deepEqual(localAmountsFromUsd(2000, 'vi'), [52_000_000])
assert.deepEqual(localAmountsFromUsd(2000, 'tl'), [128_000])
assert.deepEqual(localAmountsFromUsd(2000, 'en'), [])

// Explore yearly $39: yen rounds to the nearest 100.
assert.deepEqual(localAmountsFromUsd(39, 'jp'), [6300])
assert.deepEqual(localAmountsFromUsd(39, 'zh-tw'), [293, 1287])

// One under the other on a plan card. The zh-TW number format writes Taiwan dollars as "$1,287": it must say NT$.
assert.deepEqual(formatLocalListFromUsd(39, 'zh-tw', 'zh-TW'), ['HK$293', 'NT$1,287'])
assert.deepEqual(formatLocalListFromUsd(2000, 'zh-tw', 'zh-TW'), ['HK$15,000', 'NT$66,000'])
assert.deepEqual(formatLocalListFromUsd(39, 'en', 'en'), [])
assert.equal(formatLocalListFromUsd(39, 'jp', 'ja').length, 1)
assert.match(formatLocalListFromUsd(39, 'jp', 'ja')[0], /^[¥￥]6,300$/)

// In the middle of a sentence: the second currency in brackets.
assert.equal(formatLocalFromUsd(39, 'zh-tw', 'zh-TW'), 'HK$293 (NT$1,287)')
assert.equal(formatLocalFromUsd(39, 'en', 'en'), null)
assert.match(formatLocalFromUsd(39, 'jp', 'ja'), /^[¥￥]6,300$/)
assert.match(formatLocalFromUsd(39, 'kr', 'ko'), /^₩52,000$/)

// No language shows a dollar as a bare "$": a "$" always has the letters of its country in front of it.
for (const { code } of UI_LANGUAGES) {
  for (const usd of [39, 468, 2000]) {
    for (const text of formatLocalListFromUsd(usd, code, uiLanguageTag(code))) {
      assert.doesNotMatch(text, /(^|[^A-Z])\$/, `${code}: "${text}" names whose dollar it is`)
    }
  }
}

// US dollars, the money that is charged: always US$, in every language.
assert.equal(formatUsd(39), 'US$39')
assert.equal(formatUsd(2000), 'US$2,000')
assert.equal(formatUsd(18.5), 'US$18.50', 'cents are written with two digits')
assert.equal(formatUsd(39, 'en', { cents: true }), 'US$39.00', 'a charge or a receipt shows the cents of a whole amount too')
assert.equal(formatUsd(0, 'en', { cents: true }), 'US$0.00')
assert.equal(formatUsd(421.2, 'en', { cents: true }), 'US$421.20')
assert.equal(formatUsd(-19.8, 'en', { cents: true }), '-US$19.80')
for (const { code } of UI_LANGUAGES) assert.match(formatUsd(39, uiLanguageTag(code)), /^US\$39$/, `${code} writes US$39`)
assert.equal(formatUsd(39, 'ja', { cents: true }), 'US$39.00')

console.log('display currency ok')
