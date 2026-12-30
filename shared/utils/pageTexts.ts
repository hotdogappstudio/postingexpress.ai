import { faqText } from '../pages/faq'
import { homeText } from '../pages/home'
import type { PageTextDef } from './pageText'
import { cleanPagePath } from './sitePages'

/**
 * Every public page whose visible text staff can change in the admin area (Website → Pages → Text), each with its
 * list of text from shared/pages/. A page that is not here yet shows the text written in its own file.
 *
 * Only the server and the tests look pages up here. A public page imports its own list directly, so a visitor's
 * browser never downloads the text of pages they did not open.
 *
 * One page per line, and never two on the line that starts with `export const`: Nuxt finds the names that need no
 * import line by reading each file's `export` lines, and a comma on that line makes it lose `pageTextDef` below,
 * which the server uses without an import line (`npx nuxi typecheck` then says "Cannot find name 'pageTextDef'").
 */
export const PAGE_TEXTS: readonly PageTextDef[] = [
  homeText,
  faqText
]

export const pageTextDef = (path: string): PageTextDef | undefined => {
  const clean = cleanPagePath(path)
  return PAGE_TEXTS.find(d => d.path === clean)
}
