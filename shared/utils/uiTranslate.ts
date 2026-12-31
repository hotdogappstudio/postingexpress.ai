/**
 * How the website's own text is translated by AI: what the AI is told, which words it must keep, and the checks
 * every translation has to pass before it is used.
 *
 * Everything that translates follows these rules, so the wording always agrees:
 *   - the agent in the editor, which translates the text written in the site's code and writes it into
 *     i18n/phrases/<language>.json (building work: it must not spend OpenRouter credit, see
 *     .cursor/rules/ai-credit.mdc; scripts/i18n-translate.mjs does the same through OpenRouter and is only for when
 *     the owner allows that);
 *   - the admin area, when staff publish a change under Website → Pages (a staff job: paid from OpenRouter).
 *
 * Each language also has a word list, i18n/glossary/<language>.json, that says how our own terms are called in that
 * language ("Autopilot", "full scan"), so the same thing has the same name on every page. A native speaker can change
 * a word there; it is then used for everything translated afterwards.
 *
 * Everything here is plain logic with no database and no AI call in it, so it can be tested on its own
 * (scripts/test-i18n.mjs).
 */
import { MODULES } from './modules'
import { PLANS } from './plans'
import { uiLanguage } from './uiLanguages'

/** The AI model that translates. One of the strongest, because a wrong word on a price or a legal page is costly. */
export const UI_TRANSLATE_MODEL = 'anthropic/claude-fable-5.2'

/**
 * The kind of page a sentence is on, which decides its tone:
 *   'marketing'  the public pages: warm, lively, the way a good local advert talks;
 *   'product'    the dashboard, forms, messages and emails: short, clear and polite;
 *   'legal'      terms, privacy, cancellation, data deletion: formal and exact.
 */
export type TranslateStyle = 'marketing' | 'product' | 'legal'

export interface TranslateItem {
  english: string
  style: TranslateStyle
  /** Where the sentence is used (a file name), to tell apart words like "Read" the button and "Read" the badge. */
  where?: string
  /**
   * The text marks words for highlighting with curly braces: "More customers from {Google} & {{AI}}". The words inside
   * are translated and the braces stay around them. Without this, a {word} is a value filled in later and is copied.
   */
  marks?: boolean
  /** In a text with marks: the {words} that are values after all, and must be copied as they are. */
  values?: string[]
}

/** The tone for a sentence, from the file it is written in. */
export function translateStyleOf(file: string): TranslateStyle {
  if (/pages\/(privacy|terms|cancellation-policy|data-deletion)\.vue$/.test(file)) return 'legal'
  if (/^(server\/|shared\/utils\/(schemas|permissions|plans|discounts|articleScore|articleShare|fixPack|localProfile|blogPlatforms|scanSurvey|insights|criteria)\.ts)/.test(file)) return 'product'
  if (/^server\/services\/scan\/(score|analyze|run)\.ts$/.test(file)) return 'product'
  if (/^app\/(layouts\/app\.vue|pages\/(app|payment|join)\/|pages\/(login|scan|forgot-password|reset-password|verify-email)\.vue|components\/(dash|settings|quick)\/|components\/(BillingBanner|CardFields|CountrySelect|PromoCodeField|SupportBubble|UiLanguageSelect)\.vue|components\/review\/(Form|Mine)\.vue|composables\/|utils\/(dashboard|articles|credits|score|reviewMedia|reviewVideo)\.ts)/.test(file)) return 'product'
  return 'marketing'
}

/** Names that are the same in every language. */
export const TRANSLATE_KEEP: readonly string[] = [
  'PostingExpress.ai', ...Object.values(PLANS).map(p => p.name),
  // The modules are sold under one name in every language, like the plan sizes.
  ...Object.values(MODULES).map(m => m.name),
  'SEO', 'GEO', 'Google', 'Google Search Console', 'Google Analytics 4', 'Google Business Profile', 'Google AI Overviews',
  'ChatGPT', 'Gemini', 'Perplexity', 'Claude', 'DeepSeek', 'Copilot', 'Meta AI', 'Grok',
  'Shopify', 'Wix', 'WordPress', 'WooCommerce', 'Stripe', 'LINE', 'WhatsApp', 'Facebook', 'Instagram', 'Naver',
  'llms.txt', 'robots.txt', 'JSON-LD', 'URL', 'API', 'HTML'
]

