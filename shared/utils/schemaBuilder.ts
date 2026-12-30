// Builds schema.org JSON-LD for the free schema generator. Empty fields are left out instead of printed as blanks.

export type SchemaKind = 'local-business' | 'faq' | 'article' | 'product'

export interface SchemaFields {
  name: string
  url: string
  description: string
  image: string
  // Local business
  businessType: string
  phone: string
  email: string
  street: string
  city: string
  region: string
  postalCode: string
  country: string
  hours: string
  priceRange: string
  // Article
  headline: string
  author: string
  published: string
  modified: string
  // Product
  brand: string
  price: string
  currency: string
  availability: string
  // FAQ
  faq: { q: string; a: string }[]
}

export const emptyFields = (): SchemaFields => ({
  name: '', url: '', description: '', image: '',
  businessType: 'LocalBusiness', phone: '', email: '', street: '', city: '', region: '', postalCode: '', country: '', hours: '', priceRange: '',
  headline: '', author: '', published: '', modified: '',
  brand: '', price: '', currency: 'USD', availability: 'InStock',
  faq: [{ q: '', a: '' }]
})

/** Removes empty strings, empty arrays and empty objects (recursively), so the output only has real facts. */
function clean<T>(value: T): T | undefined {
  if (Array.isArray(value)) {
    const items = value.map(clean).filter(v => v !== undefined)
    return (items.length ? items : undefined) as T | undefined
  }
  if (value && typeof value === 'object') {
    const entries = Object.entries(value).map(([k, v]) => [k, clean(v)] as const).filter(([, v]) => v !== undefined)
    // An object that only has @type left has nothing to say.
    const meaningful = entries.filter(([k]) => k !== '@type' && k !== '@context')
    return (meaningful.length ? Object.fromEntries(entries) : undefined) as T | undefined
  }
  if (typeof value === 'string') return (value.trim() ? value.trim() : undefined) as T | undefined
  return value
}

/** "Mon-Fri 09:00-18:00" style lines, one per row, to openingHours strings. */
const hoursList = (text: string) => text.split('\n').map(l => l.trim()).filter(Boolean)

export function buildSchema(kind: SchemaKind, f: SchemaFields): Record<string, unknown> {
  const base = { '@context': 'https://schema.org' }
  let body: Record<string, unknown>

  switch (kind) {
    case 'local-business':
      body = {
        '@type': f.businessType || 'LocalBusiness',
        name: f.name, url: f.url, description: f.description, image: f.image,
        telephone: f.phone, email: f.email, priceRange: f.priceRange,
        address: { '@type': 'PostalAddress', streetAddress: f.street, addressLocality: f.city, addressRegion: f.region, postalCode: f.postalCode, addressCountry: f.country },
        openingHours: hoursList(f.hours)
      }
      break
    case 'faq':
      body = {
        '@type': 'FAQPage',
        mainEntity: f.faq.filter(i => i.q.trim() && i.a.trim()).map(i => ({ '@type': 'Question', name: i.q, acceptedAnswer: { '@type': 'Answer', text: i.a } }))
      }
      break
    case 'article':
      body = {
        '@type': 'Article',
        headline: f.headline || f.name, description: f.description, image: f.image, mainEntityOfPage: f.url,
        author: f.author ? { '@type': 'Person', name: f.author } : undefined,
        datePublished: f.published, dateModified: f.modified || f.published
      }
      break
    case 'product':
      body = {
        '@type': 'Product',
        name: f.name, description: f.description, image: f.image,
        brand: f.brand ? { '@type': 'Brand', name: f.brand } : undefined,
        offers: f.price ? { '@type': 'Offer', url: f.url, price: f.price, priceCurrency: f.currency, availability: `https://schema.org/${f.availability}` } : undefined
      }
      break
  }
  return (clean({ ...base, ...body }) ?? base) as Record<string, unknown>
}

/** The text a person pastes into their page. "<" is escaped so field text can never close the script tag early. */
export function toScriptTag(schema: Record<string, unknown>): string {
  return `<script type="application/ld+json">\n${JSON.stringify(schema, null, 2).replace(/</g, '\\u003c')}\n</script>`
}
