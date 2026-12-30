import type { QuickRank } from './quickCheck'

/**
 * Which Google keywords the free homepage check (/scan) shows a position for.
 *
 * The check used to show the one keyword with the most searches that the website ranks for. For a shop called
 * Beaba that was "be a": a piece of its own name, which tells the owner nothing. Now the check reads the website's
 * hundred most searched ranked keywords and shows up to three that are about what the business sells:
 *
 * 1. the rules here take out the business's own name, pieces of it, and words that mean nothing on their own;
 * 2. a small AI model picks from what is left (server/services/scan/rankPick.ts), by number, so a keyword and its
 *    position are always real data;
 * 3. when the model cannot answer, the rules pick instead: keywords whose words are all on the homepage;
 * 4. when nothing about what it sells ranks, the business's own name is shown, and the page says so.
 *
 * No AI and nothing downloaded in this file, so the tests can run all of it (scripts/test-quick-keyword.mjs).
 */

/** How many positions the free check shows. */
export const QUICK_RANK_COUNT = 3
/** How many of the keywords left after the rules the AI model is given to pick from, most searched first. */
export const QUICK_RANK_CANDIDATES = 40

/** One keyword the website ranks for, as the keyword provider gives it. */
export interface QuickKeyword {
  keyword: string
  volume: number | null
  rank: number | null
  /** What the searcher wants, when the provider says: `navigational` is someone looking for one website by name. */
  intent?: string | null
}

/** What the homepage says the business is: its title, description and keywords tag, menu labels and headings. */
export interface QuickKeywordPage {
  host: string
  title: string
  description: string
  keywords: string
  menu: string[]
  headings: string[]
}

// Accents on Latin letters are dropped, so "béaba" is "beaba". Other writing keeps its marks: they are part of the word.
const fold = (s: string) => s.normalize('NFKC').toLowerCase().replace(/[\u00c0-\u024f\u1e00-\u1eff]/g, c => c.normalize('NFD').replace(/\p{M}/gu, ''))
/** A run of Latin letters and digits, or a run of any other writing: "beaba奶瓶" is two words. */
const WORD = /[\p{Script=Latin}\p{Nd}]+|(?:(?![\p{Script=Latin}\p{Nd}])[\p{L}\p{M}])+/gu
const wordsOf = (s: string) => fold(s).match(WORD) ?? []

/** Writing without spaces between words: a keyword in it is matched as a piece of text. */
const DENSE = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\p{Script=Thai}\p{Script=Lao}\p{Script=Khmer}\p{Script=Myanmar}]/u
/** Words that say nothing about a product on their own ("how to", "near me"). */
const FILLER = new Set(['the', 'and', 'for', 'with', 'from', 'how', 'what', 'why', 'who', 'where', 'when', 'which', 'you', 'your', 'are', 'can', 'not', 'near', 'does'])
const lettersIn = (word: string) => word.match(/\p{L}/gu)?.length ?? 0
/** A word that can name something: not one or two letters ("be", "a"), not a number, not a filler word. */
const meaningful = (word: string) => DENSE.test(word) || (lettersIn(word) >= 3 && !FILLER.has(word))
/** "bottles" and "bottle" are the same word. */
const stem = (word: string) => (!DENSE.test(word) && word.length > 3 && word.endsWith('s') && !word.endsWith('ss') ? word.slice(0, -1) : word)

/** The parts of an address that are not the name: `.com.hk`, `.co.uk`. */
const ADDRESS_ENDINGS = new Set(['com', 'co', 'net', 'org', 'edu', 'gov', 'ac', 'or', 'ne', 'idv'])

/** The name in a website's address, letters and digits only: `www.beaba.com.hk` is "beaba", `peak-runners.com` is "peakrunners". */
export function domainBrand(host: string): string {
  const labels = host.trim().toLowerCase().replace(/^www\./, '').split('.').filter(Boolean)
  if (labels.length > 1) labels.pop()
  while (labels.length > 1 && ADDRESS_ENDINGS.has(labels.at(-1)!)) labels.pop()
  return wordsOf(labels.at(-1) ?? '').join('')
}

/**
 * The business's name as keywords can spell it, without spaces: the name in its address, and the full name in the
 * homepage title when the address is its initials ("hkbn" for "Hong Kong Broadband Network | Fibre plans").
 * A name in two words ("Peak Runners" for peakrunners.com) needs no entry of its own: words are joined before comparing.
 */
export function brandNames(host: string, title: string): string[] {
  const name = domainBrand(host)
  if (name.length < 2) return []
  const names = [name]
  for (const part of title.split(/\s+[-:]\s+|\s*[|｜–—·•]\s*/)) {
    const words = wordsOf(part).filter(w => !DENSE.test(w))
    if (words.length >= 2 && words.map(w => w[0]).join('') === name) names.push(words.join(''))
  }
  return [...new Set(names)]
}

/** How many words from `start` spell one of the names exactly ("be", "aba" for "beaba"). 0 when none do. */
function nameRun(words: string[], start: number, names: string[]): number {
  for (const name of names) {
    let spelled = ''
    for (let i = start; i < words.length; i++) {
      spelled += words[i]
      if (spelled === name) return i - start + 1
      if (!name.startsWith(spelled)) break
    }
  }
  return 0
}

/** One letter added, left out or changed: "beabba" and "beba" for "beaba". Only for names long enough to tell. */
function misspelled(word: string, name: string): boolean {
  if (name.length < 5 || word === name || Math.abs(word.length - name.length) > 1) return false
  let i = 0
  while (i < word.length && i < name.length && word[i] === name[i]) i++
  const [restWord, restName] = [word.slice(i), name.slice(i)]
  return restWord.slice(1) === restName.slice(1) || restWord.slice(1) === restName || restWord === restName.slice(1)
}

