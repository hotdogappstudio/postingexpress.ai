import { parse } from 'node-html-parser'
import type { ArticleScore, ScoreCheck, ScoreGroup, ScoreStatus } from '../types/content'
import { articleText, isCjkText, lengthTargets, wordCount } from './articleText'
import { fillPhrase, phrase, type PhraseValues } from './phrases'

/**
 * Our own SEO and GEO score for one article, from 0 to 100. It is rule-based, so it is instant, free and the same on the
 * server and in the browser (the article page recalculates it while someone edits). It is not a Google metric: it checks
 * the things that help an article get found by Google and quoted by AI assistants.
 *
 * `say` puts the labels and tips into words. Left out, they are in English (the server only uses the number). The
 * article page hands over tx(), so they are in the reader's language. That is why each one is a whole sentence, with
 * a {name} where a number or the keyword goes. `tag` is the language numbers are written in ("1,800" in English).
 */

export interface ScoreInput {
  title: string
  metaDescription: string
  slug: string
  html: string
  /** The main keyword first, then the others. */
  keywords: string[]
  imageUrl: string | null
  imageAlt: string
  /** The website's host, to tell internal links from outside ones. */
  host: string
}

const norm = (s: string) => s.toLowerCase().replace(/[\s\-_·,，、。.]+/g, '')
const parts = (kw: string) => kw.toLowerCase().split(/\s+/).map(p => p.replace(/[^\p{L}\p{N}]/gu, '')).filter(Boolean)

/** The keyword is in the text: the whole phrase, or at least three quarters of its words. Works for Chinese phrases split by spaces. */
export function hasKeyword(text: string, kw: string): boolean {
  if (!kw.trim()) return false
  const t = norm(text)
  if (t.includes(norm(kw))) return true
  const p = parts(kw)
  if (p.length < 2) return false
  return p.filter(w => t.includes(w)).length / p.length >= 0.75
}

const isLatin = (s: string) => /^[\x00-\x7f]*$/.test(s)
const round = (n: number) => Math.round(n * 10) / 10
const scale = (v: number, from: number, to: number, max: number) => v <= from ? 0 : v >= to ? max : round(max * (v - from) / (to - from))

function statusOf(points: number, max: number): ScoreStatus {
  const r = max ? points / max : 1
  return r >= 0.85 ? 'great' : r >= 0.55 ? 'good' : 'poor'
}

function group(id: ScoreGroup['id'], label: string, value: string, checks: ScoreCheck[]): ScoreGroup {
  const points = round(checks.reduce((s, c) => s + c.points, 0))
  const max = checks.reduce((s, c) => s + c.max, 0)
  return { id, label, points, max, status: statusOf(points, max), value, checks }
}

const check = (id: string, label: string, points: number, max: number, tip: string): ScoreCheck => ({ id, label, points: round(points), max, ok: points >= max - 0.05, tip })

const FAQ_HEADING = /faq|frequently asked|common questions|常見|常见|問答|问答|よくある|자주/i
const QUESTION = /[?？]\s*$/

