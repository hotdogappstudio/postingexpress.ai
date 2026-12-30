import type { ArticleStatus } from '../types/content'

/**
 * An article whose text exists: written and waiting, going live, or live. One that is only planned (Autopilot fills
 * the calendar by itself), still being written, or failed is not: the customer has not seen the writer work yet.
 *
 * The dashboard points new customers to the Content tab until their website has one of these (the "Try me" bubble in
 * the left menu, the last step in the bell and the card at the end of a scan report, see useFirstArticle.ts).
 */
export const WRITTEN_ARTICLE_STATUSES: ArticleStatus[] = ['draft', 'publishing', 'published']
export const isWrittenArticle = (a: { status: ArticleStatus }) => WRITTEN_ARTICLE_STATUSES.includes(a.status)