/** The keyword names the business: its name as whole words, one long word that starts with it, or a misspelling. */
function namesBusiness(words: string[], names: string[]): boolean {
  if (words.some((_, i) => nameRun(words, i, names) > 0)) return true
  const joined = words.join('')
  return names.some(name => (name.length >= 4 && words.some(w => w.startsWith(name))) || misspelled(joined, name))
}

interface PageWords { spaced: Set<string>; dense: string }

/** The words the homepage uses to say what the business is, with its own name taken out. */
function pageWords(page: QuickKeywordPage, names: string[]): PageWords {
  const spaced = new Set<string>()
  const dense: string[] = []
  for (const part of [page.title, page.description, page.keywords, ...page.menu, ...page.headings]) {
    const words = wordsOf(part)
    for (let i = 0; i < words.length; i++) {
      const run = nameRun(words, i, names)
      if (run) { i += run - 1; continue }
      if (DENSE.test(words[i]!)) dense.push(words[i]!)
      else spaced.add(stem(words[i]!))
    }
  }
  return { spaced, dense: dense.join(' ') }
}

/** Every word of the keyword that can name something is on the homepage ("bottles for babies" needs no "for" there). */
const onPage = (words: string[], on: PageWords) => words.filter(meaningful).every(w => (DENSE.test(w) ? on.dense.includes(w) : on.spaced.has(stem(w))))

const byVolume = (a: QuickKeyword, b: QuickKeyword) => (b.volume ?? -1) - (a.volume ?? -1)

/** The same thing searched for in another way: "baby bottles" and "bottle baby" are "baby bottle". */
const thing = (keyword: string) => wordsOf(keyword).map(stem).sort().join(' ')

export interface CleanedKeywords {
  /** The keywords that may be about what the business sells, most searched first. */
  candidates: QuickKeyword[]
  /** The business's own name, when the website ranks for it: shown only when nothing about what it sells can be. */
  brand: QuickKeyword | null
}

/**
 * Takes out what can never be the answer:
 * - the business's own name, alone ("beaba", kept aside) or with other words ("beaba hk"), and misspellings of it;
 * - a piece of the name ("be a" for Beaba), unless the homepage uses it as a word of its own ("baby" for babyshop.com);
 * - searches for one website by name, as the keyword provider marks them;
 * - keywords without a word that can name something ("be a", "how to", "24").
 */
export function cleanKeywords(rows: QuickKeyword[], page: QuickKeywordPage): CleanedKeywords {
  const names = brandNames(page.host, page.title)
  const on = pageWords(page, names)
  const candidates: QuickKeyword[] = []
  let brand: { row: QuickKeyword; words: number } | null = null
  for (const row of [...rows].sort(byVolume)) {
    if (row.rank == null || row.rank < 1) continue
    const words = wordsOf(row.keyword)
    if (!words.length) continue
    const joined = words.join('')
    if (names.includes(joined)) {
      // The name as one word comes before the name in pieces; after that, the most searched.
      if (!brand || words.length < brand.words) brand = { row, words: words.length }
      continue
    }
    if (namesBusiness(words, names)) continue
    if (row.intent === 'navigational') continue
    if (!words.some(meaningful)) continue
    if (names.some(name => name.includes(joined)) && !onPage(words, on)) continue
    candidates.push(row)
  }
  return { candidates, brand: brand?.row ?? null }
}

/**
 * The pick without AI, for when the model cannot answer: the most searched keywords whose words are all in the
 * homepage's title, description, keywords tag, menu labels or headings. Each one a different thing.
 */
export function rulePick(candidates: QuickKeyword[], page: QuickKeywordPage, count = QUICK_RANK_COUNT): QuickKeyword[] {
  const on = pageWords(page, brandNames(page.host, page.title))
  const picked: QuickKeyword[] = []
  const seen = new Set<string>()
  for (const row of [...candidates].sort(byVolume)) {
    if (picked.length >= count) break
    const words = wordsOf(row.keyword)
    if (!words.some(meaningful) || !onPage(words, on) || seen.has(thing(row.keyword))) continue
    seen.add(thing(row.keyword))
    picked.push(row)
  }
  return picked
}

/**
 * The keywords behind the numbers the AI model answered with. `listed` is the numbered list it was given (1 is the
 * first). A number that is not on the list and a repeat are left out. Of two spellings of one thing ("baby bottle"
 * and "baby bottles") the more searched is kept, in the place of the first.
 */
export function pickedKeywords(listed: QuickKeyword[], numbers: number[], count = QUICK_RANK_COUNT): QuickKeyword[] {
  const picked: QuickKeyword[] = []
  const place = new Map<string, number>()
  for (const n of numbers) {
    const row = Number.isInteger(n) ? listed[n - 1] : undefined
    if (!row) continue
    const at = place.get(thing(row.keyword))
    if (at !== undefined) {
      if ((row.volume ?? -1) > (picked[at]!.volume ?? -1)) picked[at] = row
      continue
    }
    if (picked.length >= count) continue
    place.set(thing(row.keyword), picked.length)
    picked.push(row)
  }
  return picked
}

/** What the page shows for the picked keywords, most searched first. `own` marks the business's own name. */
export function quickRanks(rows: QuickKeyword[], own = false): QuickRank[] {
  return [...rows].sort(byVolume).flatMap(row => (row.rank == null || row.rank < 1 ? [] : [{
    keyword: row.keyword,
    rank: row.rank,
    // Google shows ten results a page: positions 1 to 10 are page 1.
    page: Math.max(1, Math.ceil(row.rank / 10)),
    volume: row.volume,
    ...(own ? { own: true } : {})
  }]))
}
