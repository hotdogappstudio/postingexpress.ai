export const articleStatusTone: Record<ArticleStatus, string> = {
  planned: 'bg-sky-100 text-sky-700',
  writing: 'bg-violet-100 text-violet-700',
  draft: 'bg-amber-100 text-amber-800',
  publishing: 'bg-violet-100 text-violet-700',
  published: 'bg-emerald-100 text-emerald-700',
  failed: 'bg-rose-100 text-rose-700'
}

/** What the owner cares about: is it on the website yet? Everything not published is scheduled for its date. */
export const isPublished = (a: Pick<Article, 'status'>) => a.status === 'published'

/** Where a scheduled article is at, shown next to the Scheduled label. */
export const articleStage: Record<ArticleStatus, string> = {
  planned: phrase('Not written yet'),
  writing: phrase('Writing…'),
  draft: phrase('Written, ready to post'),
  publishing: phrase('Publishing…'),
  published: phrase('Published'),
  failed: phrase('Needs attention')
}