export function scoreArticle(input: ScoreInput, say: (english: string, values?: PhraseValues) => string = fillPhrase, tag = 'en'): ArticleScore {
  const root = parse(input.html || '', { comment: false })
  const text = articleText(input.html)
  const cjk = isCjkText(text)
  const words = wordCount(text)
  const [main = '', ...others] = input.keywords.map(k => k.trim()).filter(Boolean)
  const hasMain = !!main

  const h2s = root.querySelectorAll('h2').map(h => h.text.trim())
  const h3s = root.querySelectorAll('h3').map(h => h.text.trim())
  const paragraphs = root.querySelectorAll('p').map(p => p.text.replace(/\s+/g, ' ').trim()).filter(Boolean)
  const lists = root.querySelectorAll('ul, ol').length
  const tables = root.querySelectorAll('table').length

  // ---- Keyword
  const intro = paragraphs.slice(0, 2).join(' ')
  const first100 = cjk ? intro.slice(0, 200) : intro.split(/\s+/).slice(0, 100).join(' ')
  const slugOk = !!input.slug && (isLatin(main) && main ? hasKeyword(input.slug.replace(/-/g, ' '), main) : true)
  const othersUsed = others.filter(k => hasKeyword(text, k)).length
  const keywordChecks = hasMain
    ? [
        check('kw-title', say(phrase('Keyword in the title')), hasKeyword(input.title, main) ? 4 : 0, 4, say(phrase('Put "{keyword}" in the title.'), { keyword: main })),
        check('kw-intro', say(phrase('Keyword in the first paragraph')), hasKeyword(first100, main) ? 4 : 0, 4, say(phrase('Mention "{keyword}" in the opening paragraph.'), { keyword: main })),
        check('kw-h2', say(phrase('Keyword in a heading')), h2s.some(h => hasKeyword(h, main)) ? 3 : 0, 3, say(phrase('Use "{keyword}" in at least one h2 heading.'), { keyword: main })),
        check('kw-slug', say(phrase('Keyword in the URL')), slugOk ? 2 : 0, 2, say(phrase('Use the keyword, in English letters, in the URL slug.'))),
        check('kw-meta', say(phrase('Keyword in the description')), hasKeyword(input.metaDescription, main) ? 4 : 0, 4, say(phrase('Mention "{keyword}" in the meta description.'), { keyword: main })),
        check('kw-more', say(phrase('Other keywords used')), others.length ? 3 * othersUsed / others.length : 3, 3, say(phrase('Work the other picked keywords into the text.')))
      ]
    : [check('kw-none', say(phrase('A main keyword is picked')), 0, 20, say(phrase('Pick a main keyword for this article so we can check it.')))]
  // The keyword itself is the customer's own words: shown as typed.
  const keyword = group('keyword', say(phrase('Keyword')), hasMain ? main : say(phrase('None picked')), keywordChecks)

  // ---- Word count
  const t = lengthTargets(cjk)
  const wcPoints = words > t.max ? 12 : scale(words, t.min * 0.4, t.ideal, 15)
  const wordsGroup = group('words', say(phrase('Word count')), words.toLocaleString(tag), [
    check('wc', words > t.max ? say(phrase('A little long')) : say(phrase('Enough text to cover the topic')), wcPoints, 15,
      words > t.max
        ? say(phrase('Over {max} is hard to read. Trim repeated parts.'), { max: t.max.toLocaleString(tag) })
        : cjk
          ? say(phrase('Aim for {ideal}+ characters; this has {count}.'), { ideal: t.ideal.toLocaleString(tag), count: words.toLocaleString(tag) })
          : say(phrase('Aim for {ideal}+ words; this has {count}.'), { ideal: t.ideal.toLocaleString(tag), count: words.toLocaleString(tag) }))
  ])

  // ---- Readability
  const sentences = text.split(cjk ? /[。！？!?]+/ : /[.!?]+\s/).map(s => s.trim()).filter(Boolean)
  const perSentence = sentences.length ? words / sentences.length : 0
  const sentenceMax = cjk ? 55 : 24
  const paraAvg = paragraphs.length ? paragraphs.reduce((s, p) => s + wordCount(p), 0) / paragraphs.length : 0
  const paraMax = cjk ? 260 : 100
  const readability = group('readability', say(phrase('Readability')), perSentence ? say(phrase('{count} per sentence'), { count: Math.round(perSentence) }) : '-', [
    check('sentence', say(phrase('Short sentences')), !perSentence ? 0 : perSentence <= sentenceMax ? 4 : scale(sentenceMax * 1.6 - perSentence, 0, sentenceMax * 0.6, 4), 4, say(phrase('Split long sentences in two.'))),
    check('paragraph', say(phrase('Short paragraphs')), !paraAvg ? 0 : paraAvg <= paraMax ? 3 : scale(paraMax * 1.8 - paraAvg, 0, paraMax * 0.8, 3), 3, say(phrase('Keep paragraphs to two or three sentences.'))),
    check('list', say(phrase('Lists or a table')), lists + tables >= 2 ? 3 : lists + tables === 1 ? 1.5 : 0, 3, say(phrase('Add a bullet list or a comparison table.')))
  ])

  // ---- Headings
  const perH2 = h2s.length ? words / h2s.length : Infinity
  const headings = group('headings', say(phrase('Headings')), `${h2s.length + h3s.length}`, [
    check('h2', say(phrase('Enough main headings (h2)')), h2s.length >= 5 ? 5 : h2s.length >= 3 ? 3 : h2s.length >= 1 ? 1 : 0, 5, say(phrase('Break the article into at least five sections with h2 headings.'))),
    check('h3', say(phrase('Sub-headings (h3)')), h3s.length >= 3 ? 2 : h3s.length >= 1 ? 1 : 0, 2, say(phrase('Use h3 sub-headings inside longer sections.'))),
    check('h-density', say(phrase('A heading every few paragraphs')), perH2 <= (cjk ? 600 : 400) ? 3 : perH2 <= (cjk ? 900 : 600) ? 1.5 : 0, 3, say(phrase('Add a heading at least every 300-400 words.')))
  ])

  // ---- Meta description
  const metaLen = input.metaDescription.trim().length
  const [metaLow, metaHigh] = cjk ? [60, 160] : [120, 160]
  const meta = group('meta', say(phrase('Meta description')), say(phrase('{count} chars'), { count: metaLen }), [
    check('meta-set', say(phrase('Has a description')), metaLen ? 4 : 0, 4, say(phrase('Write a meta description.'))),
    check('meta-len', say(phrase('{low}-{high} characters'), { low: metaLow, high: metaHigh }), metaLen >= metaLow && metaLen <= metaHigh ? 4 : metaLen && metaLen < metaLow ? 2 : metaLen ? 2 : 0, 4,
      metaLen > metaHigh ? say(phrase('Shorten it to {count} characters or fewer.'), { count: metaHigh }) : say(phrase('Make it at least {count} characters.'), { count: metaLow }))
  ])

  // ---- Title
  const titleLen = input.title.trim().length
  const [titleLow, titleHigh] = cjk || !isLatin(input.title) ? [12, 40] : [30, 65]
  const titleGroup = group('title', say(phrase('Title')), say(phrase('{count} chars'), { count: titleLen }), [
    check('title-len', say(phrase('{low}-{high} characters'), { low: titleLow, high: titleHigh }), titleLen >= titleLow && titleLen <= titleHigh ? 5 : titleLen ? 2.5 : 0, 5, titleLen > titleHigh ? say(phrase('Shorten the title to {count} characters or fewer.'), { count: titleHigh }) : say(phrase('Make the title at least {count} characters.'), { count: titleLow }))
  ])

  // ---- Featured image
  const file = (input.imageUrl ?? '').split('?')[0]!.split('/').pop() ?? ''
  const fileBase = file.replace(/\.[a-z0-9]+$/i, '')
  const friendly = /[a-z]{3,}/i.test(fileBase) && !/^[0-9a-f-]{20,}$/i.test(fileBase) && !/\d{10,}/.test(fileBase)
  const imageGroup = group('image', say(phrase('Featured image')), input.imageUrl ? say(phrase('Yes')) : say(phrase('No')), [
    check('img', say(phrase('Has a featured image')), input.imageUrl ? 5 : 0, 5, say(phrase('Add a featured image.'))),
    check('img-alt', say(phrase('Has alt text')), input.imageUrl && input.imageAlt.trim() ? 3 : 0, 3, say(phrase('Describe the image in the alt text.'))),
    check('img-alt-kw', say(phrase('Alt text has the keyword')), input.imageUrl && hasMain && hasKeyword(input.imageAlt, main) ? 2 : 0, 2, say(phrase('Mention the keyword in the alt text.'))),
    check('img-file', say(phrase('Readable file name')), input.imageUrl && friendly ? 2 : 0, 2, say(phrase('Name the picture file after the article, in English letters.')))
  ])

  // ---- Links
  const hostRoot = input.host.replace(/^www\./, '')
  const anchors = root.querySelectorAll('a').map(a => a.getAttribute('href') ?? '').filter(h => /^(https?:\/\/|\/)/i.test(h))
  const internal = anchors.filter(h => h.startsWith('/') || (hostRoot && new URL(h).hostname.replace(/^www\./, '') === hostRoot)).length
  const external = anchors.length - internal
  const links = group('links', say(phrase('Links')), `${anchors.length}`, [
    check('internal', say(phrase('Links to your own pages')), internal >= 3 ? 6 : internal === 2 ? 5 : internal === 1 ? 3 : 0, 6, say(phrase('Link to three of your own pages or products.'))),
    check('external', say(phrase('A trusted outside source')), external >= 1 ? 2 : 0, 2, say(phrase('Link to one trusted outside source, such as an official guide.')))
  ])

  // ---- GEO: easy for AI assistants to quote
  const firstBlock = paragraphs[0] ?? ''
  const firstLen = wordCount(firstBlock)
  const [answerLow, answerHigh] = cjk ? [30, 220] : [20, 90]
  const faqQuestions = h3s.filter(h => QUESTION.test(h)).length
  const hasFaq = h2s.some(h => FAQ_HEADING.test(h)) && (faqQuestions >= 3 || h3s.length >= 3)
  const numbers = (text.match(/\d+(\.\d+)?/g) ?? []).length
  const geo = group('geo', say(phrase('Ready for AI answers')), hasFaq ? say(phrase('FAQ')) : faqQuestions > 0 ? say(phrase('FAQ needs 3+ questions')) : say(phrase('No FAQ')), [
    check('faq', say(phrase('FAQ with 3+ questions')), hasFaq ? 4 : faqQuestions >= 3 ? 3 : 0, 4, say(phrase('End with an FAQ section with 3-5 questions as h3 headings.'))),
    check('answer', say(phrase('Direct answer first')), firstLen >= answerLow && firstLen <= answerHigh ? 4 : firstLen ? 2 : 0, 4, say(phrase('Open with a two or three sentence answer to the topic.'))),
    check('table', say(phrase('A comparison table')), tables ? 2 : 0, 2, say(phrase('Add a table that compares options.'))),
    check('facts', say(phrase('Specific numbers')), numbers >= 8 ? 2 : numbers >= 3 ? 1 : 0, 2, say(phrase('Add specific figures, sizes or steps (only true ones).')))
  ])

  const groups = [keyword, wordsGroup, readability, headings, meta, titleGroup, imageGroup, links, geo]
  const total = groups.reduce((s, g) => s + g.points, 0)
  const score = Math.max(0, Math.min(100, Math.round(total)))
  const summary = score >= 90 ? say(phrase('Excellent. This is ready to publish.')) : score >= 75 ? say(phrase('Good foundation. A few improvements.')) : score >= 55 ? say(phrase('Needs work. Follow the tips below.')) : say(phrase('Weak. Fix the red items first.'))
  return { score, summary, groups, wordCount: words }
}
