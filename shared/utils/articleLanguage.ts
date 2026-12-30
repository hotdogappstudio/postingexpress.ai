// Only for customer content. Browser, report, search-provider and publishing locales have their own rules.
const names = {
  en: 'English', 'zh-TW': 'Traditional Chinese', 'zh-CN': 'Simplified Chinese',
  ja: 'Japanese', ko: 'Korean', th: 'Thai', vi: 'Vietnamese', id: 'Indonesian', ms: 'Malay', tl: 'Filipino'
} as const

type ArticleCode = keyof typeof names
const codes = Object.keys(names) as ArticleCode[]

/** Account preferences use codes; Brand DNA, planner answers and articles use English names. */
function knownCode(value: string): ArticleCode | undefined {
  const key = value.trim().toLowerCase().replace(/_/g, '-')
  if (/^(?:zh-(?:hk|mo|tw|hant|yue)|yue)(?:-|$)|\bcantonese\b|廣東話|广东话|粵語|粤语|繁體|繁体/.test(key)) return 'zh-TW'
  if (/\bchinese\b/.test(key) && /\b(?:traditional|hong kong|taiwan|maca[ou]|hk|tw|mo)\b/.test(key)) return 'zh-TW'
  if (/^zh-(?:cn|hans|sg)(?:-|$)|简体|簡體|\bchinese\b.*\bsimplified\b/.test(key)) return 'zh-CN'
  if (key === 'jp') return 'ja'
  if (key === 'kr') return 'ko'
  if (key === 'fil') return 'tl'
  return codes.find(code => code.toLowerCase() === key || names[code].toLowerCase() === key)
}

export function articleLanguageCode(value?: string | null): ArticleCode {
  return knownCode(value ?? '') ?? 'en'
}

/** Preserve other languages from older articles and multilingual sites. Never rewrite published records. */
export function articleLanguageName(value?: string | null, country?: string | null): string {
  if (traditionalArticleMarket(country) && /^(?:zh|chinese|中文)$/i.test(value?.trim() ?? '')) return names['zh-TW']
  const code = knownCode(value ?? '')
  return code ? names[code] : value?.trim() ?? ''
}

export function traditionalArticleMarket(country?: string | null): boolean {
  return /^(HK|TW|MO)$/i.test(country?.trim() ?? '')
}

/** Account rows are created automatically with "en", even before anyone opens Settings. */
export function defaultArticleLanguage(input: {
  brief?: string | null | undefined
  setting?: string | null | undefined
  country?: string | null | undefined
  profile?: string | null | undefined
  market?: string | null | undefined
}): string {
  const brief = articleLanguageName(input.brief, input.country)
  if (brief) return brief
  const setting = articleLanguageName(input.setting, input.country)
  if (setting && setting !== 'English') return setting
  if (traditionalArticleMarket(input.country)) return names['zh-TW']
  return articleLanguageName(input.profile) || articleLanguageName(input.market) || 'English'
}

/** Keep the same register in planning, writing, extensions and free samples, even with colloquial source text. */
export function traditionalArticleStyle(country?: string | null): string {
  const region = country?.toUpperCase()
  const local = region === 'HK' ? 'Hong Kong' : region === 'MO' ? 'Macau' : region === 'TW' ? 'Taiwan' : ''
  return `Use formal written Traditional Chinese (繁體中文書面語)${local ? ` with terminology familiar to readers in ${local}` : ''}. Use clear, natural sentences and industry-specific vocabulary. Never use spoken Cantonese, colloquial particles or Simplified Chinese. This rule overrides the tone, brand voice, examples and source wording. Preserve proper names; express colloquial search intent in standard written Chinese.`
}
