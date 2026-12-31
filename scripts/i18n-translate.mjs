/**
 * Translates the website's text into its other languages, with AI paid from the OpenRouter account.
 *
 * STOP: the OpenRouter credit is kept for jobs that customers and staff start from their dashboards, so the owner
 * can see what customers cost. Translating the website is building work and is done by the agent in the editor
 * instead (.cursor/rules/ai-credit.mdc). So this script refuses to translate unless the owner has said it may spend
 * OpenRouter credit, and it is then started with --owner-allows-openrouter. Only --dry (counting) is always free.
 *
 * It reads the code for every English sentence a visitor or customer can see (scripts/i18n-phrases.mjs), and fills in
 * i18n/phrases/<language>.json for the sentences that have no translation yet. A sentence that already has one is
 * left alone, so a translation corrected by hand stays as corrected. When the English of a sentence changes, it
 * counts as a new sentence and is translated again; translations of sentences that are gone are removed.
 *
 *   npm run i18n:translate                      every language that is built (see shared/utils/uiLanguages.ts)
 *   npm run i18n:translate -- --lang zh-tw,jp   only these languages
 *   npm run i18n:translate -- --dry             only say how much there is to do
 *   npm run i18n:translate -- --limit 40        at most this many sentences per language (to try it out)
 *   npm run i18n:translate -- --redo "Log in"   translate this sentence again, replacing what is there
 *   npm run i18n:translate -- --model x/y       another AI model than the usual one
 *   npm run i18n:translate -- --at-once 2       how many questions are with the AI at the same time (4 unless said;
 *                                               fewer when the AI account is new or low on credit)
 *
 * How the AI is told to translate, the names it must keep and the checks each translation must pass are in
 * shared/utils/uiTranslate.ts. Each language's word list for our own terms is i18n/glossary/<language>.json; it is
 * made the first time a language is translated and can be corrected by hand afterwards.
 *
 * Needs NUXT_OPENROUTER_API_KEY (it is in .env). The cost is printed at the end.
 */