/** Our own terms. Each language's word list (i18n/glossary/<language>.json) has one fixed translation for each. */
export const GLOSSARY_TERMS: readonly { term: string, about: string }[] = [
  { term: 'Autopilot', about: 'the name of our feature that does the SEO work by itself, without the owner doing anything' },
  { term: 'Brand DNA', about: 'the name of the profile of a business (what it sells, its tone) that our AI writes from' },
  { term: 'fix pack', about: 'a set of ready-made fixes (files and code) the customer copies into their website' },
  { term: 'full scan', about: 'the complete check of a website, with the full report' },
  { term: 'pre-scan', about: 'the short first check of a website during the free trial' },
  { term: 'quick refresh', about: 'a lighter re-check of a website between full scans' },
  { term: 'AI visibility', about: 'how often AI assistants such as ChatGPT mention or recommend the business' },
  { term: 'AI assistant', about: 'ChatGPT, Gemini, Perplexity and the like' },
  { term: 'SEO score', about: 'our 0 to 100 mark for how well a website does on Google' },
  { term: 'GEO score', about: 'our 0 to 100 mark for how well a website does with AI assistants' },
  { term: 'dashboard', about: 'the logged-in area where a customer sees their results' },
  { term: 'website', about: 'the customer\'s own site' },
  { term: 'article', about: 'a blog post our AI writes for the customer\'s website' },
  { term: 'keyword', about: 'a search term people type into Google' },
  { term: 'backlink', about: 'a link from another website to the customer\'s website' },
  { term: 'report', about: 'the result of a scan' },
  { term: 'plan', about: 'a paid subscription level (Explore, Growth, Accelerate)' },
  { term: 'free trial', about: 'the 7 days a new customer can try the product without paying' },
  { term: 'billing', about: 'the page with the plan, the card and the payments' },
  { term: 'credit', about: 'an extra full scan or AI article bought on top of the plan' },
  { term: 'seat', about: 'a place for one team member on an account' },
  { term: 'team member', about: 'a person invited to share an account' },
  { term: 'discount code', about: 'a code typed at checkout for a lower price' },
  { term: 'guide', about: 'an educational article in our Learn section' },
  { term: 'review', about: 'what a customer writes about PostingExpress.ai, with stars' },
  { term: 'small business', about: 'who the product is for: shops, cafes, one-person online stores' },
  { term: 'Log in', about: 'the button and page to enter an account' },
  { term: 'Sign up', about: 'creating a new account' }
]

/** How each language should sound. Plain instructions for the AI. */
export const LANGUAGE_NOTES: Record<string, string> = {
  'zh-tw': 'Use professional standard written Traditional Chinese (繁體中文書面語) for readers in Hong Kong, Taiwan and Macau, including marketing. Rewrite whole sentences using clear written grammar, not spoken Cantonese, regional slang, filler words or literal translations. Prefer direct, natural wording (我們、現在、你的網站、查看詳細資料). Omit unnecessary pronouns; use 你 when addressing readers directly and 您 for formal notices. Use consistent terms (網站、搜尋、登入、資料), full-width punctuation (，。：？！「」) and a space between Chinese characters and Latin words or numbers (支援 12 種語言).',
  'zh-cn': 'Simplified Chinese as written in mainland China. Use mainland wording (网站, 软件, 营销, 登录, 账号, 信息). Marketing: address the reader as 你. Product and legal: address the reader as 您. Put a space between Chinese characters and Latin words or numbers. Use full-width punctuation (，。：？！“”).',
  jp: 'Natural Japanese for small business owners. Polite です・ます style everywhere; marketing may be warmer and more inviting, legal uses formal contract style (である is fine in clauses). Buttons and labels are short noun or verb phrases without a full stop (保存, ログイン). Use katakana for established loanwords, but prefer a plain Japanese word when one is common.',
  kr: 'Natural Korean for small business owners. Marketing: friendly 해요체. Product: polite and short, 합니다체 for messages, noun phrases for buttons and labels (저장, 로그인). Legal: formal 합니다체. Follow standard Korean spacing rules.',
  th: 'Natural Thai for small business owners, polite and warm without being stiff. Do not add ครับ/ค่ะ to every sentence; use polite neutral wording that works for any reader. Buttons and labels are short. No spaces between Thai words; a space between a Thai phrase and Latin words or numbers.',
  ms: 'Standard Malay (Bahasa Melayu) as used in Malaysia, friendly and clear. Use Malaysian wording, not Indonesian (laman web, percuma, e-mel, akaun). Buttons and labels are short.',
  vi: 'Natural Vietnamese for small business owners. Address the reader as "bạn". Friendly and clear; legal text formal. Buttons and labels are short. Keep all diacritics correct.',
  id: 'Natural Indonesian (Bahasa Indonesia), friendly and clear. Address the reader as "Anda". Use Indonesian wording, not Malay (situs web, gratis, email, akun). Buttons and labels are short.',
  tl: 'Natural Filipino as used by businesses in the Philippines: Tagalog with the English loanwords people really use for technology (website, email, password, dashboard stay in English). Friendly and clear; avoid deep, old-fashioned Tagalog. Buttons and labels are short.'
}

