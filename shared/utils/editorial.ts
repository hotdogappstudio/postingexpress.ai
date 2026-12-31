/**
 * Named credit behind Learn guides, research pilots and About.
 * Collective byline (not a personal name) until the owner publishes individual people.
 */
import { phrase } from './phrases'
import { COMPANY, organizationId } from './company'

export interface EditorialPerson {
  /** Stable id for schema (@id). */
  id: string
  name: string
  jobTitle: string
  /** Short bio shown on About and the editorial page. */
  bio: string
  /** Path under /public, or empty until a photo exists. */
  imagePath: string
  /** Public profile URLs (LinkedIn, etc.). Empty is better than a guess. */
  sameAs: string[]
  email?: string
}

/** Collective research / editorial credit used on Learn bylines and About. */
export const EDITORIAL_LEAD: EditorialPerson = {
  id: 'research-team',
  name: 'PostingExpress research team',
  jobTitle: phrase('Research and editorial team'),
  bio: phrase('The PostingExpress research team edits the Learn guides and original HTTP research pilots. We check that every public statistic names its source, and we publish methods and sample sizes with each study.'),
  imagePath: '',
  sameAs: [],
  email: COMPANY.salesEmail
}

/** Everyone shown on About / editorial pages (lead first). */
export const EDITORIAL_TEAM: EditorialPerson[] = [EDITORIAL_LEAD]

export const editorialPersonId = (site: string, person: EditorialPerson) => `${site}/#${person.id}`

/** schema.org Organization for the research team (collective byline). */
export function personLd(site: string, person: EditorialPerson): Record<string, unknown> {
  return {
    '@type': 'Organization',
    '@id': editorialPersonId(site, person),
    name: person.name,
    description: person.bio,
    parentOrganization: { '@id': organizationId(site) },
    url: `${site}/about`,
    ...(person.email ? { email: person.email } : {}),
    ...(person.imagePath ? { logo: `${site}${person.imagePath}` } : {}),
    ...(person.sameAs.length ? { sameAs: [...person.sameAs] } : {})
  }
}

/** Article author block pointing at the research team. */
export function articleAuthorLd(site: string): Record<string, unknown> {
  return personLd(site, EDITORIAL_LEAD)
}