import { build } from 'esbuild'
import { pathToFileURL } from 'node:url'
import { mkdtempSync, readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { collectPhrases } from './i18n-phrases.mjs'

const args = process.argv.slice(2)
const option = (name) => { const i = args.indexOf(`--${name}`); return i >= 0 ? args[i + 1] ?? '' : '' }
const options = (name) => args.flatMap((a, i) => (a === `--${name}` && args[i + 1] ? [args[i + 1]] : []))
const dry = args.includes('--dry')
// See STOP at the top of this file.
if (!dry && !args.includes('--owner-allows-openrouter')) {
  console.error([
    'Not started: this script pays for AI with the OpenRouter credit.',
    'That credit is only for jobs customers and staff start from their dashboards (.cursor/rules/ai-credit.mdc).',
    'The website\'s text is translated by the agent in the editor, which writes i18n/phrases/<language>.json itself.',
    'To count what is left to translate (free):  npm run i18n:translate -- --dry',
    'Only if the owner has said OpenRouter credit may be used for this:  add --owner-allows-openrouter'
  ].join('\n'))
  process.exit(2)
}
const limit = Number(option('limit')) || Infinity
const redo = new Set(options('redo'))
const atOnce = Math.min(8, Math.max(1, Number(option('at-once')) || 4))

const out = join(mkdtempSync(join(tmpdir(), 'i18n-translate-')), 'bundle.mjs')
await build({ stdin: { contents: "export * from './shared/utils/uiLanguages.ts'; export * from './shared/utils/uiTranslate.ts'", resolveDir: process.cwd(), loader: 'ts' }, bundle: true, format: 'esm', platform: 'node', outfile: out, logLevel: 'error' })
const {
  UI_LANGUAGE_DEFAULT, builtUiLanguages, uiLanguage,
  UI_TRANSLATE_MODEL, GLOSSARY_TERMS, translateStyleOf, translateSystemPrompt, translateUserPrompt, glossaryPrompt, readTranslations, translateBatches
} = await import(pathToFileURL(out).href)

const model = option('model') || UI_TRANSLATE_MODEL
const key = process.env.NUXT_OPENROUTER_API_KEY
if (!key && !dry) { console.error('NUXT_OPENROUTER_API_KEY is not set. Run it as: npm run i18n:translate'); process.exit(2) }

const wanted = option('lang') ? option('lang').split(',').map(c => c.trim().toLowerCase()).filter(Boolean) : builtUiLanguages().map(l => l.code)
const languages = wanted.filter(c => c !== UI_LANGUAGE_DEFAULT)
for (const code of languages) if (!uiLanguage(code)) { console.error(`"${code}" is not one of the website's languages.`); process.exit(2) }

// ---------- Asking the AI ----------

let spent = 0
const sleep = ms => new Promise(done => setTimeout(done, ms))

/** One question to the AI, answered with JSON as text. Tried up to three times when the service is busy. */
async function ask(system, user) {
  for (let attempt = 1; ; attempt++) {
    try {
      const res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${key}`, 'Content-Type': 'application/json', 'HTTP-Referer': 'https://postingexpress.ai', 'X-Title': 'PostingExpress.ai translations' },
        body: JSON.stringify({
          model,
          messages: [{ role: 'system', content: system }, { role: 'user', content: user }],
          temperature: 0.2,
          // Room for the answer. The AI service sets this much aside from the account's credit while it answers, so
          // it is no bigger than a batch needs (a batch is at most 6,000 letters of English).
          max_tokens: 8000,
          usage: { include: true },
          // Little thinking: the work is the answer itself, and long thinking would use up the room for it.
          reasoning: { effort: 'low' },
          response_format: { type: 'json_object' }
        }),
        signal: AbortSignal.timeout(240_000)
      })
      if (!res.ok) throw new Error(`${res.status} ${(await res.text()).slice(0, 200)}`)
      const json = await res.json()
      spent += Number(json.usage?.cost ?? 0)
      const text = json.choices?.[0]?.message?.content
      if (typeof text !== 'string' || !text.trim()) throw new Error('the answer was empty')
      return text
    } catch (err) {
      // No credit left on the AI account: asking again cannot help.
      if (attempt >= 3 || /^402 /.test(err.message)) throw err
      // "Too many questions a minute" (429) needs a longer rest than a hiccup.
      await sleep(/^429 /.test(err.message) ? 25_000 * attempt : 4000 * attempt)
    }
  }
}

// ---------- One language ----------

const readJson = (file) => { try { return JSON.parse(readFileSync(file, 'utf8')) } catch { return {} } }
const writeJson = (file, data) => writeFileSync(file, `${JSON.stringify(data, null, 2)}\n`, 'utf8')

/** The language's word list for our own terms, made (or completed) when a term has no word yet. */
async function glossaryFor(code) {
  mkdirSync('i18n/glossary', { recursive: true })
  const file = `i18n/glossary/${code}.json`
  const glossary = readJson(file)
  const missing = GLOSSARY_TERMS.filter(g => !glossary[g.term])
  if (!missing.length || dry) return glossary
  const { system, user } = glossaryPrompt(code, missing)
  const answer = await ask(system, user)
  let made = {}
  try { made = JSON.parse(answer.slice(answer.indexOf('{'), answer.lastIndexOf('}') + 1)) } catch { /* asked again on the next run */ }
  for (const g of missing) if (typeof made[g.term] === 'string' && made[g.term].trim()) glossary[g.term] = made[g.term].trim()
  // Kept in the order of the list of terms, so the file reads the same in every language.
  writeJson(file, Object.fromEntries(GLOSSARY_TERMS.filter(g => glossary[g.term]).map(g => [g.term, glossary[g.term]])))
  console.log(`  word list: ${missing.length} term(s) added to ${file}`)
  return glossary
}

async function translateLanguage(code, phrases, marks) {
  const name = uiLanguage(code).name
  const file = `i18n/phrases/${code}.json`
  const before = existsSync(file) ? readJson(file) : {}
  for (const english of redo) delete before[english]

  // The file keeps the order the sentences have in the code, which keeps the sentences of one page together.
  const table = {}
  for (const english of phrases.keys()) if (typeof before[english] === 'string' && before[english].trim()) table[english] = before[english]
  const gone = Object.keys(before).filter(english => !phrases.has(english) && !redo.has(english)).length
  const save = () => writeJson(file, Object.fromEntries([...phrases.keys()].filter(e => table[e]).map(e => [e, table[e]])))

  const todo = [...phrases.entries()].filter(([english]) => !table[english]).slice(0, limit)
    .map(([english, files]) => ({ english, style: translateStyleOf(files[0]), where: files[0], ...(marks?.get(english) ?? {}) }))
  console.log(`${name} (${code}): ${Object.keys(table).length} translated, ${todo.length} to do${gone ? `, ${gone} no longer used` : ''}`)
  if (dry) return { left: todo.length }
  if (!todo.length) { if (gone) save(); return { left: 0 } }

  const system = translateSystemPrompt(code, await glossaryFor(code))
  const batches = translateBatches(todo)
  let done = 0
  const failed = []

  /** Translates one batch. What fails its checks is asked for once more, with what was wrong. */
  async function run(batch) {
    let answer = ''
    try { answer = await ask(system, translateUserPrompt(batch)) } catch (err) { console.log(`  a batch did not come back (${err.message.slice(0, 120)}): it is tried again on the next run`); failed.push(...batch.map(i => i.english)); return }
    const first = readTranslations(answer, batch)
    for (const [i, text] of first.done) table[batch[i].english] = text
    done += first.done.size
    if (first.failed.size) {
      const again = [...first.failed.keys()].map(i => batch[i])
      const notes = [...first.failed.values()].map((problem, n) => `Item ${n + 1}: last time ${problem}.`).join('\n')
      let second = { done: new Map(), failed: new Map(again.map((_, i) => [i, 'no answer'])) }
      try { second = readTranslations(await ask(`${system}\n\nThese items were translated before and failed a check. Take extra care with the rules.\n${notes}`, translateUserPrompt(again)), again) } catch { /* reported below */ }
      for (const [i, text] of second.done) table[again[i].english] = text
      done += second.done.size
      for (const [i, problem] of second.failed) { failed.push(again[i].english); console.log(`  left in English: "${again[i].english.slice(0, 70)}" (${problem})`) }
    }
    save()
    process.stdout.write(`\r  ${done} of ${todo.length} `)
  }

  // A few batches at a time (--at-once).
  const queue = [...batches]
  await Promise.all(Array.from({ length: atOnce }, async () => { while (queue.length) await run(queue.shift()) }))
  save()
  console.log(`\r  ${done} of ${todo.length} translated${failed.length ? `, ${failed.length} left in English (run it again to retry)` : ''}`)
  return { left: failed.length }
}

// ---------- Run ----------

// marks names the sentences in which curly braces highlight words (see TranslateItem in shared/utils/uiTranslate.ts).
const { phrases, problems, marks } = await collectPhrases()
if (problems.length) {
  for (const p of problems) console.log(`✗ ${p}`)
  console.error('Some text is written in a way the translator cannot read. Fix it first (npm run test:i18n explains).')
  process.exit(1)
}
console.log(`${phrases.size} English sentences in the code. Model: ${model}`)
let left = 0
for (const code of languages) left += (await translateLanguage(code, phrases, marks)).left
if (!dry) console.log(`Cost: $${spent.toFixed(2)}`)
if (left && !dry) process.exit(1)
