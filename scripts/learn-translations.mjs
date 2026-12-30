// The Learn guides in the website's other languages: taking a guide apart for translating, putting the translation
// back together, and checking it. (The rules are in shared/utils/learnGuides.ts.)
//
// A guide is cut into its pieces of text (a heading, a paragraph, a table row, a question...). Everything between
// the pieces (the layout, the code samples, the numbers of a chart, the addresses) is never given to a translator,
// so a translation always has exactly the build of its English guide.
//
//   node scripts/learn-translations.mjs out <work folder> [--from <folder of English guides>]
//       writes <work folder>/q/<guide>.json: the pieces of every English guide, numbered
//   node scripts/learn-translations.mjs check <work folder> --lang jp [--guides a,b]
//       checks the answers in <work folder>/a/<language>/<guide>.json and lists what breaks a rule
//   node scripts/learn-translations.mjs in <work folder> --lang jp,kr
//       checks the same way, then writes content/learn/<language>/<guide>.md
//   node scripts/learn-translations.mjs test
//       what `npm run test:i18n` runs: every guide is translated into every language that is on, and none is out of date
//
// Nothing here calls an AI or any paid service.
import { build } from 'esbuild'
import { pathToFileURL, fileURLToPath } from 'node:url'
import { mkdtempSync, readFileSync, writeFileSync, existsSync, readdirSync, mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const ENGLISH_DIR = join(ROOT, 'content', 'learn')

let sharedModule
/** The website's own list of languages and the fingerprint of a guide, read from the site's code. */
async function shared() {
  if (!sharedModule) {
    const out = join(mkdtempSync(join(tmpdir(), 'learn-')), 'bundle.mjs')
    await build({ stdin: { contents: "export * from './shared/utils/uiLanguages.ts'; export * from './shared/utils/learnGuides.ts'", resolveDir: ROOT, loader: 'ts' }, bundle: true, format: 'esm', platform: 'node', outfile: out, logLevel: 'error' })
    sharedModule = await import(pathToFileURL(out).href)
  }
  return sharedModule
}

// ---------- Taking a guide apart ----------

/** Lines of settings whose value is not text for a reader: kept exactly as they are. */
const KEPT_KEYS = new Set(['level', 'topic', 'published', 'updated', 'readMinutes', 'related', 'paths', 'url', 'to', 'score', 'max'])
/** What a translation's first lines have that its English guide does not (see shared/utils/learnGuides.ts). */
const STAMP_LINE = /^(translatedFrom|translatedFromCard|editor): .*\n/gm
const QUOTED = /"(?:[^"\\]|\\.)*"/g

/**
 * A guide as its pieces of text and everything in between.
 * `between` has one more entry than `pieces`: the guide is between[0] + piece 1 + between[1] + piece 2 + ...
 * A piece is { id, kind, en, quoted }: `quoted` pieces sit inside "..." in a settings line.
 */
