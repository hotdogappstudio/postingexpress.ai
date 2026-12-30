import { z } from 'zod'
import { articleLanguageName, traditionalArticleMarket, traditionalArticleStyle } from '../../../shared/utils/articleLanguage'
import { crawlSite, parsePage, type PageData } from '../scan/crawl'
import { MODELS } from '../scan/models'
import { chat } from '../scan/openrouter'

/**
 * Reads what a business sells from its own website: the homepage (fetched fresh), the pages from its latest scan
 * (or a small crawl when it has none), and the product catalogue that Shopify and WooCommerce shops publish.
 * AI then sums it up as a BusinessProfile. Nothing is invented: what isn't on the website stays out.
 */

interface CatalogItem { name: string; type: string; price: string | null }

const PRODUCTISH = /product|collection|shop|store|categor|service|menu|price|course|treatment|about|商品|產品|产品|服務|服务|系列/i

async function getJson(url: string): Promise<unknown> {
  try {
    const r = await safeFetch(url, { timeoutMs: 10_000, maxBytes: 4_000_000 })
    if (r.status !== 200 || !/json/i.test(r.headers.get('content-type') ?? '')) return null
    return JSON.parse(r.body)
  } catch {
    return null
  }
}

/** Shopify's /products.json, or WooCommerce's public Store API. Empty for other platforms. */
async function readCatalog(origin: string): Promise<CatalogItem[]> {
  const shopify = await getJson(`${origin}/products.json?limit=100`) as { products?: { title: string; product_type?: string; tags?: string[] | string; variants?: { price?: string }[] }[] } | null
  if (shopify?.products?.length) {
    return shopify.products.map(p => ({
      name: p.title,
      type: [p.product_type, ...(Array.isArray(p.tags) ? p.tags : (p.tags ?? '').split(','))].map(s => s?.trim()).filter(Boolean).slice(0, 4).join(', '),
      price: p.variants?.[0]?.price ?? null
    }))
  }
  const woo = await getJson(`${origin}/wp-json/wc/store/v1/products?per_page=100`) as { name: string; categories?: { name: string }[]; prices?: { price?: string; currency_minor_unit?: number; currency_code?: string } }[] | null
  if (Array.isArray(woo) && woo.length) {
    return woo.map(p => ({
      name: p.name.replace(/<[^>]+>/g, ''),
      type: (p.categories ?? []).map(c => c.name).slice(0, 3).join(', '),
      price: p.prices?.price ? `${(Number(p.prices.price) / 10 ** (p.prices.currency_minor_unit ?? 2)).toFixed(2)} ${p.prices.currency_code ?? ''}`.trim() : null
    }))
  }
  return []
}

type PageLike = Pick<PageData, 'url' | 'title' | 'metaDescription' | 'headings' | 'text'>

async function readPages(host: string, scanned: PageLike[]): Promise<{ origin: string; pages: PageLike[] }> {
  if (scanned.length >= 3) {
    let home: PageLike | null = null
    try {
      const r = await safeFetch(scanned[0]!.url)
      if (r.status < 400) home = parsePage(r.body, r.url, r.status, 0, { redirects: r.redirects, ms: r.ms, bytes: r.bytes })
    } catch { /* the scanned copy of the homepage is used instead */ }
    const origin = new URL(home?.url ?? scanned[0]!.url).origin
    return { origin, pages: home ? [home, ...scanned.slice(1)] : scanned }
  }
  const crawl = await crawlSite(host, { maxPages: 15, maxLinkChecks: 0 })
  return { origin: crawl.origin, pages: crawl.pages.filter(p => p.status < 400) }
}

const profileSchema = z.object({
  summary: z.string(),
  businessType: z.string(),
  offerings: z.array(z.object({ name: z.string(), kind: z.enum(['product', 'service', 'category']), detail: z.string() })),
  audience: z.string(),
  sellingPoints: z.array(z.string()),
  suggestedCoreProduct: z.string(),
  voice: z.string(),
  serviceArea: z.string(),
  themes: z.array(z.string()),
  language: z.string()
})

