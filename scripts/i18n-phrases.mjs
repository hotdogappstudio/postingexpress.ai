/**
 * Reads the code for every piece of English that is shown in the reader's language: each tx('…'), st(event, '…')
 * and phrase('…') (see shared/utils/phrases.ts), and the text of the public pages that staff can change in the admin
 * area (see pageTextPhrases below). Used by the translator (scripts/i18n-translate.mjs) and by the check
 * (scripts/test-i18n.mjs), so both agree on what there is to translate.
 *
 *   node scripts/i18n-phrases.mjs          prints how many sentences there are, and anything written the wrong way
 */
import { build } from 'esbuild'
import { existsSync, mkdtempSync, readdirSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, relative, sep } from 'node:path'
import { pathToFileURL } from 'node:url'

const FOLDERS = ['app', 'shared', 'server']
const ENDINGS = ['.vue', '.ts']
/** The files that explain or define the helpers themselves: their examples are not text of the website. */
const SKIP = new Set(['shared/utils/phrases.ts', 'app/utils/phrases.ts', 'server/utils/phrases.ts', 'app/components/TextParts.vue', 'app/utils/format.ts'])

function filesIn(folder) {
  const found = []
  for (const entry of readdirSync(folder, { withFileTypes: true })) {
    const path = join(folder, entry.name)
    if (entry.isDirectory()) found.push(...filesIn(path))
    else if (ENDINGS.some(e => entry.name.endsWith(e))) found.push(path)
  }
  return found
}

