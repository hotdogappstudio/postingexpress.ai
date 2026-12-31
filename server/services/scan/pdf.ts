/**
 * Builds a branded PDF of a finished scan report for the customer to download.
 * Layout: logo + domain header, scan type and date, then the same five parts in the same order as the report
 * page (REPORT_PARTS): the facts, the three levels of what to do, and the reference. Footer on every page.
 *
 * The page hides the code fixes of Level 2 until the reader has typed a word under a warning. A PDF cannot ask,
 * and it is what gets sent to a web developer, so it prints the code with the same warning right above it.
 */
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import PDFDocument from 'pdfkit'
import type { ScanMention, ScanPageSummary, ScanReport, ScanView } from '../../../shared/types/scan'
import type { FixWhere } from '../../../shared/utils/analysisSchema'
import {
  blockedFixes, buildFixPack, CODE_WARNING, FIX_GROUPS, guidePlatformName, fixLevel, isTopFix, minutesOf, minutesText,
  PASTE_STEPS, sitePlatform, stepsTitle, UNDO_STEPS, undoTitle, type FixItem, type FixLevel, type GuidePlatform
} from '../../../shared/utils/fixPack'
import { phrase, type Say } from '../../../shared/utils/phrases'
import { COMPANY } from '../../../shared/utils/company'
import { INTERNAL_LINKS_HELP, internalLinksExample, partTitle, REPORT_PARTS, type ReportPartId } from '../../../shared/utils/reportSections'
import { AI_READINESS_NOTE, aiMeasured, geoLabel } from '../../../shared/utils/aiScore'
import { checkWeight, scoreRules } from '../../../shared/utils/criteria'
import { builderBlockedBots } from '../../../shared/utils/aiPlatforms'
import { RAG_WORDS } from '../../../shared/utils/plans'
import { visibleCount } from '../../../shared/utils/lock'
import { RAG_ISSUES, RAG_ISSUE_LABEL, RAG_REASON_LABEL, RAG_VERDICT_LABEL } from '../../../shared/utils/rag'
import type { UiLanguageCode } from '../../../shared/utils/uiLanguages'
import { registerPdfFonts, type PdfFontPair } from './pdfFonts'

const MARGIN = 48
const PAGE_W = 612
const PAGE_H = 792
const CONTENT_W = PAGE_W - MARGIN * 2
const FOOTER_Y = PAGE_H - 36
const BODY_BOTTOM = FOOTER_Y - 16
/** The bar above each part's heading: the colours of the parts on the report page. */
const PART_COLOR: Record<ReportPartId, string> = { facts: '#18181b', level1: '#059669', level2: '#f59e0b', level3: '#6c47ff', reference: '#a1a1aa' }

/**
 * Signs that some of the PDF's fonts cannot draw, and what is printed in their place. Helvetica has no arrow: the
 * lines of "Internal links to add" ("/ → /pricing") printed it as "!’". The fonts for Thai and Vietnamese have none
 * either, and some have no long dash. A font that can draw a sign keeps it (see initFonts).
 */
const PLAIN_SIGNS: [sign: string, plain: string][] = [['→', '->'], ['←', '<-'], ['—', '-'], ['–', '-'], ['“', '"'], ['”', '"'], ['‘', '\''], ['’', '\'']]

type PdfOpts = {
  say: Say
  /** BCP 47 tag for dates and numbers (e.g. zh-TW). */
  locale: string
  /**
   * Dashboard language of the reader downloading the PDF. Used to pick a Noto font so Chinese /
   * Japanese / Korean / Thai / Vietnamese labels are readable (Helvetica cannot draw them).
   */
  language?: UiLanguageCode
  /** The tool someone chose for the website (sites.guide_platform). Left out, the steps follow what the scan found. */
  platform?: GuidePlatform | null
  /** Leave false in tests so text stays readable in the PDF bytes. Default true. */
  compress?: boolean
}

/** Safe download name: PostingExpress-{domain}-{level}-{yyyy-mm-dd}.pdf */
export function scanPdfFilename(scan: ScanView): string {
  const day = (scan.finishedAt ?? scan.createdAt).slice(0, 10)
  const host = scan.domain.replace(/[^A-Za-z0-9._-]/g, '_')
  const level = scan.level === 'lite' ? 'quick' : scan.level
  return `PostingExpress-${host}-${level}-${day}.pdf`
}

function levelTitle(scan: ScanView, say: Say): string {
  if (scan.level === 'lite') return say(phrase('Quick refresh'))
  if (scan.level === 'trial' && scan.locked) return say(phrase('Free-trial analysis'))
  return say(phrase('Full analysis'))
}