/**
 * `scanned`: the pages already read of the website, the home page first (from its latest full scan or its content
 * reading). With fewer than three, the website is read here.
 * `deadline`: a moment (as Date.now()) after which the caller has no use for the answer (see chat). Left out: no limit.
 */
export async function readBusinessProfile(host: string, scanned: PageLike[], market: { country: string; language: string } | null, deadline?: number): Promise<{ profile: BusinessProfile; cost: number }> {
  const { origin, pages } = await readPages(host, scanned)
  const catalog = await readCatalog(origin)
  const [home, ...rest] = pages
  const picked = [home!, ...rest.filter(p => PRODUCTISH.test(p.url)), ...rest.filter(p => !PRODUCTISH.test(p.url))].slice(0, 18)
  const pageNotes = picked.map((p, i) => ({
    url: p.url,
    title: p.title,
    description: p.metaDescription,
    headings: p.headings.filter(h => h.level <= 3).slice(0, 10).map(h => h.text),
    text: p.text.slice(0, i === 0 ? 1500 : 500)
  }))

  const language = articleLanguageName(market?.language, market?.country)
  const traditional = traditionalArticleMarket(market?.country) || language === 'Traditional Chinese'
  const res = await chat({
    usage: { section: 'content', step: 'profile' },
    model: MODELS.articlePlanner, schema: profileSchema, schemaName: 'business_profile', temperature: 0.2, maxTokens: 2500, deadline,
    system: `You read small-business websites and describe, accurately and briefly, what the business sells and to whom. Use only what the website shows. Never guess prices, locations or claims that are not there.
${traditional ? 'For article themes:' : 'For any Traditional Chinese or Cantonese source, suggest "Traditional Chinese" as the language. For those themes:'} ${traditionalArticleStyle(market?.country)}`,
    prompt: `Website: ${host}${market ? ` (market ${market.country}, language ${language})` : ''}

Pages (homepage first):
${JSON.stringify(pageNotes)}

${catalog.length ? `Product catalogue (${catalog.length} items${catalog.length > 120 ? ', first 120 shown' : ''}):\n${JSON.stringify(catalog.slice(0, 120))}` : 'No product catalogue was published.'}

Describe this business in English:
- summary: 2–3 plain sentences on what it sells and what makes it different.
- businessType: a few words, e.g. "online baby products shop" or "beauty salon".
- offerings: up to 12 main products, product lines, categories or services, most important first, each with a one-line detail
  (what it is, and the price range only if the data shows prices).
- audience: who the customers seem to be, in one sentence.
- sellingPoints: up to 5 reasons to buy from them that the website itself states (delivery, warranty, materials...).
- suggestedCoreProduct: the product or service line this business seems to depend on most, in a few words.
- voice: 2 sentences on the brand voice and tone the website uses (for example caring, modern, expert), judged from its own wording.
- serviceArea: where it serves customers (cities, countries, online delivery), only if the website says so; otherwise an empty string.
- themes: 8 to 14 short topic themes (2-6 words each) that articles for this business should keep coming back to, such as product
  categories, brands it sells, buying guides, customer worries. Write them in ${traditional ? 'Traditional Chinese' : 'the language customers search in'}.
- language: ${traditional ? 'set to "Traditional Chinese"' : 'the main language customers read the website in, in English, e.g. "English" or "Traditional Chinese"'}.`
  })
  const d = res.data
  return {
    profile: {
      summary: d.summary.trim(),
      businessType: d.businessType.trim(),
      offerings: d.offerings.slice(0, 12),
      audience: d.audience.trim(),
      sellingPoints: d.sellingPoints.slice(0, 5),
      suggestedCoreProduct: d.suggestedCoreProduct.trim(),
      voice: d.voice.trim(),
      serviceArea: d.serviceArea.trim(),
      themes: d.themes.map(t => t.trim()).filter(Boolean).slice(0, 14),
      language: traditional ? 'Traditional Chinese' : articleLanguageName(d.language),
      source: { pages: picked.length, products: catalog.length }
    },
    cost: res.cost
  }
}