/** A call of one of the helpers, up to where the English starts. st(), stIn() and sayError() take something else first. */
const CALL = /(?<![\w.$])(?:(?:tx|phrase|filledPhrase)\(\s*|(?:st|stIn|sayError)\(\s*[\w.?]+\s*,\s*)/g
const lineOf = (source, index) => source.slice(0, index).split('\n').length

/**
 * The sentences of one file.
 * Returns { phrases: [{ english, line }], problems: [{ line, problem }] }.
 */
export function phrasesOf(source) {
  const phrases = []
  const problems = []
  // A line that is only a comment can show an example of the helpers without it counting.
  const comment = new Set()
  source.split('\n').forEach((text, i) => { if (/^\s*(\*|\/\/|\/\*|<!--)/.test(text)) comment.add(i + 1) })

  for (const match of source.matchAll(CALL)) {
    const start = match.index + match[0].length
    const line = lineOf(source, match.index)
    if (comment.has(line)) continue
    const quote = source[start]
    // Not written out here: tx(item.label). The English is marked with phrase() where the list is.
    if (quote !== '\'' && quote !== '"' && quote !== '`') continue
    let end = start + 1
    while (end < source.length && source[end] !== quote) end += source[end] === '\\' ? 2 : 1
    if (end >= source.length) { problems.push({ line, problem: 'the text is not closed' }); continue }
    const literal = source.slice(start, end + 1)
    if (quote === '`' && literal.includes('${')) {
      problems.push({ line, problem: 'the text has ${…} in it. Write a {name} in the sentence and hand the value over: tx(\'Hello {name}\', { name })' })
      continue
    }
    const after = source.slice(end + 1).match(/^\s*(.)/)?.[1]
    if (after !== ',' && after !== ')') {
      problems.push({ line, problem: 'the text is put together from parts. Write the whole sentence between the brackets, with a {name} for what changes' })
      continue
    }
    let english
    try { english = Function(`"use strict"; return ${literal}`)() } catch { problems.push({ line, problem: 'the text could not be read' }); continue }
    if (!english.trim()) { problems.push({ line, problem: 'the text is empty' }); continue }
    if (/&(#\d+|#x[0-9a-f]+|[a-z]+);/i.test(english)) {
      problems.push({ line, problem: 'the text has an HTML code such as &amp; in it, which would be shown as typed. Write the sign itself (&, —, →)' })
      continue
    }
    phrases.push({ english, line })
  }
  return { phrases, problems }
}

/**
 * The server's fixed messages to customers are found without a helper around them, so the hundreds of places that
 * answer `createError({ statusCode: 404, message: 'Website not found.' })` could stay as they were:
 *   - in the server's own files (not the admin's): a sentence on a line with `message:` or `createError(`;
 *   - in shared/utils/schemas.ts: the sentence a form answers with when a box is filled in wrongly (`error:`).
 * A sentence here starts with a capital letter and has a space in it, which leaves out codes and names.
 */
const isCustomerServerFile = file => /^server\//.test(file) && !/(^|\/)(admin|editor|staff)[^/]*(\/|$)|staff|\/tasks\/|email\.service/.test(file)
const MESSAGE_LINE = /(?<![\w.$])(?:message|error):|createError\(/
export function plainMessagesOf(source, file) {
  if (!isCustomerServerFile(file) && file !== 'shared/utils/schemas.ts') return []
  const found = []
  source.split('\n').forEach((text, i) => {
    if (/^\s*(\*|\/\/|\/\*)/.test(text) || !MESSAGE_LINE.test(text)) return
    for (const m of text.matchAll(/'((?:[^'\\\n]|\\.)*)'|"((?:[^"\\\n]|\\.)*)"/g)) {
      let english
      try { english = Function(`"use strict"; return ${m[0]}`)() } catch { continue }
      if (/^[A-Z"“][^\n]* [^\n]*$/.test(english) && english.length >= 8) found.push({ english, line: i + 1 })
    }
  })
  return found
}

/**
 * The text of the public pages that is not written inside tx(): the text staff can change in the admin area
 * (Website → Pages). What is translated is "the original" written in the code:
 *   - every line, paragraph and list row of the pages' lists of text (shared/pages/*.ts, see shared/utils/pageText.ts);
 *   - the title and description of every public page (shared/utils/sitePages.ts). Not `name` and `summary`: those are
 *     for llms.txt and the admin area, which stay English.
 * Some of this text is put together when the website starts (a description with a number from another list in it),
 * so the lists are loaded and their real values read, instead of reading the code as text.
 *
 * Returns { texts: [{ english, file }], marks: Map(english → { marks: true, values: [name, …] }) }.
 * `marks` holds the texts of boxes in which curly braces highlight words ("More customers from {Google} & {{AI}}")
 * instead of naming a value; `values` are the page's real values, which a translation must still copy as they are.
 */
export async function pageTextPhrases(root = process.cwd()) {
  const texts = []
  const marks = new Map()
  if (!existsSync(join(root, 'shared/pages'))) return { texts, marks }
  const pageFiles = readdirSync(join(root, 'shared/pages')).filter(name => name.endsWith('.ts')).sort()
  const entry = [
    'export { PAGE_TEXTS } from \'./shared/utils/pageTexts.ts\'',
    'export { SITE_PAGES } from \'./shared/utils/sitePages.ts\'',
    ...pageFiles.map((name, i) => `export * as file${i} from './shared/pages/${name}'`)
  ].join('\n')
  const out = join(mkdtempSync(join(tmpdir(), 'i18n-pages-')), 'bundle.mjs')
  await build({ stdin: { contents: entry, resolveDir: root, loader: 'ts' }, bundle: true, format: 'esm', platform: 'node', outfile: out, logLevel: 'error' })
  const loaded = await import(pathToFileURL(out).href)

  // Each page's list with the file it is written in. A list that is in none of the files is reported under the list of lists.
  const isList = value => !!value && typeof value === 'object' && typeof value.path === 'string' && Array.isArray(value.sections)
  const lists = new Map()
  pageFiles.forEach((name, i) => { for (const value of Object.values(loaded[`file${i}`])) if (isList(value)) lists.set(value, `shared/pages/${name}`) })
  for (const def of loaded.PAGE_TEXTS) if (!lists.has(def)) lists.set(def, 'shared/utils/pageTexts.ts')

  for (const [def, file] of lists) {
    const values = Object.keys(def.values ?? {})
    const add = (english, box) => {
      if (typeof english !== 'string' || !english.trim()) return
      texts.push({ english, file })
      if (box.marks) marks.set(english, { marks: true, values: [...new Set([...(marks.get(english)?.values ?? []), ...values])] })
    }
    for (const section of def.sections) {
      for (const item of section.fields) {
        if (item.kind !== 'list') add(item.original, item)
        else for (const row of item.original) for (const column of item.columns) add(row[column.id], column)
      }
    }
  }
  for (const page of loaded.SITE_PAGES) {
    for (const english of [page.title, page.description]) if (typeof english === 'string' && english.trim()) texts.push({ english, file: 'shared/utils/sitePages.ts' })
  }
  return { texts, marks }
}

/**
 * Every sentence of the website.
 * Returns { phrases: Map(english → [file, …]), problems: ['file:line  what is wrong', …], marks } (for `marks` see
 * pageTextPhrases above).
 */
export async function collectPhrases(root = process.cwd()) {
  const phrases = new Map()
  const problems = []
  for (const folder of FOLDERS) {
    for (const path of filesIn(join(root, folder)).sort()) {
      const file = relative(root, path).split(sep).join('/')
      if (SKIP.has(file)) continue
      const source = readFileSync(path, 'utf8')
      const found = phrasesOf(source)
      for (const p of found.problems) problems.push(`${file}:${p.line}  ${p.problem}`)
      for (const p of [...found.phrases, ...plainMessagesOf(source, file)]) {
        const files = phrases.get(p.english) ?? []
        if (!files.includes(file)) files.push(file)
        phrases.set(p.english, files)
      }
    }
  }

  // The text staff can change, after the sentences of the code: it keeps each page's text together in the files.
  const pages = await pageTextPhrases(root)
  const plain = new Set(phrases.keys())
  for (const t of pages.texts) {
    if (!pages.marks.has(t.english)) plain.add(t.english)
    const files = phrases.get(t.english) ?? []
    if (!files.includes(t.file)) files.push(t.file)
    phrases.set(t.english, files)
  }
  // One English text has one translation, so it cannot be read in two ways.
  for (const english of pages.marks.keys()) {
    if (plain.has(english) && /[{}]/.test(english)) problems.push(`${phrases.get(english).join(', ')}  "${english.slice(0, 60)}" is used both with curly braces that highlight words and with curly braces that name a value. Change the wording of one of them a little`)
  }
  return { phrases, problems, marks: pages.marks }
}

/** The {names} in a sentence, sorted, to compare a translation with its English. */
export const placeholders = text => [...text.matchAll(/\{(\w+)\}/g)].map(m => m[1]).sort()

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { phrases, problems } = await collectPhrases()
  for (const p of problems) console.log(`✗ ${p}`)
  const byFile = new Map()
  for (const files of phrases.values()) for (const f of files) byFile.set(f, (byFile.get(f) ?? 0) + 1)
  console.log(`${phrases.size} sentences in ${byFile.size} files${problems.length ? `, ${problems.length} written the wrong way` : ''}.`)
  if (problems.length) process.exit(1)
}
