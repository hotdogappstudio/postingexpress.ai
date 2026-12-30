import { z } from 'zod'
import { cleanCountry } from '../../../shared/utils/countries'
import { clampPreviewBody, previewArticleLanguage, previewCacheLanguage, type ScanPreviewArticle } from '../../../shared/utils/scanPreviewArticle'

const query = z.object({
  domain: z.string().max(300).transform(cleanDomain).pipe(z.string().min(1, { error: 'Please enter a website address like yourshop.com' })),
  lang: z.string().max(40).default('en')
})

// One sample per website, selected language and cover country for seven days. A reload, or a second visitor
// from the same country checking the same website, gets the sample already written and is not billed again.
const KEEP_MS = 7 * 24 * 60 * 60_000
const recent = new Map<string, { at: number; preview: Promise<ScanPreviewArticle | null> }>()

async function readSaved(domain: string, lang: string, country: string): Promise<ScanPreviewArticle | null> {
  const { data, error } = await useAdminSupabase()
    .from('scan_previews')
    .select('title, body, image_alt, image_type, image_base64, created_at')
    .eq('domain', domain)
    .eq('lang', lang)
    .eq('country', country)
    .maybeSingle()
  if (error || !data) {
    if (error) console.warn('[scan-preview] read', error.message)
    return null
  }
  if (Date.now() - Date.parse(data.created_at) >= KEEP_MS) return null
  if (!data.image_base64 || !data.image_type) return null
  return {
    title: data.title,
    body: clampPreviewBody(data.body),
    image: `data:${data.image_type};base64,${data.image_base64}`,
    imageAlt: data.image_alt || data.title
  }
}

async function saveSample(domain: string, lang: string, country: string, preview: ScanPreviewArticle) {
  if (!preview.image) return
  const match = preview.image.match(/^data:(image\/[a-z+.-]+);base64,(.+)$/i)
  if (!match) return
  const { error } = await useAdminSupabase().from('scan_previews').upsert({
    domain,
    lang,
    country,
    title: preview.title,
    body: preview.body,
    image_alt: preview.imageAlt,
    image_type: match[1]!.toLowerCase(),
    image_base64: match[2],
    created_at: new Date().toISOString()
  })
  if (error) console.warn('[scan-preview] save', error.message)
}

/**
 * Public: a short AI article sample on the free homepage check (/scan), under 100 words, with one new cover photo
 * at 320 pixels. The country hint is only for the photo, never the language.
 * The full article is still written only after the visitor starts the trial. Rate limited. Cost is recorded as
 * `scan_preview`. `preview` is null when the website could not be read or the sample could not be written.
 */
export default defineEventHandler(async (event): Promise<{ preview: ScanPreviewArticle | null }> => {
  rateLimit(event, 'quick-article', 4, 10 * 60_000)
  const { domain, lang: uiLang } = validateQuery(event, query)
  const country = cleanCountry(getRequestHeader(event, 'x-vercel-ip-country') || getRequestHeader(event, 'cf-ipcountry'))
  const lang = previewArticleLanguage(uiLang)
  const cacheLang = previewCacheLanguage(lang)
  setResponseHeader(event, 'Cache-Control', 'no-store')
  setResponseHeader(event, 'Vary', 'x-vercel-ip-country, cf-ipcountry')
  const respond = (preview: ScanPreviewArticle | null) => {
    if (preview?.image) setResponseHeader(event, 'Cache-Control', 'private, max-age=1800')
    return { preview }
  }

  const key = `${domain}|${cacheLang}|${country}`
  const now = Date.now()
  const kept = recent.get(key)
  if (kept && now - kept.at < KEEP_MS) return respond(await kept.preview)

  const saved = await readSaved(domain, cacheLang, country)
  if (saved) {
    recent.set(key, { at: now, preview: Promise.resolve(saved) })
    return respond(saved)
  }

  await ipLimit(event, 'quick-article', 8, 60 * 60_000)
  // Load the writer only after the address is checked. A missing picture engine must not turn a bad address into a crash.
  let writer: typeof import('../../services/scan/previewArticle')
  try {
    writer = await import('../../services/scan/previewArticle')
  } catch (err) {
    console.warn('[scan-preview] load', (err as Error).message)
    return { preview: null }
  }
  if (!await writer.previewSpendAllows()) return { preview: null }

  if (recent.size >= 200) for (const [k, value] of recent) if (now - value.at >= KEEP_MS || recent.size >= 200) recent.delete(k)
  const preview = writer.previewArticle(domain, lang, country).then(async (result) => {
    if (result?.image) await saveSample(domain, cacheLang, country, result)
    return result
  }).catch((err) => {
    console.warn('[scan-preview]', domain, (err as Error).message)
    return null
  })
  recent.set(key, { at: now, preview })
  const result = await preview
  // A failure, or a sample with no new photo, is not kept, so the next visit can try again.
  if (!result?.image) recent.delete(key)
  return respond(result)
})
