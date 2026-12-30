/**
 * What a person typed as their website, down to the name itself, before it is judged: no `https://`, no `www.`, no
 * page after the name. Forgiving about what a phone keyboard does to an address:
 *   - a space inside it ("myshop. com", "my shop.com"): a phone adds one after a dot
 *   - wide letters and dots from a Chinese, Japanese or Korean keyboard ("ｍｙｓｈｏｐ。ｃｏｍ")
 *   - a comma where the dot goes ("myshop,com"), two dots, a dot at the start or the end
 *   - a slash or the colon missing from the start ("https:/myshop.com", "https//myshop.com")
 */
function typedName(input: string) {
  const typed = input.normalize('NFKC').replace(/[。｡]/g, '.').replace(/\s+/g, '')
  const name = typed.replace(/^https?:?\/+/i, '').replace(/^www\./i, '').split(/[/?#]/)[0]!.toLowerCase()
  return name.replace(/,/g, '.').replace(/\.{2,}/g, '.').replace(/^\.|\.$/g, '')
}

/** The website a person typed, as its bare name: `https://www.Shop.com/page` becomes `shop.com`. Empty when it cannot be a website. */
export function cleanDomain(input: string) {
  const cleaned = typedName(input)
  // An email address has a dot and no spaces, so without this check "you@shop.com" would pass as a website.
  if (!cleaned || cleaned.includes('@') || !cleaned.includes('.')) return ''
  return cleaned
}

/** True when the typed value looks like an email, not a website (common mix-up on the free-check form). */
export function looksLikeEmail(input: string) {
  return input.trim().includes('@')
}

/**
 * Why a typed website is refused, so the form can say what to change and not the same sentence every time:
 *   - `empty`: nothing was typed
 *   - `email`: an email address
 *   - `ending`: a name with no ending ("myshop"). `example` is that name with one added ("myshop.com")
 * Null when the website is fine.
 */
export function domainProblem(input: string): { reason: 'empty' | 'email' | 'ending'; example: string } | null {
  if (cleanDomain(input)) return null
  if (looksLikeEmail(input)) return { reason: 'email', example: '' }
  const name = typedName(input)
  if (!name) return { reason: 'empty', example: '' }
  // Only a plain name is shown back with an ending. Anything else gets the usual example.
  return { reason: 'ending', example: /^[\p{L}\p{N}-]{2,40}$/u.test(name) ? `${name}.com` : '' }
}