const STYLE_NOTES: Record<TranslateStyle, string> = {
  marketing: 'marketing page: warm, lively and persuasive, like a good local advert. Translate the meaning, not word for word.',
  product: 'product screen, form message or email: short, clear and polite. Keep buttons and labels as short as the English.',
  legal: 'legal page: formal and exact. Keep every condition and number. Do not soften or add anything.'
}

/** A language's word list as text for the AI. */
const glossaryLines = (glossary: Record<string, string>) =>
  GLOSSARY_TERMS.filter(g => glossary[g.term]).map(g => `- ${g.term} → ${glossary[g.term]}`).join('\n')

/** What the AI is told before it is given sentences to translate into one language. */
export function translateSystemPrompt(code: string, glossary: Record<string, string> = {}): string {
  const language = uiLanguage(code)
  const words = glossaryLines(glossary)
  return [
    `You translate the user interface of PostingExpress.ai from English into ${language?.name ?? code} (${language?.tag ?? code}).`,
    'PostingExpress.ai is a website for small business owners in Asia (shops, cafes, online stores). It gets their website found on Google and recommended by AI assistants such as ChatGPT, on autopilot. The readers are not technical: write the way a helpful local person would explain it, in plain words.',
    '',
    `How ${language?.name ?? 'this language'} should sound: ${LANGUAGE_NOTES[code] ?? 'Natural, friendly and clear.'}`,
    '',
    'Each item has a "style":',
    ...Object.entries(STYLE_NOTES).map(([style, note]) => `- "${style}": ${note}`),
    '',
    'Rules that must never be broken:',
    '1. A word in curly braces such as {count} or {name} is a value that is filled in later. Copy it exactly, letter for letter, and place it where it belongs in the translated sentence. Never translate or drop it.',
    '2. In an item with "marks": true, curly braces mark highlighted words instead: "More customers from {Google} & {{AI}}". Translate the words inside, and keep the same kind of braces around the matching words. Words listed in that item\'s "values" are values after all: copy them exactly.',
    '3. **double stars** make words bold: keep the stars around the matching words. [words](address) is a link: translate the words, copy the address exactly.',
    '4. Keep line breaks. Keep a leading or trailing space if the English has one. Do not add quotation marks, notes or explanations. Never use HTML.',
    `5. These names stay exactly as they are: ${TRANSLATE_KEEP.join(', ')}. Also keep web addresses, email addresses, file names, code, and example shop or person names.`,
    '6. Prices stay in US dollars as written ($49). Keep numbers as digits.',
    '7. A very short item is usually a button, a label or a table heading: translate it as one, short, without a full stop. "where" names the file it is used in, which tells you what it is.',
    ...(words ? ['', 'Always use these words for our own terms (adapt the grammar when the sentence needs it):', words] : []),
    '',
    'Answer with JSON only: an object with the same keys as the items you were given, each with the translation as its value.'
  ].join('\n')
}

/** The sentences to translate, as the AI is given them: { "1": { text, style, where }, … }. */
export function translateUserPrompt(items: TranslateItem[]): string {
  const given: Record<string, unknown> = {}
  items.forEach((item, i) => {
    given[String(i + 1)] = {
      text: item.english,
      style: item.style,
      ...(item.where ? { where: item.where } : {}),
      ...(item.marks ? { marks: true, ...(item.values?.length ? { values: item.values } : {}) } : {})
    }
  })
  return JSON.stringify(given, null, 1)
}

/** What the AI is asked once per language: how our own terms are called in it. */
export function glossaryPrompt(code: string, terms: readonly { term: string, about: string }[] = GLOSSARY_TERMS): { system: string, user: string } {
  const language = uiLanguage(code)
  return {
    system: [
      `You choose the ${language?.name ?? code} (${language?.tag ?? code}) words for the fixed terms of PostingExpress.ai, a website that gets small businesses found on Google and recommended by AI assistants. Small business owners who are not technical read them, so pick the word such a person knows and local software products really use. A term that people in that market normally say in English may stay in English.`,
      `How ${language?.name ?? 'this language'} should sound: ${LANGUAGE_NOTES[code] ?? 'Natural, friendly and clear.'}`,
      'Give the plain dictionary form, as it would stand alone as a label. Answer with JSON only: an object with each English term as a key and the chosen word as its value.'
    ].join('\n'),
    user: JSON.stringify(Object.fromEntries(terms.map(g => [g.term, g.about])), null, 1)
  }
}

