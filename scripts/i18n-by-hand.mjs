/**
 * Translating the website's text without the OpenRouter account: the agent in the editor (and its helper agents)
 * write the translations themselves, and this script hands them the work and takes it back. It never calls any AI.
 * (Why: .cursor/rules/ai-credit.mdc. Work asked for in the editor is paid by the editor's plan.)
 *
 *   node scripts/i18n-by-hand.mjs out <folder> --lang jp,kr
 *       Writes, per language, into <folder>/<language>/:
 *         RULES.md     how this language must be translated (the same rules the AI script uses)
 *         q-001.json   the sentences still to translate, about 120 to a file: { "1": { text, style, where }, … }
 *       Add --ref zh-tw to put another language's finished translation next to each sentence, as a reference.
 *       The language's word list (i18n/glossary/<language>.json) must be complete first.
 *
 *   The translator writes, next to each q-001.json, a file a-001.json: { "1": "translation", "2": "…", … }
 *
 *   node scripts/i18n-by-hand.mjs check <folder> --lang jp [--files 1-8]
 *       Checks the answers that are there and lists what is wrong. Changes nothing.
 *
 *   node scripts/i18n-by-hand.mjs in <folder> --lang jp,kr
 *       Puts every answer that passes its checks into i18n/phrases/<language>.json. What fails stays English and is
 *       listed, and comes out again with the next "out".
 *
 * The checks are the ones every translation must pass (translationProblem in shared/utils/uiTranslate.ts), plus two
 * that only make sense for work done by hand: a sentence left in English, and an answer file with missing numbers.
 */