export function splitGuide(text) {
  const lines = text.replace(/\r\n/g, '\n').split('\n')
  const between = ['']
  const pieces = []
  const keep = (s) => { between[between.length - 1] += s }
  const piece = (kind, en, quoted = false) => { pieces.push({ id: pieces.length + 1, kind, en, quoted }); between.push('') }

  /** One line of settings (the guide's first lines, or the settings of a block such as ::ranking-table). */
  const open = { key: '' }
  const settingsLine = (line, where) => {
    const m = line.match(/^(\s*)(- )?(?:([A-Za-z]+):)?(.*)$/)
    const key = m[3]
    const value = m[4].trim()
    if (key && !value) { open.key = key; return keep(line) }
    if (!value || (key && KEPT_KEYS.has(key)) || /^-?\d+(\.\d+)?$/.test(value)) return keep(line)
    if (!/^("(?:[^"\\]|\\.)*"|\[\s*(?:"(?:[^"\\]|\\.)*"\s*,?\s*)*\])$/.test(value)) throw new Error(`a settings line that is not "text", [a list] or a number: ${line}`)
    const kind = `${where}${key ? `.${key}` : `.${open.key}`}`
    let at = 0
    QUOTED.lastIndex = line.length - m[4].length
    for (let q = QUOTED.exec(line); q; q = QUOTED.exec(line)) {
      keep(line.slice(at, q.index + 1))
      piece(kind, JSON.parse(q[0]), true)
      at = q.index + q[0].length - 1
    }
    keep(line.slice(at))
  }

  let where = 'body'
  let fence = false
  let block = ''
  let blockSettings = false
  let justOpened = false
  lines.forEach((line, i) => {
    if (i > 0) keep('\n')
    if (i === 0 && line === '---') { where = 'front'; return keep(line) }
    if (where === 'front') {
      if (line === '---') { where = 'body'; return keep(line) }
      return settingsLine(line, 'guide')
    }
    if (fence) { if (/^```/.test(line)) fence = false; return keep(line) }
    if (/^```/.test(line)) { fence = true; return keep(line) }
    if (blockSettings) {
      if (line === '---') { blockSettings = false; return keep(line) }
      return settingsLine(line, block)
    }
    const wasOpened = justOpened
    justOpened = false
    const start = line.match(/^::([a-z-]+)(\{.*\})?$/)
    if (start) {
      block = start[1]
      justOpened = true
      const title = line.match(/^(.*\btitle=")([^"]*)("[^"]*\}?)$/)
      if (!title) return keep(line)
      keep(title[1]); piece(`${block}.title`, title[2]); return keep(title[3])
    }
    if (line === '::') { block = ''; return keep(line) }
    if (line === '---' && wasOpened) { blockSettings = true; return keep(line) }
    if (!line.trim() || line === '---') return keep(line)
    if (/^\|(\s*:?-+:?\s*\|)+$/.test(line)) return keep(line)
    if (/^\|.*\|$/.test(line)) return piece('row', line)
    const heading = line.match(/^(#{1,6} )(.+)$/)
    if (heading) { keep(heading[1]); return piece('heading', heading[2]) }
    const item = line.match(/^(\s*(?:[-*+]|\d+[.)]) )(.+)$/)
    if (item) { keep(item[1]); return piece('list', item[2]) }
    const quote = line.match(/^(>\s?)(.+)$/)
    if (quote) { keep(quote[1]); return piece('text', quote[2]) }
    if (/^\s*</.test(line)) throw new Error(`a line of HTML outside a code sample: ${line}`)
    piece('text', line)
  })
  return { between, pieces }
}

/** The guide put back together with other words: `texts` in the order of the pieces. */
export function joinGuide({ between, pieces }, texts) {
  let out = between[0]
  pieces.forEach((p, i) => { out += (p.quoted ? JSON.stringify(texts[i]).slice(1, -1) : texts[i]) + between[i + 1] })
  return out
}

// ---------- Checking one piece ----------

const HAN = /\p{Script=Han}/u
/** Letters that only this language's writing has: a translation of a full sentence must have some. */
const OWN_LETTERS = {
  'zh-tw': HAN, 'zh-cn': HAN,
  jp: /[\p{Script=Hiragana}\p{Script=Katakana}]/u,
  kr: /\p{Script=Hangul}/u,
  th: /\p{Script=Thai}/u
}
// Common characters that are written differently in Simplified and Traditional Chinese.
const SIMPLIFIED = '这们为国学会时来说对发经现过还进动种样实开关问题应让给没从网页资讯简体优链户击钟设计术语帮务产业专门显观点转换无论错误确认证据权义标记录结构数图达运营销当'
const TRADITIONAL = '這們為國學會時來說對發經現過還進動種樣實開關問題應讓給沒從網頁資訊簡體優鏈戶擊鐘設計術語幫務產業專門顯觀點轉換無論錯誤確認證據權義標記錄結構數圖達運營銷當'
const WRONG_SCRIPT = { 'zh-tw': SIMPLIFIED, 'zh-cn': TRADITIONAL }

/** Small words that only English has: a translation full of them was not translated. */
const ENGLISH_ONLY = new Set(['the', 'and', 'of', 'is', 'are', 'that', 'with', 'your', 'for', 'this', 'you'])