function fmtDate(iso: string, locale: string): string {
  return new Date(iso).toLocaleString(locale, { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
}

function fmtNum(n: number | null | undefined, locale: string): string {
  if (n == null) return '–'
  return n.toLocaleString(locale)
}

function sec(ms: number | null | undefined): string {
  if (ms == null) return '–'
  return `${(ms / 1000).toFixed(1)}s`
}

function checkStatus(status: string, say: Say): string {
  if (status === 'good') return say(phrase('Good'))
  if (status === 'fair') return say(phrase('Needs work'))
  return say(phrase('Fix first'))
}

function impactLabel(v: string, say: Say): string {
  if (v === 'high') return say(phrase('high impact'))
  if (v === 'medium') return say(phrase('medium impact'))
  if (v === 'low') return say(phrase('low impact'))
  return `${v} impact`
}

function effortLabel(v: string, say: Say): string {
  if (v === 'easy') return say(phrase('easy'))
  if (v === 'medium') return say(phrase('medium'))
  if (v === 'hard') return say(phrase('hard'))
  return v
}

function severityLabel(v: string, say: Say): string {
  if (v === 'high') return say(phrase('high'))
  if (v === 'medium') return say(phrase('medium'))
  if (v === 'low') return say(phrase('low'))
  return v
}

function intentLabel(v: string, say: Say): string {
  const map: Record<string, string> = {
    informational: say(phrase('informational')),
    commercial: say(phrase('commercial')),
    transactional: say(phrase('transactional')),
    navigational: say(phrase('navigational')),
    local: say(phrase('local'))
  }
  return map[v] ?? v
}

function mentionText(m: ScanMention, say: Say): string {
  if (!m.mentioned) return say(phrase('Not mentioned'))
  const parts = [
    m.position ? say(phrase('Mentioned at #{position}'), { position: m.position }) : say(phrase('Mentioned')),
    m.sentiment === 'positive' ? say(phrase('positive')) : m.sentiment === 'neutral' ? say(phrase('neutral')) : m.sentiment === 'negative' ? say(phrase('negative')) : '',
    m.cited ? say(phrase('your site cited')) : ''
  ]
  return parts.filter(Boolean).join(', ')
}

/** Prefer the small favicon for PDF size; fall back to the full brand mark. */
function logoPath(): string | null {
  const favicon = join(process.cwd(), 'public', 'favicon.png')
  if (existsSync(favicon)) return favicon
  const full = join(process.cwd(), 'public', COMPANY.logo.path.replace(/^\//, ''))
  return existsSync(full) ? full : null
}

class ReportPdf {
  doc: PDFKit.PDFDocument
  say: Say
  locale: string
  footer: string
  fonts: PdfFontPair
  /**
   * A free-trial report. The server swapped the hidden half of every list for filler text and made-up numbers
   * (server/services/scan/lock.ts). The report page blurs them. A PDF cannot blur, so it leaves them out and says
   * so in one line (see shown and leftOut). Set by buildScanPdf.
   */
  locked = false

  constructor(opts: PdfOpts, fonts: PdfFontPair) {
    this.say = opts.say
    this.locale = opts.locale
    this.fonts = fonts
    this.footer = opts.say(phrase('This report is generated by PostingExpress.ai'))
    this.doc = new PDFDocument({
      size: 'LETTER',
      margin: MARGIN,
      bufferPages: true,
      autoFirstPage: true,
      compress: opts.compress !== false,
      info: { Title: 'PostingExpress.ai report', Author: COMPANY.name }
    })
  }

  /** Registers Noto (when needed) after the PDFDocument exists. */
  async initFonts(language: UiLanguageCode | null | undefined) {
    this.fonts = await registerPdfFonts(this.doc, language)
    // Which of PLAIN_SIGNS this font cannot draw. Helvetica draws all but the arrows; a font we carry is asked.
    this.doc.font(this.fonts.regular)
    const face = (this.doc as unknown as { _font?: { font?: { hasGlyphForCodePoint?: (code: number) => boolean } } })._font?.font
    const own = this.fonts.regular !== 'Helvetica' && typeof face?.hasGlyphForCodePoint === 'function'
    const draws = (text: string) => [...text].every(c => own ? face!.hasGlyphForCodePoint!(c.codePointAt(0)!) : !'→←'.includes(c))
    const swaps = PLAIN_SIGNS.filter(([sign, plain]) => !draws(sign) && (!own || draws(plain)))
    if (!swaps.length) return
    const write = this.doc.text.bind(this.doc) as (...args: unknown[]) => PDFKit.PDFDocument
    this.doc.text = ((first: unknown, ...rest: unknown[]) => write(
      typeof first === 'string' ? swaps.reduce((text, [sign, plain]) => text.split(sign).join(plain), first) : first, ...rest
    )) as PDFKit.PDFDocument['text']
  }

  font(bold = false) {
    return bold ? this.fonts.bold : this.fonts.regular
  }

  y(): number {
    return this.doc.y
  }

  ensure(space = 48) {
    if (this.y() + space > BODY_BOTTOM) this.doc.addPage()
  }

  heading(text: string) {
    this.ensure(36)
    this.doc.moveDown(0.6)
    this.doc.font(this.font(true)).fontSize(14).fillColor('#111827').text(text, MARGIN, this.y(), { width: CONTENT_W })
    this.doc.moveDown(0.25)
    this.doc.strokeColor('#e5e7eb').lineWidth(0.5).moveTo(MARGIN, this.y()).lineTo(MARGIN + CONTENT_W, this.y()).stroke()
    this.doc.moveDown(0.4)
  }

  subheading(text: string) {
    this.ensure(28)
    // Uppercase breaks CJK and Thai; keep the label as translated.
    this.doc.font(this.font(true)).fontSize(10).fillColor('#6b7280').text(text, { width: CONTENT_W })
    this.doc.moveDown(0.2)
  }

  body(text: string, opts: { bold?: boolean; color?: string; size?: number } = {}) {
    if (!text) return
    this.ensure(20)
    this.doc.font(this.font(!!opts.bold)).fontSize(opts.size ?? 9.5).fillColor(opts.color ?? '#1f2937')
    this.doc.text(text, { width: CONTENT_W, lineGap: 1.5 })
    this.doc.moveDown(0.25)
  }

  bullet(text: string) {
    if (!text) return
    this.ensure(18)
    this.doc.font(this.font()).fontSize(9.5).fillColor('#1f2937')
    this.doc.text(`•  ${text}`, { width: CONTENT_W, lineGap: 1.5 })
    this.doc.moveDown(0.15)
  }

  /**
   * The items of a list that are real. In a free-trial report that is the first `visibleCount` of them, the rule
   * the lock itself uses: everything after them is filler. For the groups of numbers the lock counts by place (the
   * five AI numbers, the four backlink numbers, the six site settings), hand over the whole group in the order of
   * the report page. Any other report: the whole list.
   */
  shown<T>(list: readonly T[]): T[] {
    return this.locked ? list.slice(0, visibleCount(list.length)) : [...list]
  }

  /** One grey line under a list a free-trial report keeps part of back: how many items were left out. */
  leftOut(count: number) {
    if (count > 0) this.body(this.say(phrase('{count} more in the full report, after your first payment.'), { count }), { color: '#6b7280', size: 9 })
  }

  /** A list of lines, each with a dot. Without the lines a free-trial report keeps back, which are counted under it. */
  bullets(list: readonly string[]) {
    const real = this.shown(list)
    for (const text of real) this.bullet(text)
    this.leftOut(list.length - real.length)
  }

  /** The same for a group of numbers, each with its name in front. */
  numbers(list: readonly [label: string, value: string][]) {
    const real = this.shown(list)
    for (const [label, value] of real) this.kv(label, value)
    this.leftOut(list.length - real.length)
  }

  /** The heading of one of the report's five parts (REPORT_PARTS), with its one line of explanation. */
  part(id: ReportPartId, platform?: string | null) {
    this.ensure(90)
    this.doc.moveDown(1)
    const top = this.y()
    this.doc.rect(MARGIN, top, CONTENT_W, 3).fill(PART_COLOR[id])
    this.doc.font(this.font(true)).fontSize(16).fillColor('#111827').text(partTitle(id, platform, this.say), MARGIN, top + 10, { width: CONTENT_W })
    this.doc.font(this.font()).fontSize(9).fillColor('#6b7280').text(this.say(REPORT_PARTS.find(p => p.id === id)!.blurb), { width: CONTENT_W })
    this.doc.moveDown(0.2)
  }

  /** Text to paste, set apart from the words around it. In the body font: what is pasted can be in any language. */
  code(text: string) {
    this.doc.font(this.font()).fontSize(8).fillColor('#111827')
    for (const line of text.split('\n')) {
      this.ensure(12)
      this.doc.text(line || ' ', MARGIN + 10, this.y(), { width: CONTENT_W - 10, lineGap: 1 })
    }
    this.doc.x = MARGIN
    this.doc.moveDown(0.3)
  }

  /** Numbered steps: the clicks to get somewhere. */
  steps(list: string[]) {
    this.doc.font(this.font()).fontSize(8.5).fillColor('#374151')
    list.forEach((step, i) => {
      this.ensure(14)
      this.doc.text(`${i + 1}. ${this.say(step)}`, MARGIN + 10, this.y(), { width: CONTENT_W - 10, lineGap: 1.5 })
    })
    this.doc.x = MARGIN
    this.doc.moveDown(0.3)
  }

  kv(label: string, value: string) {
    this.ensure(16)
    const name = label.replace(/:\s*$/, '')
    this.doc.font(this.font(true)).fontSize(9).fillColor('#6b7280').text(`${name}: `, { continued: true })
    this.doc.font(this.font()).fillColor('#1f2937').text(value, { width: CONTENT_W })
  }

  writeCover(scan: ScanView) {
    const logo = logoPath()
    if (logo) {
      try {
        this.doc.image(logo, MARGIN, MARGIN - 4, { width: 36, height: 36 })
      } catch { /* logo optional */ }
    }
    this.doc.font(this.font(true)).fontSize(11).fillColor('#6c47ff')
    this.doc.text(COMPANY.name, MARGIN + (logo ? 44 : 0), MARGIN + 8, { width: 200 })

    const title = levelTitle(scan, this.say)
    const date = fmtDate(scan.finishedAt ?? scan.createdAt, this.locale)
    this.doc.font(this.font(true)).fontSize(18).fillColor('#111827')
    this.doc.text(title, MARGIN, MARGIN + 52, { width: CONTENT_W, align: 'center' })
    this.doc.font(this.font()).fontSize(12).fillColor('#374151')
    this.doc.text(scan.domain, { width: CONTENT_W, align: 'center' })
    this.doc.font(this.font()).fontSize(10).fillColor('#6b7280')
    this.doc.text(`${this.say(phrase('Scan date'))}: ${date}`, { width: CONTENT_W, align: 'center' })
    this.doc.moveDown(0.8)

    if (scan.locked) {
      // Not the sentence of the report page, which says the rest is blurred: a PDF has no blur.
      this.body(this.say(phrase('About 50% of every section is readable and the rest is left out of this PDF. The full report opens with your first payment: when your free trial ends, or sooner if you pay now.')), { color: '#5b21b6' })
    }
  }

  writeScores(scan: ScanView, r: ScanReport) {
    if (!scan.scores) return
    this.heading(this.say(phrase('Website health')))
    this.kv(this.say(phrase('Google (SEO)')), `${scan.scores.seo}/100`)
    this.kv(this.say(geoLabel(scan)), `${scan.scores.geo}/100`)
    if (!aiMeasured(scan)) this.body(this.say(AI_READINESS_NOTE), { color: '#6b7280', size: 8.5 })
    this.body(`${this.say(phrase('{count} pages read'), { count: scan.scores.pagesCrawled })} · ${this.say(phrase('{count} points to gain'), { count: scan.scores.issues })} · ${this.say(phrase('market {country} ({language})'), { country: r.facts.market.country, language: r.facts.market.language })}`)
    if (r.analysis.summary) this.body(r.analysis.summary)
    for (const n of r.notices) this.body(this.say(n), { color: '#92400e' })
  }

  writeChecks(scan: ScanView, r: ScanReport) {
    // A check that counts less than the others says so, on reports scored by the rules that weigh it (see SCORE_RULES).
    const weighed = scoreRules(scan.scores) >= 2
    this.heading(this.say(phrase('Google (SEO) and AI (GEO) checks')))
    for (const [title, items] of [
      [this.say(phrase('Google (SEO) checks')), r.checks.seo] as const,
      [this.say(phrase('AI (GEO) checks')), r.checks.geo] as const
    ]) {
      this.subheading(title)
      // Free trial: the checks after the first half are filler with a made-up score of 5/10.
      const real = this.shown(items)
      for (const c of real) {
        const score = c.unmeasured ? this.say(phrase('Not measured')) : `${c.score}/10 · ${checkStatus(c.status, this.say)}`
        this.body(`${this.say(c.name)} — ${score}`, { bold: true, size: 9 })
        if (c.detail) this.body(c.detail, { color: '#4b5563', size: 8.5 })
        if (weighed && !c.unmeasured && checkWeight(c.id) < 1) this.body(this.say(phrase('Counts half towards your score.')), { color: '#6b7280', size: 8 })
      }
      this.leftOut(items.length - real.length)
    }
  }

  writeAi(scan: ScanView, r: ScanReport) {
    this.heading(this.say(phrase('AI visibility & share of voice')))
    const v = r.visibility
    if (!v) {
      if (scan.locked) this.body(this.say(phrase('The full report opens with your first payment: when your free trial ends, or sooner if you pay now.')), { color: '#5b21b6' })
      else this.body(this.say(phrase('AI not asked this scan')), { color: '#6b7280' })
    } else {
      // The five numbers in the order of the report page, which is the order the lock counts them in (lockVisibility):
      // a free-trial report carries made-up ones for the last of them. Keep all five here, in this order.
      this.numbers([
        [this.say(phrase('Mentioned in')), `${v.mentionRate}%`],
        [this.say(phrase('Share of voice')), `${v.shareOfVoice}%`],
        [this.say(phrase('Cited (linked)')), `${v.citationRate}%`],
        [this.say(phrase('AI impressions')), `${v.appearances} ${this.say(phrase('of {total} answers'), { total: v.totalAnswers })}`],
        [this.say(phrase('Sentiment')), `${v.sentiment.positive}/${v.sentiment.neutral}/${v.sentiment.negative} (${this.say(phrase('positive / neutral / negative'))})`]
      ])

      this.subheading(this.say(phrase('By assistant')))
      const engines = this.shown(v.engines)
      for (const e of engines) {
        this.body(`${e.name}: ${this.say(phrase('Mentions'))} ${e.mentionRate}% · ${this.say(phrase('Cited'))} ${e.citationRate}% · ${this.say(phrase('Avg. position'))} ${e.avgPosition ?? '–'}`, { size: 9 })
      }
      this.leftOut(v.engines.length - engines.length)
      for (const name of r.lockedEngines) {
        this.body(`${name}: ${this.say(phrase('with a bigger plan'))}`, { color: '#6b7280', size: 9 })
      }

      this.subheading(v.competitors.some(c => c.chosen) ? this.say(phrase('Your competitors, and who else AI recommends')) : this.say(phrase('Competitors AI recommends instead')))
      if (!v.competitors.length) this.body(this.say(phrase('None named.')), { color: '#6b7280' })
      else this.bullets(v.competitors.map(c => `${c.name} ×${c.mentions}${c.chosen ? ` (${this.say(phrase('brand'))})` : ''}`))

      this.subheading(this.say(phrase('Questions we asked')))
      const questions = this.shown(v.questions)
      for (const q of questions) {
        this.body(`${q.mentionRate}% — ${q.text}${q.branded ? ` [${this.say(phrase('brand'))}]` : ''}`, { size: 9 })
      }
      this.leftOut(v.questions.length - questions.length)
      if (r.lockedQuestions) {
        this.body(this.say(phrase('{count} more questions with a bigger plan'), { count: r.lockedQuestions }), { color: '#6b7280', size: 9 })
      }
    }

    const geo = r.analysis.geo
    if (geo?.visibility) this.body(geo.visibility.summary)

    const mentions = scan.mentions
    if (mentions?.length) {
      this.subheading(this.say(phrase('Citation tracking: every answer ({count})'), { count: mentions.length }))
      // A free-trial report carries filler in place of the answers it keeps back: they are left out and counted below.
      const real = mentions.filter(m => !m.locked)
      // Cap to keep the PDF reasonable
      for (const m of real.slice(0, 80)) {
        const engine = v?.engines.find(e => e.id === m.engine)?.name ?? m.engine
        this.body(`${engine} · ${this.say(phrase('run {number}'), { number: m.run })} · ${m.question}`, { size: 8, bold: true })
        this.body(mentionText(m, this.say), { size: 8, color: '#4b5563' })
        if (m.citedUrls.length) this.body(this.say(phrase('Sources: {list}'), { list: m.citedUrls.slice(0, 4).join(' · ') }), { size: 8, color: '#6b7280' })
      }
      if (real.length > 80) this.body(this.say(phrase('{count} more in the online report'), { count: real.length - 80 }), { color: '#6b7280', size: 8 })
      this.leftOut(mentions.length - real.length)
    }
  }

  /**
   * How AI reads the landing pages (see rag.ts), in the same words as the report page (shared/utils/rag.ts).
   * What we found is here, with the facts. The passages to rewrite are in Level 1 (see writeRewrites).
   */
  writeRag(r: ScanReport) {
    const rag = r.rag
    if (!rag) return
    this.heading(this.say(phrase('How AI reads your landing pages')))
    this.body(this.say(phrase('An AI assistant does not quote a whole page. It cuts the page into passages and uses the few that answer the question by themselves.')), { color: '#6b7280', size: 8.5 })
    this.kv(this.say(phrase('Passage rating')), `${rag.rating}/100`)
    this.body(this.say(phrase('This rating stands by itself: it is not part of your SEO or GEO score.')), { color: '#6b7280', size: 8.5 })

    // Free trial: the pages after the first half are filler with a made-up rating and made-up counts.
    const pages = this.shown(rag.pages)
    for (const p of pages) {
      this.ensure(40)
      this.body(`${p.path} — ${p.rating}/100 · ${this.say(RAG_REASON_LABEL[p.reason])}`, { bold: true, size: 9.5 })
      this.body(p.passages === 1
        ? this.say(phrase('{words} words of text in 1 passage'), { words: fmtNum(p.words, this.locale) })
        : this.say(phrase('{words} words of text in {passages} passages'), { words: fmtNum(p.words, this.locale), passages: p.passages }), { color: '#6b7280', size: 8.5 })
      if (p.words < RAG_WORDS.page) {
        this.body(this.say(phrase('AI crawlers found almost no text on this page. Most of them do not run JavaScript, so text that only appears after the page has loaded is invisible to them.')), { color: '#92400e', size: 8.5 })
      }
      const issues = RAG_ISSUES.filter(issue => p.issues[issue])
      for (const issue of issues) {
        this.bullet(this.say(phrase('{issue}: {count} of {total} passages'), { issue: this.say(RAG_ISSUE_LABEL[issue]), count: p.issues[issue]!, total: p.passages }))
      }
      if (!issues.length && p.passages) this.body(this.say(phrase('Every passage on this page can be quoted by itself.')), { color: '#047857', size: 8.5 })
    }
    this.leftOut(rag.pages.length - pages.length)

    // A free-trial report carries filler in place of the questions it keeps back: they are left out and counted below.
    const questions = rag.questions.filter(q => !q.locked)
    const kept = rag.questions.length - questions.length
    if (questions.length || kept) {
      this.subheading(this.say(phrase('Can your pages answer these questions?')))
      this.body(this.say(phrase('The customer questions we asked the AI assistants, held against your passages.')), { color: '#6b7280', size: 8.5 })
      for (const q of questions) {
        this.ensure(32)
        this.body(`${this.say(RAG_VERDICT_LABEL[q.verdict])} · ${q.cited ? this.say(phrase('AI linked to you')) : this.say(phrase('AI did not link to you'))} — ${q.text}`, { bold: true, size: 9 })
        if (q.page) this.body(`${this.say(phrase('Best passage:'))} ${[q.page, q.heading].filter(Boolean).join(' · ')}`, { color: '#6b7280', size: 8.5 })
        if (q.reason) this.body(q.reason, { color: '#4b5563', size: 8.5 })
      }
      this.leftOut(kept)
    } else if (!rag.matched) {
      this.body(this.say(phrase('This scan did not compare your pages with customer questions, so this part shows the page checks only.')), { color: '#6b7280', size: 8.5 })
    }
  }

  writePerformance(r: ScanReport) {
    this.heading(this.say(phrase('Website performance')))
    this.body(this.say(phrase('Google PageSpeed test of your homepage.')), { color: '#6b7280', size: 8.5 })
    if (!r.performance.length) {
      this.body(this.say(phrase('Google\'s speed test couldn\'t test this site this time.')), { color: '#6b7280' })
    } else {
      // Free trial: the tests after the first half carry made-up numbers. Which test it is (phone or desktop) is real.
      const real = this.shown(r.performance).length
      for (const [i, p] of r.performance.entries()) {
        this.subheading(p.strategy === 'mobile' ? this.say(phrase('Phone')) : this.say(phrase('Desktop')))
        if (i >= real) {
          this.body(this.say(phrase('In the full report, after your first payment.')), { color: '#6b7280', size: 9 })
          continue
        }
        this.body(`${this.say(phrase('Speed'))} ${p.performance ?? '–'} · ${this.say(phrase('SEO'))} ${p.seo ?? '–'} · ${this.say(phrase('Access.'))} ${p.accessibility ?? '–'} · ${this.say(phrase('Best pr.'))} ${p.bestPractices ?? '–'}`, { size: 9 })
        this.body(`${this.say(phrase('Main content (LCP)'))}: ${sec(p.lcpMs)} · ${this.say(phrase('Layout shift (CLS)'))}: ${p.cls?.toFixed(2) ?? '–'} · ${this.say(phrase('Blocking (TBT)'))}: ${p.tbtMs != null ? `${Math.round(p.tbtMs)}ms` : '–'}`, { size: 8.5, color: '#4b5563' })
      }
    }
    const seo = r.analysis.seo
    if (seo?.performance) this.body(seo.performance.summary)
  }

  writeSettings(r: ScanReport) {
    this.heading(this.say(phrase('Site settings')))
    const f = r.facts
    // null: an optional file that is missing. Not a fault, so it gets a dash and not a cross.
    const settings: [boolean | null, string][] = [
      [f.https, f.https ? this.say(phrase('HTTPS is on')) : this.say(phrase('No HTTPS'))],
      [f.httpToHttps, f.httpToHttps ? this.say(phrase('http:// forwards to https://')) : this.say(phrase('http:// does not forward to https://'))],
      [f.robotsTxt, f.robotsTxt ? this.say(phrase('robots.txt found')) : this.say(phrase('No robots.txt'))],
      [f.sitemap.found, f.sitemap.found ? this.say(phrase('Sitemap with {count} pages'), { count: f.sitemap.urls }) : this.say(phrase('No sitemap found'))],
      [f.llmsTxt || null, f.llmsTxt ? this.say(phrase('llms.txt found (an optional extra)')) : this.say(phrase('No llms.txt (an optional extra)'))],
      [!!f.lang, f.lang ? this.say(phrase('Page language: {language}'), { language: f.lang }) : this.say(phrase('Page language not set'))]
    ]
    // The six settings in the order of the report page, which is the order the lock counts them in (lockFacts): a
    // free-trial report says "found" for the last of them whatever the website has. Keep all six here, in this order.
    this.bullets(settings.map(([ok, text]) => `${ok == null ? '–' : ok ? '✓' : '✗'} ${text}`))

    this.subheading(this.say(phrase('AI crawler access (robots.txt)')))
    // Crawlers the website's builder keeps out itself, whatever robots.txt says (Imweb). Same wording as the report page.
    const platform = f.platform ?? ''
    const keptOut = f.aiBots.map(b => b.bot).filter(bot => builderBlockedBots(platform).includes(bot))
    // Free trial: the crawlers after the first half are filler names, all marked "allowed".
    this.bullets(f.aiBots.map(b => keptOut.includes(b.bot)
      ? this.say(phrase('{bot} kept out by {platform}'), { bot: b.bot, platform })
      : b.allowed ? this.say(phrase('{bot} allowed'), { bot: b.bot }) : this.say(phrase('{bot} blocked'), { bot: b.bot })))
    // How many links are broken is real in a free-trial report too: the lock changes what is in the list, not its length.
    this.body(this.say(phrase('Broken links ({broken} of {checked} checked)'), { broken: f.brokenLinks.length, checked: f.checkedLinks }), { size: 9 })
  }

  /** Where the website ranks today. The plan (which keyword on which page) is in Level 3 (see writeKeywordPlan). */
  writeRanked(r: ScanReport) {
    this.heading(this.say(phrase('Where you rank on Google today')))
    if (r.keywords.ranked.length) {
      // Free trial: the keywords after the first half are filler with a made-up rank and search volume.
      const real = this.shown(r.keywords.ranked)
      for (const k of real.slice(0, 40)) {
        this.bullet(`${k.keyword} — #${k.rank ?? '–'} · ${this.say(phrase('{count}/mo'), { count: fmtNum(k.volume, this.locale) })}`)
      }
      this.leftOut(r.keywords.ranked.length - real.length)
    } else if (r.keywords.available) {
      // What the keyword database knows, not what Google does: a new website is often shown on Google before the database has it.
      this.body(this.say(phrase('Our keyword database has no Google rankings for this website in your market yet, which is common when a website is new or small.')), { color: '#6b7280' })
    } else if (r.keywords.reason) {
      this.body(r.keywords.reason, { color: '#6b7280' })
    }
  }

  writeContent(r: ScanReport) {
    const seo = r.analysis.seo
    if (!seo) return
    this.heading(this.say(phrase('Content plan')))
    this.subheading(this.say(phrase('Content intent research')))
    const intents = this.shown(seo.contentIntent)
    for (const c of intents) {
      this.body(c.intent, { bold: true, size: 9 })
      this.body(c.whatUsersWant, { size: 8.5, color: '#4b5563' })
      this.body(`${this.say(phrase('Create:'))} ${c.contentToCreate}`, { size: 8.5 })
    }
    this.leftOut(seo.contentIntent.length - intents.length)
    this.subheading(this.say(phrase('Writing guidelines')))
    this.kv(this.say(phrase('Tone:')), seo.contentGuidelines.tone)
    this.kv(this.say(phrase('Length:')), seo.contentGuidelines.wordCount)
    this.body(this.say(phrase('Structure')), { bold: true, size: 9 })
    this.bullets(seo.contentGuidelines.structure)
    this.body(this.say(phrase('Always include')), { bold: true, size: 9 })
    this.bullets(seo.contentGuidelines.mustInclude)
  }

  writeBacklinks(r: ScanReport) {
    this.heading(this.say(phrase('Backlink profile')))
    const leftOut = r.notInPlan?.includes('backlinks')
    if (leftOut) {
      this.body(this.say(phrase('Total links, linking websites, top anchor text and what they show.')), { color: '#6b7280' })
    }
    if (r.backlinks.available) {
      // The four numbers in the order of the report page, which is the order the lock counts them in (lockBacklinks):
      // a free-trial report carries made-up ones for the last of them. Keep all four here, in this order.
      this.numbers([
        [this.say(phrase('Backlinks')), fmtNum(r.backlinks.backlinks, this.locale)],
        [this.say(phrase('Linking websites')), fmtNum(r.backlinks.referringDomains, this.locale)],
        [this.say(phrase('Domain rank')), fmtNum(r.backlinks.rank, this.locale)],
        [this.say(phrase('Nofollow share')), r.backlinks.nofollowShare != null ? `${r.backlinks.nofollowShare}%` : '–']
      ])
      this.subheading(this.say(phrase('Top anchor text')))
      this.bullets(r.backlinks.anchors.map(a => `${a.anchor} — ${a.backlinks}`))
      this.subheading(this.say(phrase('Strongest linking websites')))
      this.bullets(r.backlinks.topDomains.map(d => `${d.domain} — ${d.backlinks}`))
    } else if (r.backlinks.reason) {
      this.body(r.backlinks.reason, { color: '#6b7280' })
    }
    const geo = r.analysis.geo
    if (geo?.backlinks) this.body(geo.backlinks.assessment)
  }

  // ---------- The three levels: what to do ----------

  /** One fix: why, what the website has now, the text or code to paste, and the clicks to get there. */
  writeFix(f: FixItem, platform: GuidePlatform, withSteps: boolean) {
    this.ensure(48)
    this.body(`[  ] ${f.title}`, { bold: true })
    const minutes = minutesOf(f)
    const place = f.priority ? this.say(phrase('Priority {place} of {total}'), { place: f.priority.place, total: f.priority.of }) : ''
    this.body([place, impactLabel(f.impact, this.say), effortLabel(f.effort, this.say), minutes ? minutesText(minutes, this.say) : '', f.page ?? ''].filter(Boolean).join(' · '), { color: '#6b7280', size: 8 })
    this.body(f.why, { color: '#4b5563', size: 9 })
    if (f.how) this.body(`${this.say(phrase('How:'))} ${f.how}`, { size: 9 })
    for (const p of f.parts) {
      this.body(p.label, { bold: true, color: '#6b7280', size: 8.5 })
      if (p.before != null) this.body(`${this.say(phrase('Now:'))} ${p.before || this.say(phrase('(empty)'))}`, { color: '#6b7280', size: 8.5 })
      if (p.code) this.code(p.value)
      else this.body(p.value, { color: '#047857', size: 9 })
    }
    if (withSteps && f.step) {
      this.body(stepsTitle(platform, this.say), { bold: true, size: 8.5 })
      this.steps(PASTE_STEPS[platform][f.step])
    }
  }

  /** A free-trial report's filler fixes are left out of a list, and counted in one line under it. */
  writeKept(kept: number) {
    if (kept) this.body(kept === 1 ? this.say(phrase('{count} more fix is ready for you on a paid plan.'), { count: kept }) : this.say(phrase('{count} more fixes are ready for you on a paid plan.'), { count: kept }), { color: '#5b21b6', size: 9 })
  }

  /**
   * What a level opens with: the scan's top fixes that belong to it, in the order the scan ranked them, each with
   * its place. They are printed here and nowhere else, as on the report page (see ReportStartHere). Top fixes of a
   * report made before the levels existed were never sorted: they all open Level 3, with a line that says so.
   */
  writeStartHere(fixes: FixItem[], platform: GuidePlatform) {
    const top = fixes.filter(isTopFix)
    if (!top.length) return
    this.heading(this.say(phrase('Start here')))
    this.body(this.say(phrase('The fixes from your scan that help most, in the order the scan ranked them.')), { color: '#6b7280', size: 8.5 })
    if (top.some(f => !f.level)) this.body(this.say(phrase('This report was made before fixes were sorted into levels, so they are all listed here. Your next full scan sorts them.')), { color: '#92400e', size: 8.5 })
    const readable = top.filter(f => !f.locked)
    for (const f of readable) this.writeFix(f, platform, false)
    this.writeKept(top.length - readable.length)
  }

  /**
   * The fixes of one level, by kind, without its top fixes (see writeStartHere). The clicks are printed with the
   * first fix of each kind, as on the report page.
   */
  writeFixList(fixes: FixItem[], platform: GuidePlatform) {
    const readable = fixes.filter(f => !f.locked)
    const shown = new Set<string>()
    for (const g of FIX_GROUPS) {
      const items = readable.filter(f => f.group === g.id)
      if (!items.length) continue
      this.subheading(this.say(g.label))
      for (const f of items) {
        this.writeFix(f, platform, !!f.step && !shown.has(f.step))
        if (f.step) shown.add(f.step)
      }
    }
    this.writeKept(fixes.length - readable.length)
  }

  /** The technical issues of one level. An issue without a level (older reports) counts as a code change. */
  writeIssues(r: ScanReport, level: FixWhere): boolean {
    const all = r.analysis.seo?.technicalIssues ?? []
    // Free trial: the issues after the first half are filler. The lock drops their level, so they count as code changes.
    const real = this.shown(all)
    const issues = real.filter(t => (t.where ?? 'code') === level)
    const kept = all.slice(real.length).filter(t => (t.where ?? 'code') === level).length
    if (!issues.length && !kept) return false
    this.subheading(this.say(phrase('Technical issues')))
    for (const t of issues) {
      this.body(`${severityLabel(t.severity, this.say)} — ${t.title}`, { bold: true, size: 9 })
      this.body(t.detail, { size: 8.5, color: '#4b5563' })
      if (t.pages.length) this.body(t.pages.join(', '), { size: 8, color: '#6b7280' })
    }
    this.leftOut(kept)
    return true
  }

  /** What an empty level says. Without the written analysis (a quick refresh) it does not mean there is nothing to fix. */
  nothingToFix(r: ScanReport): string {
    return r.analysis.seo ? this.say(phrase('Nothing to fix here. Nice work!')) : this.say(phrase('A full scan writes these fixes.'))
  }

  /** Level 1: what is fixed in the settings of the tool the website is built with. */
  writeLevel1(r: ScanReport, all: FixItem[], platform: GuidePlatform) {
    this.writeStartHere(all, platform)
    const fixes = all.filter(f => !isTopFix(f))
    this.heading(this.say(phrase('Fixes with the text to paste')))
    if (fixes.length) this.writeFixList(fixes, platform)
    else this.body(this.nothingToFix(r), { color: '#6b7280' })
    this.writeIssues(r, 'dashboard')

    const f = r.facts
    if (f.brokenLinks.length) {
      this.heading(this.say(phrase('Broken links ({broken} of {checked} checked)'), { broken: f.brokenLinks.length, checked: f.checkedLinks }))
      this.body(this.say(phrase('Open the page each link is on, then correct the link or remove it. If the page moved, forward its old address to the new one.')), { color: '#6b7280', size: 8.5 })
      // Free trial: the links after the first half are filler, all marked 404. How many there are (the heading) is real.
      const real = this.shown(f.brokenLinks)
      for (const b of real.slice(0, 20)) {
        this.bullet(`${b.status || this.say(phrase('error'))} ${b.to} ${this.say(phrase('(linked from {page})'), { page: b.from })}`)
      }
      this.leftOut(f.brokenLinks.length - real.length)
    }

    const seo = r.analysis.seo
    if (seo?.architecture.internalLinking.length) {
      this.heading(this.say(phrase('Internal links to add')))
      this.body(this.say(phrase('Links from one of your pages to another. They show Google and AI which pages belong together.')), { color: '#6b7280', size: 8.5 })
      // How a line is read and what to do with it, as on the report page.
      this.body(this.say(INTERNAL_LINKS_HELP.read), { bold: true, size: 8.5 })
      this.body(this.say(INTERNAL_LINKS_HELP.todo), { size: 8.5 })
      this.steps(INTERNAL_LINKS_HELP.steps)
      this.body(this.say(INTERNAL_LINKS_HELP.newPage), { color: '#6b7280', size: 8.5 })
      // The example is made from the first line, which is real in a free-trial report too.
      this.body(internalLinksExample(seo.architecture.internalLinking, this.say), { size: 8.5 })
      this.bullets(seo.architecture.internalLinking)
    }

    const geo = r.analysis.geo
    if (geo) {
      this.heading(this.say(phrase('Structured FAQs')))
      this.body(this.say(phrase('Written for your website and ready to publish. Add each one to the page it belongs to.')), { color: '#6b7280', size: 8.5 })
      const faqs = this.shown(geo.faqs)
      for (const q of faqs) {
        this.body(q.question, { bold: true, size: 9 })
        this.body(q.answer, { size: 8.5, color: '#4b5563' })
      }
      this.leftOut(geo.faqs.length - faqs.length)
      this.subheading(this.say(phrase('Comparison table to publish: {title}'), { title: geo.comparisonTable.title }))
      if (geo.comparisonTable.columns.length) {
        this.body(geo.comparisonTable.columns.join(' | '), { bold: true, size: 8 })
        // Free trial: the title and the columns are real, the rows after the first half are filler.
        const rows = this.shown(geo.comparisonTable.rows)
        for (const row of rows) this.body(row.join(' | '), { size: 8 })
        this.leftOut(geo.comparisonTable.rows.length - rows.length)
      }
    }

    this.writeRewrites(r)

    if (seo?.contentEnhancements.length) {
      this.heading(this.say(phrase('Content enhancements')))
      const pages = this.shown(seo.contentEnhancements)
      for (const c of pages) {
        this.body(c.page, { bold: true, size: 9 })
        for (const s of c.suggestions) this.bullet(s)
      }
      this.leftOut(seo.contentEnhancements.length - pages.length)
    }
  }

  /** The other half of "How AI reads your landing pages": the passages to rewrite, with a suggestion for each. */
  writeRewrites(r: ScanReport) {
    const all = r.rag?.pages ?? []
    // Free trial: the pages after the first half are filler, and so are the passages after the first half of each
    // page that is real (see lockRag). They are left out and counted in one line at the end.
    const pages = this.shown(all).map(p => ({ ...p, weak: this.shown(p.weak) })).filter(p => p.weak.length)
    const passages = (list: { weak: unknown[] }[]) => list.reduce((sum, p) => sum + p.weak.length, 0)
    const kept = passages(all) - passages(pages)
    if (!pages.length && !kept) return
    this.heading(this.say(phrase('Passages to rewrite')))
    this.body(this.say(phrase('The passages on your landing pages an AI assistant cannot quote by themselves, each with a suggested rewrite.')), { color: '#6b7280', size: 8.5 })
    for (const p of pages) {
      this.subheading(p.path)
      for (const w of p.weak) {
        this.ensure(40)
        this.body(w.heading || this.say(phrase('No heading')), { bold: true, size: 9 })
        this.body(w.text, { color: '#4b5563', size: 8.5 })
        this.body(w.issues.map(issue => this.say(RAG_ISSUE_LABEL[issue])).join(' · '), { color: '#b91c1c', size: 8 })
        if (w.rewrite) this.body(`${this.say(phrase('Suggested rewrite'))}: ${w.rewrite}`, { color: '#047857', size: 8.5 })
      }
    }
    this.leftOut(kept)
  }

  /**
   * Level 2: what needs a change to the website's code. The warning and the way to make a copy first are printed
   * above the code, in the words the report page asks its reader to agree to (CODE_WARNING).
   */
  writeLevel2(r: ScanReport, all: FixItem[], platform: GuidePlatform) {
    const seo = r.analysis.seo
    const fixes = all.filter(f => !isTopFix(f))
    const issues = (seo?.technicalIssues ?? []).some(t => (t.where ?? 'code') === 'code')
    // What Google's speed test suggests. The speed numbers are in the facts; what to change is here.
    // Free trial: the tests after the first half, and the suggestions after the first half of each test that is
    // real, are filler with a made-up time (see lockPerformance). They are left out and counted (speedKept).
    const speedTips = this.shown(r.performance).map(p => ({ ...p, opportunities: this.shown(p.opportunities) })).filter(p => p.opportunities.length)
    const tips = (list: { opportunities: unknown[] }[]) => list.reduce((sum, p) => sum + p.opportunities.length, 0)
    const speedKept = tips(r.performance) - tips(speedTips)
    if (!all.length && !issues && !seo?.siteSettings.length && !seo?.performance.actions.length && !speedTips.length && !speedKept) {
      this.body(this.nothingToFix(r), { color: '#6b7280' })
      return
    }

    this.ensure(120)
    this.doc.moveDown(0.4)
    this.body(this.say(phrase('Read this before you change any code')), { bold: true, color: '#92400e', size: 11 })
    for (const line of CODE_WARNING) this.body(this.say(line), { color: '#92400e' })
    this.body(undoTitle(platform, this.say), { bold: true, color: '#92400e', size: 9 })
    this.steps(UNDO_STEPS[platform])

    this.writeStartHere(all, platform)
    if (fixes.length) {
      this.heading(this.say(phrase('Code to paste')))
      this.writeFixList(fixes, platform)
    }
    if (seo && (issues || seo.siteSettings.length)) {
      this.heading(this.say(phrase('Technical issues')))
      this.writeIssues(r, 'code')
      if (seo.siteSettings.length) {
        this.subheading(this.say(phrase('Setting suggestions')))
        this.bullets(seo.siteSettings)
      }
    }
    if (seo?.performance.actions.length || speedTips.length || speedKept) {
      this.heading(this.say(phrase('Make your pages load faster')))
      this.bullets(seo?.performance.actions ?? [])
      if (speedTips.length || speedKept) {
        this.subheading(this.say(phrase('What Google\'s speed test suggests')))
        this.body(this.say(phrase('The time beside each one is about how much faster the page loads once it is done.')), { color: '#6b7280', size: 8.5 })
        for (const p of speedTips) {
          this.body(p.strategy === 'mobile' ? this.say(phrase('Phone')) : this.say(phrase('Desktop')), { bold: true, size: 9 })
          for (const o of p.opportunities) this.bullet(`${o.title} (−${sec(o.savingsMs)})`)
        }
        this.leftOut(speedKept)
      }
    }
  }

  /** What the tool the website is built with does not allow (see blockedFixes). Only printed when there is something. */
  writeBlocked(scan: ScanView, r: ScanReport) {
    const blocked = blockedFixes(scan, this.say)
    if (!blocked.length) return
    this.heading(this.say(phrase('Not possible on {platform}'), { platform: r.facts.platform ?? '' }))
    this.body(this.say(phrase('These are not counted as open fixes and do not lower your score.')), { color: '#6b7280', size: 8.5 })
    for (const b of blocked) {
      this.body(b.title, { bold: true, size: 9 })
      this.body(b.why, { size: 8.5, color: '#4b5563' })
      if (b.instead) this.body(`${this.say(phrase('What you can do instead:'))} ${b.instead}`, { size: 8.5 })
    }
  }

  /** Level 3: the work that takes weeks to show. All of it is written analysis, which a quick refresh does not have. */
  writeLevel3(r: ScanReport, fixes: FixItem[], platform: GuidePlatform) {
    const seo = r.analysis.seo
    const geo = r.analysis.geo
    // The top fixes the analysis marked as ongoing work, and the ones of a report made before the levels.
    this.writeStartHere(fixes, platform)
    if (!seo && !geo) {
      this.body(this.say(phrase('This part comes from the written analysis, which this report does not have.')), { color: '#6b7280' })
      return
    }
    this.writeKeywordPlan(r)
    this.writeContent(r)
    if (geo?.backlinks) {
      this.heading(this.say(phrase('Backlinks')))
      this.body(this.say(phrase('Links from other websites. They are earned over months, not added in a day.')), { color: '#6b7280', size: 8.5 })
      this.subheading(this.say(phrase('Anchor text & link optimisation')))
      this.bullets(geo.backlinks.anchorText)
      this.subheading(this.say(phrase('Link profile notes (incl. non-contextual)')))
      this.bullets(geo.backlinks.linkBuilding)
    }
    this.writeGeo(r)
    if (seo) {
      this.heading(this.say(phrase('Site structure')))
      this.bullets(seo.siteStructure)
      this.subheading(this.say(phrase('Site architecture')))
      this.bullets(seo.architecture.suggestions)
      this.writeIssues(r, 'ongoing')
    }
    this.writeUx(r)
  }

  /** Which keyword belongs on which page. */
  writeKeywordPlan(r: ScanReport) {
    const seo = r.analysis.seo
    if (!seo?.keywords.length) return
    this.heading(this.say(phrase('Keyword research')))
    this.body(this.say(phrase('Search volumes from Google data, mapped to the right landing page.')), { color: '#6b7280', size: 8.5 })
    // Free trial: the keywords after the first half are filler with a made-up search volume.
    const real = this.shown(seo.keywords)
    for (const k of real) {
      this.body(`${k.keyword} (${k.language}) — ${this.say(phrase('Monthly searches'))}: ${fmtNum(k.volume, this.locale)} · ${intentLabel(k.intent, this.say)}`, { bold: true, size: 9 })
      this.body(`${this.say(phrase('Landing page'))}: ${k.landingPage}`, { size: 8.5, color: '#4b5563' })
      this.body(`${this.say(phrase('What to do'))}: ${k.action}`, { size: 8.5, color: '#4b5563' })
    }
    this.leftOut(seo.keywords.length - real.length)
  }

  writeGeo(r: ScanReport) {
    const geo = r.analysis.geo
    if (!geo) return
    this.heading(this.say(phrase('GEO: get recommended by AI')))
    if (geo.visibility.actions.length) {
      this.subheading(this.say(phrase('AI visibility')))
      this.bullets(geo.visibility.actions)
    }
    this.subheading(this.say(phrase('SEO foundation for GEO')))
    this.bullets(geo.foundation)
    this.subheading(this.say(phrase('Content structure (table of contents, paragraphs)')))
    this.bullets(geo.contentStructure)
    this.subheading(this.say(phrase('Local-language conversation keywords')))
    this.bullets(geo.localKeywords.map(k => `${k.keyword} (${k.language})${k.note ? ` — ${k.note}` : ''}`))
  }

  writeUx(r: ScanReport) {
    const seo = r.analysis.seo
    const uxLeftOut = !!seo && !!r.notInPlan?.includes('ux')
    if (seo?.ux?.length) {
      this.heading(this.say(phrase('UX & UI suggestions')))
      this.bullets(seo.ux)
    } else if (uxLeftOut) {
      this.heading(this.say(phrase('UX & UI suggestions')))
      this.body(this.say(phrase('Ways to make your website easier to use: speed, phone layout, structure and calls to action.')), { color: '#6b7280' })
    }
  }

  /** The assistants this scan asked, each with its result (see platformsFor). A scan that asked none lists the usual ones. */
  writePlatforms(r: ScanReport) {
    this.heading(this.say(phrase('Mainstream AI platforms')))
    const v = r.visibility
    const picked = !!v && !!r.survey?.engines.length
    this.body(picked
      ? this.say(phrase('The AI assistants you picked for this scan.'))
      : this.say(phrase('Where each assistant gets its answers, which crawler to allow, and what it costs your customers.')), { color: '#6b7280', size: 8.5 })
    // Free trial: the platforms after the first half are filler. So are the assistants after the first half of "By
    // assistant" (see writeAi), and the lock takes away which assistant each of them is. A platform that is real and
    // finds no result may well have one among those, so it does not say "Not tested".
    const platforms = this.shown(r.platforms)
    const engines = this.shown(v?.engines ?? [])
    const resultsKept = (v?.engines.length ?? 0) > engines.length
    for (const p of platforms) {
      const e = p.engine ? engines.find(x => x.id === p.engine) : undefined
      const status = e
        ? `${this.say(phrase('{rate}% mentions'), { rate: e.mentionRate })} · ${this.say(phrase('Cited'))} ${e.citationRate}% · ${this.say(phrase('Avg. position'))} ${e.avgPosition ?? '–'}`
        : p.engine && resultsKept ? this.say(phrase('In the full report, after your first payment.')) : this.say(phrase('Not tested'))
      this.body(`${p.name} (${p.owner}) — ${status}`, { bold: true, size: 9 })
      this.body(`${this.say(phrase('Answers come from'))}: ${this.say(p.sources)}`, { size: 8.5, color: '#4b5563' })
      this.body(`${this.say(phrase('Crawlers'))}: ${p.crawlers.join(', ') || '–'}`, { size: 8.5, color: '#4b5563' })
      this.body(`${this.say(phrase('Fees'))}: ${this.say(p.fees)}`, { size: 8.5, color: '#4b5563' })
      this.body(`${this.say(phrase('Tip'))}: ${this.say(p.tip)}`, { size: 8.5, color: '#4b5563' })
    }
    this.leftOut(r.platforms.length - platforms.length)
  }

  writePages(pages: ScanPageSummary[] | undefined) {
    this.heading(this.say(phrase('Pages we read')))
    this.body(this.say(phrase('{count} pages'), { count: pages?.length ?? 0 }), { color: '#6b7280', size: 8.5 })
    if (!pages?.length) return
    // Free trial: the pages after the first half are filler with made-up numbers. How many pages we read is real.
    const real = this.shown(pages)
    const list = real.slice(0, 100)
    for (const p of list) {
      this.body(`${p.title || p.url}`, { bold: true, size: 8.5 })
      this.body(`${p.url} · ${this.say(phrase('Status'))} ${p.status ?? '–'} · H1 ${p.h1} · ${this.say(phrase('Words'))} ${p.words} · ${this.say(phrase('Photos w/o alt'))} ${p.imagesMissingAlt} · ${this.say(phrase('Internal links'))} ${p.internalLinks}`, { size: 8, color: '#6b7280' })
    }
    if (real.length > 100) this.body(this.say(phrase('{count} more in the online report'), { count: real.length - 100 }), { color: '#6b7280', size: 8 })
    this.leftOut(pages.length - real.length)
  }

  stampFooters() {
    // Draw without `width`: PDFKit's LineWrapper still runs when width is set, even with
    // lineBreak: false. FOOTER_Y sits below the document bottom margin (maxY), so each
    // wrapped text() would call addPage() — twice per content page → ~3× trailing blanks.
    const range = this.doc.bufferedPageRange()
    const pages = range.count
    for (let i = 0; i < pages; i++) {
      this.doc.switchToPage(range.start + i)
      this.doc.font(this.font()).fontSize(8).fillColor('#9ca3af')
      const footerW = this.doc.widthOfString(this.footer)
      this.doc.text(this.footer, MARGIN + (CONTENT_W - footerW) / 2, FOOTER_Y, { lineBreak: false })
      const label = `${i + 1} / ${pages}`
      const labelW = this.doc.widthOfString(label)
      this.doc.text(label, MARGIN + CONTENT_W - labelW, FOOTER_Y, { lineBreak: false })
    }
  }

  async end(): Promise<Buffer> {
    this.stampFooters()
    return await new Promise<Buffer>((resolve, reject) => {
      const chunks: Buffer[] = []
      this.doc.on('data', (c: Buffer) => chunks.push(c))
      this.doc.on('end', () => resolve(Buffer.concat(chunks)))
      this.doc.on('error', reject)
      this.doc.end()
    })
  }
}

/**
 * Builds a PDF buffer for a finished scan. Caller must ensure status is done and report is present.
 */
export async function buildScanPdf(scan: ScanView, opts: PdfOpts): Promise<Buffer> {
  const r = scan.report
  if (!r || scan.status !== 'done') throw new Error('Scan report is not ready for PDF')

  const pdf = new ReportPdf(opts, { regular: 'Helvetica', bold: 'Helvetica-Bold' })
  await pdf.initFonts(opts.language)
  // A free-trial report: every part below leaves out what the lock swapped for filler (see ReportPdf.locked).
  pdf.locked = !!scan.locked
  pdf.writeCover(scan)
  pdf.writeScores(scan, r)

  // The same fixes, sorted into the same levels, as the report page shows: for the tool chosen for the website,
  // or without a choice the one the scan found (see sitePlatform).
  const platform = sitePlatform(opts.platform, r.facts.platform)
  const fixes = buildFixPack(scan, opts.say)
  const atLevel = (level: FixLevel) => fixes.filter(f => fixLevel(f, platform) === level)

  // The facts: only what we measured. Every suggestion is in one of the three levels.
  pdf.part('facts')
  pdf.writeChecks(scan, r)
  pdf.writeAi(scan, r)
  if (r.rag) pdf.writeRag(r)
  pdf.writePerformance(r)
  pdf.writeRanked(r)
  pdf.writeBacklinks(r)
  pdf.writeSettings(r)

  pdf.part('level1', platform === 'other' ? null : guidePlatformName(platform, r.facts.platform, opts.say))
  pdf.writeLevel1(r, atLevel('dashboard'), platform)

  pdf.part('level2')
  pdf.writeLevel2(r, atLevel('code'), platform)
  pdf.writeBlocked(scan, r)

  pdf.part('level3')
  pdf.writeLevel3(r, atLevel('ongoing'), platform)

  pdf.part('reference')
  pdf.writePlatforms(r)
  pdf.writePages(scan.pages)

  if (scan.locked) {
    pdf.body(pdf.say(phrase('The full report opens with your first payment: when your free trial ends, or sooner if you pay now.')), { color: '#5b21b6' })
  }

  return pdf.end()
}
