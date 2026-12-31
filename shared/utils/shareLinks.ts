/**
 * The share buttons of the public website (the top bar and the footer, see app/components/ShareLinks.vue): which
 * apps are offered, the link that opens each one, and which address is shared.
 *
 * What is shared is the public page the visitor is on, in their language. A page that is not public (login, the
 * free-trial scan) shares the home page instead: nobody else could open it.
 *
 * These are plain links to each app's own "share" page. They have nothing to do with logging in with Facebook, LINE
 * or Naver (server/utils/social-login.ts), and need no key and no account with any of them.
 *
 * Everything here is plain logic with no database in it, so it can be tested on its own (scripts/test-share.mjs).
 */
import { pageAddress } from './languageLinks'
import { cleanPagePath, isGuidePath, sitePage } from './sitePages'
import { pathWithoutLanguage, type UiLanguageCode } from './uiLanguages'

/**
 * The apps, in the order they are shown. `name` is the app's own name, the same in every language.
 * `opens` says what pressing the button does:
 *   'link'  the app's share page opens in a new tab;
 *   'mail'  the visitor's own email program opens with the message filled in;
 *   'code'  a QR code of the address is shown. WeChat has no share page for websites: a link is passed on there by
 *           scanning it.
 */
export const SHARE_APPS = [
  { id: 'whatsapp', name: 'WhatsApp', opens: 'link' },
  { id: 'line', name: 'LINE', opens: 'link' },
  { id: 'facebook', name: 'Facebook', opens: 'link' },
  { id: 'x', name: 'X', opens: 'link' },
  { id: 'linkedin', name: 'LinkedIn', opens: 'link' },
  { id: 'wechat', name: 'WeChat', opens: 'code' },
  { id: 'naver', name: 'Naver', opens: 'link' },
  { id: 'email', name: 'Email', opens: 'mail' }
] as const

export type ShareApp = typeof SHARE_APPS[number]
export type ShareAppId = ShareApp['id']

/** What is shared: the page's full address and its title. */
export interface SharePage { url: string, title: string }

/**
 * The public page an address shows, as its English address: "/pricing" for "/jp/pricing?plan=growth".
 * Null for a page that is not public.
 */
export function publicPagePath(path: string): string | null {
  const plain = cleanPagePath(pathWithoutLanguage(path))
  return sitePage(plain) || isGuidePath(plain) ? plain : null
}

/**
 * The address the share buttons hand over for the page being shown, in the reader's language:
 * "https://www.postingexpress.ai/jp/pricing". Anything after a "?" is left out, and a page that is not public gives the
 * home page.
 */
export const shareAddress = (site: string, path: string, language: UiLanguageCode): string =>
  pageAddress(site, publicPagePath(path) ?? '/', language)

/** The link that opens an app with the page ready to share. Null for WeChat, which is shared by scanning a code. */
export function shareLink(id: ShareAppId, page: SharePage): string | null {
  const url = encodeURIComponent(page.url)
  const title = encodeURIComponent(page.title)
  switch (id) {
    case 'whatsapp': return `https://wa.me/?text=${encodeURIComponent(`${page.title} ${page.url}`)}`
    case 'line': return `https://social-plugins.line.me/lineit/share?url=${url}`
    case 'facebook': return `https://www.facebook.com/sharer/sharer.php?u=${url}`
    case 'x': return `https://x.com/intent/post?url=${url}&text=${title}`
    case 'linkedin': return `https://www.linkedin.com/sharing/share-offsite/?url=${url}`
    case 'naver': return `https://share.naver.com/web/shareView?url=${url}&title=${title}`
    // An email's line break is written as two signs.
    case 'email': return `mailto:?subject=${title}&body=${encodeURIComponent(`${page.title}\r\n${page.url}`)}`
    case 'wechat': return null
  }
}

/**
 * A QR code as one drawing path, for an <svg> whose viewBox is "0 0 size size". `cells` is the code as rows of
 * dark (true) and light (false) squares. Dark squares next to each other in a row are drawn as one bar.
 */
export function qrPath(cells: readonly (readonly boolean[])[]): string {
  let path = ''
  cells.forEach((row, y) => {
    let x = 0
    while (x < row.length) {
      if (!row[x]) { x++; continue }
      let end = x
      while (end < row.length && row[end]) end++
      path += `M${x} ${y}h${end - x}v1h-${end - x}z`
      x = end
    }
  })
  return path
}