import { build } from 'esbuild'
import { pathToFileURL } from 'node:url'
import { mkdtempSync, readFileSync, writeFileSync, existsSync, mkdirSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { collectPhrases } from './i18n-phrases.mjs'

const [mode, folder, ...args] = process.argv.slice(2)
const option = (name) => { const i = args.indexOf(`--${name}`); return i >= 0 ? args[i + 1] ?? '' : '' }
if (!['out', 'check', 'in'].includes(mode) || !folder) { console.error('Use: node scripts/i18n-by-hand.mjs out|check|in <folder> --lang <codes>'); process.exit(2) }

const bundle = join(mkdtempSync(join(tmpdir(), 'i18n-by-hand-')), 'bundle.mjs')
await build({ stdin: { contents: "export * from './shared/utils/uiLanguages.ts'; export * from './shared/utils/uiTranslate.ts'", resolveDir: process.cwd(), loader: 'ts' }, bundle: true, format: 'esm', platform: 'node', outfile: bundle, logLevel: 'error' })
const { UI_LANGUAGE_DEFAULT, uiLanguage, GLOSSARY_TERMS, translateStyleOf, translateSystemPrompt, translateUserPrompt, readTranslations, translateBatches } = await import(pathToFileURL(bundle).href)

const languages = option('lang').split(',').map(c => c.trim().toLowerCase()).filter(Boolean)
if (!languages.length) { console.error('Say which languages: --lang jp,kr'); process.exit(2) }
for (const code of languages) if (!uiLanguage(code) || code === UI_LANGUAGE_DEFAULT) { console.error(`"${code}" is not one of the website's other languages.`); process.exit(2) }

const readJson = (file) => { try { return JSON.parse(readFileSync(file, 'utf8')) } catch { return {} } }
const writeJson = (file, data) => writeFileSync(file, `${JSON.stringify(data, null, 2)}\n`, 'utf8')
const number = (n) => String(n).padStart(3, '0')

const { phrases, problems, marks } = await collectPhrases()
if (problems.length) { for (const p of problems) console.log(`✗ ${p}`); process.exit(1) }

/** The translations a language has now, for the sentences that are still in the code. */
function tableOf(code) {
  const before = readJson(`i18n/phrases/${code}.json`)
  const table = {}
  for (const english of phrases.keys()) if (typeof before[english] === 'string' && before[english].trim()) table[english] = before[english]
  return table
}

// ---------- Handing out the work ----------

function handOut(code) {
  const glossary = readJson(`i18n/glossary/${code}.json`)
  const missing = GLOSSARY_TERMS.filter(g => !glossary[g.term]).map(g => g.term)
  if (missing.length) { console.error(`${code}: the word list i18n/glossary/${code}.json has no word yet for: ${missing.join(', ')}`); process.exit(1) }

  const table = tableOf(code)
  const reference = option('ref') ? readJson(`i18n/phrases/${option('ref')}.json`) : null
  const todo = [...phrases.entries()].filter(([english]) => !table[english])
    .map(([english, files]) => ({ english, style: translateStyleOf(files[0]), where: files[0], ...(marks?.get(english) ?? {}) }))
  const dir = join(folder, code)
  rmSync(dir, { recursive: true, force: true })
  mkdirSync(join(dir, '_items'), { recursive: true })
  writeFileSync(join(dir, 'RULES.md'), `${translateSystemPrompt(code, glossary)}\n`, 'utf8')
  const chunks = translateBatches(todo, 120, 9000)
  chunks.forEach((items, i) => {
    const given = JSON.parse(translateUserPrompt(items))
    if (reference) items.forEach((item, n) => { if (reference[item.english]) given[String(n + 1)].reference = reference[item.english] })
    writeFileSync(join(dir, `q-${number(i + 1)}.json`), JSON.stringify(given, null, 1), 'utf8')
    writeJson(join(dir, '_items', `${number(i + 1)}.json`), items)
  })
  console.log(`${uiLanguage(code).name} (${code}): ${Object.keys(table).length} translated, ${todo.length} to do, in ${chunks.length} file(s) in ${dir}`)
}

// ---------- Taking it back ----------

/** The numbers of the answer files to look at: all, or "--files 3-9". */
function wantedFiles(dir) {
  const all = readdirSync(dir).map(f => f.match(/^q-(\d+)\.json$/)?.[1]).filter(Boolean).map(Number).sort((a, b) => a - b)
  const [from, to] = option('files').split('-').map(Number)
  return option('files') ? all.filter(n => n >= from && n <= (to || from)) : all
}

/** A sentence of several words that came back exactly as it was: not translated. Names and codes are left alone. */
const leftInEnglish = (english, translated) => translated.trim() === english.trim() && (english.match(/[A-Za-z]{3,}/g) ?? []).length >= 4

function takeBack(code, save) {
  const dir = join(folder, code)
  if (!existsSync(dir)) { console.error(`${dir} is not there. Run "out" first.`); process.exit(1) }
  const table = tableOf(code)
  const wrong = []
  let accepted = 0
  let unanswered = 0
  for (const n of wantedFiles(dir)) {
    const items = readJson(join(dir, '_items', `${number(n)}.json`))
    const file = join(dir, `a-${number(n)}.json`)
    if (!existsSync(file)) { unanswered += items.length; wrong.push(`a-${number(n)}.json is not written yet (${items.length} sentences)`); continue }
    const { done, failed } = readTranslations(readFileSync(file, 'utf8'), items)
    for (const [i, text] of done) {
      if (leftInEnglish(items[i].english, text)) { failed.set(i, 'it is still English'); continue }
      table[items[i].english] = text
      accepted++
    }
    if (failed.size === items.length) wrong.push(`a-${number(n)}.json cannot be read as JSON, or has none of the numbers 1 to ${items.length}`)
    else for (const [i, problem] of [...failed].sort((a, b) => a[0] - b[0])) wrong.push(`a-${number(n)}.json  "${i + 1}": ${problem}   (English: ${JSON.stringify(items[i].english.slice(0, 90))})`)
  }
  if (save) writeJson(`i18n/phrases/${code}.json`, Object.fromEntries([...phrases.keys()].filter(e => table[e]).map(e => [e, table[e]])))
  writeFileSync(join(dir, 'problems.txt'), `${wrong.join('\n')}\n`, 'utf8')
  console.log(`${uiLanguage(code).name} (${code}): ${accepted} accepted${save ? ` and saved (${Object.keys(table).length} of ${phrases.size} translated now)` : ''}, ${wrong.length} problem(s)${unanswered ? `, ${unanswered} sentences not answered yet` : ''}`)
  for (const line of wrong.slice(0, 60)) console.log(`  ✗ ${line}`)
  if (wrong.length > 60) console.log(`  … and ${wrong.length - 60} more, in ${join(dir, 'problems.txt')}`)
  return wrong.length
}

let left = 0
for (const code of languages) {
  if (mode === 'out') handOut(code)
  else left += takeBack(code, mode === 'in')
}
if (left) process.exit(1)