const codeSpans = t => (t.match(/`[^`]*`/g) ?? []).sort()
const linkTargets = t => [...t.matchAll(/\]\(([^)\s]+)\)/g)].map(m => m[1]).sort()
/** The text without what is never translated: code, the address of a link, a web address. */
// Code, link targets, web addresses and file names (llms.txt, sitemap.xml) are not words to translate.
const wordsOnly = t => t.replace(/`[^`]*`/g, ' ').replace(/\]\([^)]*\)/g, ']').replace(/https?:\/\/\S+/g, ' ')
  .replace(/\b[\w-]+\.(?:txt|xml|json|html?|md|js|php|css)\b/gi, ' ')
const plainWords = t => wordsOnly(t).match(/\b[a-z]{3,}\b/g) ?? []
const numbers = t => (wordsOnly(t).replace(/(\d)[.,](?=\d)/g, '$1').match(/\d+/g) ?? [])
const cells = row => row.replace(/\\\|/g, '').split('|').length

/** `**bold**` only works when the stars sit against a word the way Markdown expects; next to punctuation it often does not. */
function boldProblem(text) {
  const s = text.replace(/`[^`]*`/g, m => 'x'.repeat(m.length))
  const marks = [...s.matchAll(/\*\*/g)].map(m => m.index)
  if (marks.length % 2) return 'an odd number of ** (bold is opened but not closed)'
  const space = c => c === undefined || /\s/.test(c)
  const punct = c => c !== undefined && /[\p{P}\p{S}]/u.test(c)
  for (let n = 0; n < marks.length; n++) {
    const prev = marks[n] > 0 ? s[marks[n] - 1] : undefined
    const next = s[marks[n] + 2]
    const opens = !space(next) && (!punct(next) || space(prev) || punct(prev))
    const closes = !space(prev) && (!punct(prev) || space(next) || punct(next))
    if (n % 2 === 0 ? !opens : !closes) {
      return `the ${n % 2 === 0 ? 'opening' : 'closing'} ** near "${s.slice(Math.max(0, marks[n] - 8), marks[n] + 10)}" will show as stars instead of bold: move the punctuation mark or bracket outside the stars, or put a space between the stars and the next word`
    }
  }
  return null
}

/** What is wrong with one translated piece, in words a translator can act on. Null when nothing is. */
export function pieceProblem(piece, text, lang) {
  const en = piece.en
  if (typeof text !== 'string' || !text.trim()) return 'no translation'
  if (text !== text.trim()) return 'a space at the start or the end'
  if (/[\n\r\t]/.test(text)) return 'a line break or tab inside the text: every piece is one line'
  if (/[０-９]/.test(text)) return 'full-width digits: write numbers with the usual digits (0-9)'
  if (/<\/?[a-z][^>]*>/i.test(text) && !/<\/?[a-z][^>]*>/i.test(en)) return 'HTML in the translation'

  if (JSON.stringify(linkTargets(text)) !== JSON.stringify(linkTargets(en))) return `the links must keep their addresses exactly: ${linkTargets(en).join(' ') || '(the English has no link)'}`
  if (JSON.stringify(codeSpans(text)) !== JSON.stringify(codeSpans(en))) return `the code between \`backticks\` must be copied exactly: ${codeSpans(en).join(' ') || '(the English has none)'}`
  const have = numbers(text)
  // "4 million" may become 400 万: a number before such a word is not compared.
  for (const n of numbers(en.replace(/\d[\d.,]*\s?(?:million|billion|trillion|thousand)\b/gi, ' '))) {
    const at = have.indexOf(n)
    if (at < 0) return `the number ${n} is missing or changed: keep every number as digits, as in the English`
    have.splice(at, 1)
  }
  if ((text.match(/\*\*/g) ?? []).length !== (en.match(/\*\*/g) ?? []).length) return 'the **bold** words: keep the same number of ** as the English'
  const bold = boldProblem(text)
  if (bold) return bold

  if (piece.kind === 'row') {
    if (!/^\|.*\|$/.test(text)) return 'a table row starts and ends with |'
    if (cells(text) !== cells(en)) return `a table row keeps its ${cells(en) - 2} cells (the same number of | as the English)`
    const mine = text.split('|').slice(1, -1)
    const theirs = en.split('|').slice(1, -1)
    if (mine.some((c, i) => !c.trim() && theirs[i]?.trim())) return 'a table cell is empty'
    if (mine.some(c => c !== ` ${c.trim()} ` && c.trim())) return 'write one space on each side of every cell: | like | this |'
  }
  if (piece.kind === 'heading' && /^#/.test(text)) return 'a heading without the # (it is added for you)'
  if (piece.kind === 'list' && /^([-*+]|\d+[.)]) /.test(text)) return 'a list entry without its - or number (it is added for you)'
  if (piece.kind.endsWith('.title') && !piece.quoted && /["{}]/.test(text)) return 'this title cannot hold " { or }: use the quotation marks of your language'

  const englishWords = plainWords(en).length
  if (text === en && englishWords >= 4) return 'it is still English'
  const own = OWN_LETTERS[lang]
  if (own && englishWords >= 5 && !own.test(text)) return `it has no ${lang === 'jp' ? 'Japanese kana' : 'letters of the language'} in it: is it translated?`
  if (own && /(?:\b[a-z]{2,}\b[ ,]+){6,}[a-z]{2,}/.test(wordsOnly(text))) return 'a long run of English words is left in it'
  const latin = wordsOnly(text).toLowerCase().match(/[a-z]+/g) ?? []
  const englishOnes = latin.filter(w => ENGLISH_ONLY.has(w)).length
  if (latin.length >= 8 && englishOnes >= 3 && englishOnes / latin.length >= 0.2) return 'it reads as English: is it translated?'
  if (lang === 'vi' && englishWords >= 5 && !/[\u00C0-\u1EF9]/.test(text)) return 'it has no Vietnamese accents in it: is it translated?'
  const wrong = WRONG_SCRIPT[lang]
  if (wrong) {
    const found = [...new Set([...text].filter(c => wrong.includes(c) && !en.includes(c)))]
    if (found.length) return `${lang === 'zh-cn' ? 'Traditional' : 'Simplified'} characters in it: ${found.join('')}`
  }
  if (lang === 'th' && /[\u0E00-\u0E7F]\.$/.test(text)) return 'Thai does not end a sentence with a full stop'
  if (lang === 'th' && /(ครับ|ค่ะ|นะคะ)/.test(text)) return 'no ครับ / ค่ะ in the guides'
  return null
}

// ---------- A whole guide ----------

/** The problems of one guide's answers ({ "1": "...", ... }) against its English, as lines of text. */
export function answersProblems(english, answers, lang) {
  const { pieces } = splitGuide(english)
  const out = []
  for (const p of pieces) {
    const problem = pieceProblem(p, answers?.[p.id], lang)
    if (problem) out.push(`  ${p.id} (${p.kind}): ${problem}\n      English: ${p.en.slice(0, 200)}${answers?.[p.id] ? `\n      Yours:   ${String(answers[p.id]).slice(0, 200)}` : ''}`)
  }
  const extra = Object.keys(answers ?? {}).filter(k => !pieces.some(p => String(p.id) === k))
  if (extra.length) out.push(`  numbers that are not in the question file: ${extra.slice(0, 10).join(', ')}`)
  return out
}

/** The guide's first lines (its settings), and the rest. */
const parts = (text) => { const m = text.replace(/\r\n/g, '\n').match(/^(---\n[\s\S]*?\n---\n)([\s\S]*)$/); return m ? [m[1], m[2]] : ['', text.replace(/\r\n/g, '\n')] }
const unstamped = (text) => { const [first, rest] = parts(text); return first.replace(STAMP_LINE, '') + rest }
const stampOf = (text, key) => parts(text)[0].match(new RegExp(`^${key}: "?([^"\\n]*)"?$`, 'm'))?.[1] ?? null

/** The problems of a translated guide file against its English file: the same build, and every piece passes. */
export function guideProblems(english, translated, lang) {
  const a = splitGuide(english)
  let b
  try { b = splitGuide(unstamped(translated)) } catch (err) { return [`  cannot be read: ${err.message}`] }
  if (a.pieces.length !== b.pieces.length || JSON.stringify(a.between) !== JSON.stringify(b.between)) {
    const at = a.between.findIndex((x, i) => x !== b.between[i])
    return [`  its build differs from the English guide (layout, code samples, numbers or addresses were changed), first near: ${JSON.stringify((a.between[at] ?? '').slice(-80))}`]
  }
  return answersProblems(english, Object.fromEntries(b.pieces.map(p => [p.id, p.en])), lang)
}

/** The English guides: { name: text }. */
function englishGuides(dir = ENGLISH_DIR) {
  return Object.fromEntries(readdirSync(dir).filter(f => f.endsWith('.md')).sort().map(f => [f.replace(/\.md$/, ''), readFileSync(join(dir, f), 'utf8').replace(/\r\n/g, '\n')]))
}

/**
 * The check `npm run test:i18n` runs. Returns { problems, notes }: a problem fails the check.
 * - every guide in content/learn has a translation in every language that is switched on, made from the English as it is now;
 * - a translation without an English file belongs to a guide from the admin area, and says so (`editor: true`);
 * - a guide is translated into every language that is switched on, or into none.
 */
export async function learnTranslationProblems() {
  const { builtUiLanguages, UI_LANGUAGE_DEFAULT, fileGuideSource } = await shared()
  const english = englishGuides()
  const problems = []
  const notes = []
  const languages = builtUiLanguages().filter(l => l.code !== UI_LANGUAGE_DEFAULT)
  const translatedSomewhere = new Set()
  const have = {}
  for (const l of languages) {
    const dir = join(ENGLISH_DIR, l.code)
    have[l.code] = existsSync(dir) ? readdirSync(dir).filter(f => f.endsWith('.md')).map(f => f.replace(/\.md$/, '')) : []
    for (const name of have[l.code]) translatedSomewhere.add(name)
  }
  for (const l of languages) {
    const live = l.status === 'live'
    let good = 0
    for (const name of [...new Set([...Object.keys(english), ...translatedSomewhere])].sort()) {
      const file = join(ENGLISH_DIR, l.code, `${name}.md`)
      const where = `content/learn/${l.code}/${name}.md`
      if (!have[l.code].includes(name)) {
        if (live) problems.push(`${where} is missing: ${l.name} is switched on, so every guide needs its translation`)
        continue
      }
      const text = readFileSync(file, 'utf8').replace(/\r\n/g, '\n')
      const source = stampOf(text, 'translatedFrom')
      const editor = stampOf(text, 'editor') === 'true'
      if (!source) { problems.push(`${where} does not say which English it was made from (translatedFrom: "...")`); continue }
      if (english[name]) {
        if (editor) { problems.push(`${where} is marked "editor: true", but the guide is a file in content/learn`); continue }
        if (source !== fileGuideSource(english[name])) { problems.push(`${where} was made from an older version of content/learn/${name}.md: bring the translation up to date (scripts/learn-translations.mjs)`); continue }
        const found = guideProblems(english[name], text, l.code)
        if (found.length) { problems.push(`${where}:\n${found.slice(0, 5).join('\n')}${found.length > 5 ? `\n  ... and ${found.length - 5} more` : ''}`); continue }
      } else {
        if (!editor) { problems.push(`${where} has no English guide in content/learn. If it translates a guide from the admin area, mark it "editor: true"; otherwise remove it`); continue }
        if (!stampOf(text, 'translatedFromCard')) { problems.push(`${where} needs "translatedFromCard" (the fingerprint of the English title and summary)`); continue }
        try { splitGuide(unstamped(text)) } catch (err) { problems.push(`${where} cannot be read: ${err.message}`); continue }
      }
      if (english[name]) good++
    }
    notes.push(`${l.name}: ${good} of ${Object.keys(english).length} guides translated${[...translatedSomewhere].some(n => !english[n]) ? `, plus ${have[l.code].filter(n => !english[n]).length} from the admin area` : ''}${live ? '' : ` (${l.status}, so it may be incomplete)`}`)
  }
  return { problems, notes }
}

// ---------- The commands ----------

const [command, work, ...rest] = process.argv.slice(2)
const option = (name) => { const i = rest.indexOf(`--${name}`); return i >= 0 ? rest[i + 1] : undefined }
const isMain = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]

if (isMain && command === 'test') {
  const { problems, notes } = await learnTranslationProblems()
  for (const n of notes) console.log(`✓ ${n}`)
  if (problems.length) { console.error(problems.join('\n')); console.error(`\n${problems.length} problem(s) in the translated guides.`); process.exit(1) }
}

if (isMain && command === 'out') {
  // The English guides to translate: the files of content/learn, and with --from the guides of another folder too
  // (a guide from the admin area, written out as a file).
  const guides = { ...englishGuides(), ...(option('from') ? englishGuides(option('from')) : {}) }
  mkdirSync(join(work, 'q'), { recursive: true })
  mkdirSync(join(work, 'en'), { recursive: true })
  let count = 0
  for (const [name, text] of Object.entries(guides)) {
    const split = splitGuide(text)
    if (joinGuide(split, split.pieces.map(p => p.en)) !== text) throw new Error(`${name}: taken apart and put back together, it is not the same file`)
    writeFileSync(join(work, 'en', `${name}.md`), text, 'utf8')
    writeFileSync(join(work, 'q', `${name}.json`), `[\n${split.pieces.map(p => JSON.stringify({ id: p.id, kind: p.kind, en: p.en })).join(',\n')}\n]\n`, 'utf8')
    count += split.pieces.length
    console.log(`${name}: ${split.pieces.length} pieces`)
  }
  console.log(`${Object.keys(guides).length} guides, ${count} pieces, in ${join(work, 'q')}`)
}

if (isMain && (command === 'check' || command === 'in')) {
  const { fileGuideSource } = await shared()
  const langs = (option('lang') ?? '').split(',').filter(Boolean)
  if (!langs.length) { console.error('Say which languages: --lang jp,kr'); process.exit(2) }
  const guides = englishGuides(join(work, 'en'))
  const only = option('guides')?.split(',')
  // Guides from the admin area: their fingerprints are handed in, because their English is not a file of the site.
  const editorFile = join(work, 'editor.json')
  const editor = existsSync(editorFile) ? JSON.parse(readFileSync(editorFile, 'utf8')) : {}
  let bad = 0
  for (const lang of langs) {
    // The website's own wording of a button a guide repeats ("Check my site free"): used as it is.
    const phrases = JSON.parse(readFileSync(join(ROOT, 'i18n', 'phrases', `${lang}.json`), 'utf8'))
    let done = 0
    for (const [name, english] of Object.entries(guides)) {
      if (only && !only.includes(name)) continue
      const file = join(work, 'a', lang, `${name}.json`)
      if (!existsSync(file)) { console.log(`${lang}/${name}: no answer file yet`); bad++; continue }
      let answers
      try { answers = JSON.parse(readFileSync(file, 'utf8').replace(/^\uFEFF/, '')) } catch (err) { console.log(`${lang}/${name}: the answer file is not valid JSON (${err.message})`); bad++; continue }
      const split = splitGuide(english)
      for (const p of split.pieces) if (p.kind === 'guide.button' && phrases[p.en]) answers[p.id] = phrases[p.en]
      const problems = answersProblems(english, answers, lang)
      if (problems.length) { console.log(`${lang}/${name}: ${problems.length} problem(s)\n${problems.join('\n')}`); bad += problems.length; continue }
      done++
      if (command !== 'in') continue
      const stamps = editor[name]
        ? `editor: true\ntranslatedFrom: "${editor[name][0]}"\ntranslatedFromCard: "${editor[name][1]}"\n`
        : `translatedFrom: "${fileGuideSource(english)}"\n`
      const text = joinGuide(split, split.pieces.map(p => answers[p.id])).replace(/^(---\n[\s\S]*?\n)---\n/, `$1${stamps}---\n`)
      const dir = join(ENGLISH_DIR, lang)
      mkdirSync(dir, { recursive: true })
      writeFileSync(join(dir, `${name}.md`), text, 'utf8')
    }
    console.log(`${lang}: ${done} guide(s) ${command === 'in' ? `written to content/learn/${lang}` : 'pass the check'}`)
  }
  console.log(bad ? `\n${bad} problem(s).` : '\n0 problems.')
  process.exit(bad ? 1 : 0)
}
