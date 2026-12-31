/**
 * The facts about the company behind the website, written once.
 *
 * People read them on the Contact and About pages, and search engines read them in the structured data that is on
 * every page (app/app.vue). Google decides who a company is, and whether to show a panel about it beside the search
 * results, from facts that say the same thing everywhere: on the website, in the structured data, and on the
 * company's profiles on other websites. So a fact is changed here and nowhere else.
 *
 * Everything here is plain data with nothing else in it, so it can be tested on its own (scripts/test-website.mjs).
 */
export const COMPANY = {
  /** Always with ".ai", the same everywhere, so search engines read one name. SEOExpress.ai is its sister website, not a second name. */
  name: 'PostingExpress.ai',
  description: 'PostingExpress.ai turns one idea into social media posts for each country and social network in Asia. The business owner approves every post.',
  /** The year and place on the About page. */
  founded: '2024',
  foundedIn: 'Hong Kong',
  /** A square picture in /public. Google asks for at least 112 × 112. */
  logo: { path: '/PostingExpress.ai_logo.png', width: 1024, height: 1024 },
  /**
   * The name as a picture, for the top left corner of an email (the owner, 30 December 2026: "all our EDM boardcast
   * shall have our logo"). `width` and `height` are the size it is shown at; the file in /public is three times that,
   * so it stays sharp on a phone, and has a white background, so the dark letters can be read in a mail app's dark mode.
   */
  emailLogo: { path: '/email-logo.png', width: 140, height: 20 },
  office: {
    street: '17/F, Singga Commercial Centre, 148 Connaught Rd W',
    /** Left empty when the street line already ends at the city (no separate district). */
    district: '',
    city: 'Hong Kong',
    /** Hong Kong has no postal codes. */
    country: 'HK'
  },
  phone: '+852 3468 4886',
  /** The two addresses on the Contact page that a customer writes to. */
  salesEmail: 'hello@postingexpress.ai',
  supportEmail: 'support@postingexpress.ai',
  /** The languages the team replies in, as the Contact page says. */
  replyLanguages: ['en', 'zh', 'ja', 'ko'],
  /**
   * The company's own pages on other websites, as full addresses: its LinkedIn company page, Facebook page, X,
   * YouTube, Crunchbase, Wikidata. Search engines are told these are the same company ("sameAs"), which is what ties
   * the website to what they know from elsewhere. Only pages the company runs itself, each of which names
   * https://www.postingexpress.ai as its website. Empty until those pages exist: a made-up or wrong address is worse than none.
   */
  profiles: [] as string[]
}

/**
 * The logo of an email, as HTML: a picture with its size written out (Outlook on Windows shows a picture without one
 * full size) that leads to the home page. `site` is the website's public address, without which a mail app cannot
 * find the picture. A mail app that does not load pictures shows the name instead.
 */
export function emailLogoHtml(site: string): string {
  const home = site.replace(/\/+$/, '')
  const { path, width, height } = COMPANY.emailLogo
  return `<a href="${home}" style="text-decoration:none"><img src="${home}${path}" width="${width}" height="${height}" alt="${COMPANY.name}" style="display:block;width:${width}px;height:${height}px;border:0"></a>`
}

/** The office as one line, the way it is shown on the Contact page. */
export function companyAddressLine(): string {
  const { street, district, city } = COMPANY.office
  return [street, district, city].filter(Boolean).join(', ')
}

/** The name the company goes by in the structured data. Every page that mentions the company points at this one name. */
export const organizationId = (site: string) => `${site}/#organization`

/** The company, as search engines read it (schema.org Organization). `site` is the website's address without a slash at the end. */
export function organizationLd(site: string): Record<string, unknown> {
  const logoId = `${site}/#logo`
  return {
    '@type': 'Organization',
    '@id': organizationId(site),
    name: COMPANY.name,
    url: site,
    logo: { '@type': 'ImageObject', '@id': logoId, url: `${site}${COMPANY.logo.path}`, width: COMPANY.logo.width, height: COMPANY.logo.height, caption: COMPANY.name },
    image: { '@id': logoId },
    description: COMPANY.description,
    foundingDate: COMPANY.founded,
    foundingLocation: { '@type': 'Place', name: COMPANY.foundedIn },
    address: {
      '@type': 'PostalAddress',
      streetAddress: COMPANY.office.street,
      ...(COMPANY.office.district ? { addressLocality: COMPANY.office.district } : {}),
      addressRegion: COMPANY.office.city,
      addressCountry: COMPANY.office.country
    },
    telephone: COMPANY.phone,
    email: COMPANY.salesEmail,
    contactPoint: [
      { '@type': 'ContactPoint', contactType: 'customer support', email: COMPANY.supportEmail, telephone: COMPANY.phone, availableLanguage: COMPANY.replyLanguages },
      { '@type': 'ContactPoint', contactType: 'sales', email: COMPANY.salesEmail, availableLanguage: COMPANY.replyLanguages }
    ],
    // Left out while there are none: an empty list says nothing.
    ...(COMPANY.profiles.length ? { sameAs: [...COMPANY.profiles] } : {})
  }
}

/**
 * For the About and Contact pages: tells search engines that the page is about the company itself. The About page is
 * the one Google is meant to take as the company's own account of who it is.
 * `url` is the page's full address in the language it is shown in.
 */
export function companyPageLd(site: string, type: 'AboutPage' | 'ContactPage', url: string, seo: { title: string, description: string }): Record<string, unknown> {
  return {
    '@context': 'https://schema.org',
    '@type': type,
    url,
    name: seo.title,
    description: seo.description,
    isPartOf: { '@id': `${site}/#website` },
    about: { '@id': organizationId(site) },
    mainEntity: { '@id': organizationId(site) }
  }
}
