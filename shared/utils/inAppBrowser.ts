/**
 * Detects common in-app browsers (Facebook, Instagram, LINE, KakaoTalk, etc.) where OAuth and payments often break.
 * Used only in the browser to show an "Open in browser" tip and to move a Google login to the phone's own browser —
 * never to block the page.
 */
export function isInAppBrowser(ua = typeof navigator !== 'undefined' ? navigator.userAgent : '') {
  if (!ua) return false
  return /FBAN|FBAV|FB_IAB|Instagram|Barcelona|Line\/|Line\(|KAKAOTALK|NAVER\(inapp|; wv\)|WebView|MicroMessenger|Snapchat|Twitter|LinkedInApp|Pinterest|TikTok|Bytedance|musical_ly/i.test(ua)
}

/**
 * A page opened with `?continue=google` goes straight on to Google login. It is how a login tapped inside an in-app
 * browser carries on after the page has been opened again in the phone's own browser.
 */
export const CONTINUE_LOGIN_PARAM = 'continue'

/**
 * Google refuses to log people in inside another app's built-in browser (its "disallowed_useragent" error), so a
 * Google login tapped there has to move to the phone's own browser. This gives the address that opens `url` there:
 * Chrome on Android, Safari on an iPhone or iPad with iOS 17 or newer. Null when there is no such address (older
 * iPhones, a page that is not https): the page then tells the visitor how to open their browser by hand.
 *
 * On Android, when Chrome is missing, the in-app browser loads `url` itself instead of showing an error.
 */
export function externalBrowserLink(url: string, ua = typeof navigator !== 'undefined' ? navigator.userAgent : ''): string | null {
  let target: URL
  try {
    target = new URL(url)
  } catch {
    return null
  }
  if (target.protocol !== 'https:') return null
  const rest = `${target.host}${target.pathname}${target.search}`
  if (/Android/i.test(ua)) {
    return `intent://${rest}#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=${encodeURIComponent(target.href)};end`
  }
  const ios = ua.match(/(?:iPhone|iPad|iPod).*? OS (\d+)_/)
  if (ios && Number(ios[1]) >= 17) return `x-safari-https://${rest}`
  return null
}
