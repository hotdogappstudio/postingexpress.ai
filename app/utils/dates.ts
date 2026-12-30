// The date shown on a Learn guide and in the changelog.
// It is kept apart from app/utils/learn.ts because the server reads that file too (server/routes/llms.txt.get.ts),
// and the reader's language (uiTag, see app/utils/format.ts) is only known on a page.

/** A day ("2026-12-01") as the reader's language writes it. In English: "1 Dec 2026". */
export const formatDate = (iso: string) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString(uiTag('en-GB'), { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
