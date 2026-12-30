import { cleanCountry, countryName } from './countries'
import { articleLanguageName, traditionalArticleStyle } from './articleLanguage'
import { normalizeUiLanguage, uiLanguage, type UiLanguageCode } from './uiLanguages'

/**
 * The free homepage check shows one short AI sample before sign-up: at most 100 words, or 200 characters
 * when the language is written without spaces. The full article is still written only after the trial starts.
 */
export const PREVIEW_WORD_LIMIT = 100
export const PREVIEW_CHAR_LIMIT = 200
/** Cover photos on the free check are shown at this width. The model draws a larger picture, then we shrink it. */
export const PREVIEW_COVER_PX = 320
/**
 * Raised when saved samples must be made again. 4: older samples could be in the IP country's language instead of the
 * selected one. 5: older covers were a generic photograph instead of a picture of the article's subject. 6: older
 * samples could be about the website's housekeeping (resetting a password) instead of what the business sells.
 */
export const PREVIEW_CACHE_VERSION = 6

export function previewCacheLanguage(lang: UiLanguageCode): string {
  return `${lang}-v${PREVIEW_CACHE_VERSION}`
}

function trimToSentence(text: string, minLength: number): string {
  const cut = Math.max(
    text.lastIndexOf('.'),
    text.lastIndexOf('!'),
    text.lastIndexOf('?'),
    text.lastIndexOf('。'),
    text.lastIndexOf('！'),
    text.lastIndexOf('？')
  )
  return cut + 1 >= minLength ? text.slice(0, cut + 1).trim() : text
}

export function clampPreviewBody(text: string): string {
  const trimmed = text.replace(/\s+/g, ' ').trim()
  if (!trimmed) return ''
  const complete = /[.!?。！？]$/.test(trimmed)
  if (!/\s/.test(trimmed)) {
    if (trimmed.length < PREVIEW_CHAR_LIMIT || (trimmed.length === PREVIEW_CHAR_LIMIT && complete)) return trimmed
    return trimToSentence(trimmed.slice(0, PREVIEW_CHAR_LIMIT), Math.floor(PREVIEW_CHAR_LIMIT * 0.5))
  }
  const words = trimmed.split(' ')
  if (words.length < PREVIEW_WORD_LIMIT || (words.length === PREVIEW_WORD_LIMIT && complete)) return trimmed
  const sliced = words.slice(0, PREVIEW_WORD_LIMIT).join(' ')
  return trimToSentence(sliced, Math.floor(sliced.length * 0.5))
}

/** The UI has already resolved the language, including first-visit detection. */
export function previewArticleLanguage(uiLang: string): UiLanguageCode {
  return normalizeUiLanguage(uiLang) ?? (articleLanguageName(uiLang) === 'Traditional Chinese' ? 'zh-tw' : 'en')
}

const TONE_NOTES: Record<UiLanguageCode, string> = {
  en: 'Write in clear, friendly business English.',
  'zh-tw': traditionalArticleStyle(),
  'zh-cn': 'Write in natural Simplified Chinese with clear, practical phrasing.',
  jp: 'Write in natural, polite Japanese business blog tone (です・ます調) familiar to Japanese readers.',
  kr: 'Write in natural, polite Korean blog tone (해요체) familiar to Korean readers.',
  th: 'Write in natural, polite Thai business blog tone familiar to Thai small-business owners.',
  ms: 'Write in natural Malaysian Malay with everyday Malaysian business phrasing.',
  vi: 'Write in natural Vietnamese with clear, friendly local business phrasing.',
  id: 'Write in natural Indonesian with warm, practical everyday business phrasing.',
  tl: 'Write in natural conversational Filipino familiar to readers in the Philippines.'
}

export function previewTextLocalization(lang: UiLanguageCode) {
  return { languageName: uiLanguage(lang)!.name, toneNote: TONE_NOTES[lang] }
}

/**
 * Localization instruction for the /scan sample cover photo based on the visitor's IP country code.
 * Empty string when no valid country code was detected.
 */
export function previewPhotoLocalization(rawCountry: string | null | undefined): string {
  const code = cleanCountry(rawCountry)
  if (!code) return ''
  const name = countryName(code)
  return `localized for ${name}: any people shown should look like local people from ${name} with natural local facial features, skin tone, and hair color, in an everyday ${name} setting`
}

export interface ScanPreviewArticle {
  title: string
  body: string
  image: string | null
  imageAlt: string
}