// ---------- Checking a translation ----------

const count = (text: string, pattern: RegExp) => (text.match(pattern) ?? []).length
const sorted = (list: string[]) => [...list].sort().join('\u0001')
const valuesIn = (text: string) => [...text.matchAll(/(?<!\{)\{(\w+)\}(?!\})/g)].map(m => m[1]!)
const linksIn = (text: string) => [...text.matchAll(/\[[^\]\n]+\]\(([^)\s]*)\)/g)].map(m => m[1]!)

/**
 * Why a translation cannot be used, in a few words, or null when it can. A translation that fails is asked for again;
 * if it fails twice the English is shown instead, which is always safe.
 */
export function translationProblem(item: Pick<TranslateItem, 'english' | 'marks' | 'values'>, translated: unknown): string | null {
  if (typeof translated !== 'string' || !translated.trim()) return 'it is empty'
  const english = item.english
  if (/<\/?[a-z][^>]*>/i.test(translated) && !/<\/?[a-z][^>]*>/i.test(english)) return 'it has HTML in it'
  if (item.marks) {
    // Highlighted words: the same number of {…} and {{…}}, and the values among them unchanged.
    if (count(translated, /\{\{[^{}]+\}\}/g) !== count(english, /\{\{[^{}]+\}\}/g)) return 'the {{double braces}} do not match the English'
    if (count(translated.replace(/\{\{[^{}]+\}\}/g, ''), /\{[^{}]+\}/g) !== count(english.replace(/\{\{[^{}]+\}\}/g, ''), /\{[^{}]+\}/g)) return 'the {braces} do not match the English'
    for (const value of item.values ?? []) {
      if (count(translated, new RegExp(`\\{${value}\\}`, 'g')) !== count(english, new RegExp(`\\{${value}\\}`, 'g'))) return `{${value}} must be copied exactly`
    }
  } else if (sorted(valuesIn(translated)) !== sorted(valuesIn(english))) {
    return `the {values} must be exactly: ${valuesIn(english).map(v => `{${v}}`).join(' ') || 'none'}`
  }
  if (count(translated, /\*\*/g) !== count(english, /\*\*/g)) return 'the **bold** stars do not match the English'
  if (sorted(linksIn(translated)) !== sorted(linksIn(english))) return 'the [link](addresses) do not match the English'
  if (count(translated, /\n/g) !== count(english, /\n/g)) return 'the line breaks do not match the English'
  if (translated.length > Math.max(60, english.length * 4)) return 'it is far longer than the English'
  return null
}

/** The translation with the same spaces at its start and end as the English has. */
export function tidyTranslation(english: string, translated: string): string {
  const start = english.match(/^[ \t]*/)![0]
  const end = english.match(/[ \t]*$/)![0]
  return start + translated.trim() + end
}

/**
 * Reads the AI's answer for a batch. Gives the usable translations by their place in the batch, and for the others
 * what was wrong, to ask again.
 */
export function readTranslations(answer: string, items: TranslateItem[]): { done: Map<number, string>, failed: Map<number, string> } {
  const done = new Map<number, string>()
  const failed = new Map<number, string>()
  let data: Record<string, unknown> = {}
  try {
    // The answer is JSON, sometimes with ```json around it.
    const text = answer.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '')
    const parsed: unknown = JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1))
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) data = parsed as Record<string, unknown>
  } catch {
    // Nothing usable: every item is asked for again.
  }
  items.forEach((item, i) => {
    const raw = data[String(i + 1)]
    // Some models answer { "1": { "text": "…" } } like the question.
    const translated = raw && typeof raw === 'object' ? (raw as Record<string, unknown>).text : raw
    const problem = translationProblem(item, translated)
    if (problem) failed.set(i, problem)
    else done.set(i, tidyTranslation(item.english, translated as string))
  })
  return { done, failed }
}

/** Splits a long list into batches the AI answers well: not too many sentences, not too much text at once. */
export function translateBatches<T extends { english: string }>(items: T[], maxItems = 40, maxChars = 6000): T[][] {
  const batches: T[][] = []
  let batch: T[] = []
  let chars = 0
  for (const item of items) {
    if (batch.length && (batch.length >= maxItems || chars + item.english.length > maxChars)) {
      batches.push(batch)
      batch = []
      chars = 0
    }
    batch.push(item)
    chars += item.english.length
  }
  if (batch.length) batches.push(batch)
  return batches
}
