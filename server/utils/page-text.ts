// Turning the bytes of a page into text. No imports, so the tests load this file alone.

/**
 * The text of a page, read in the text format it is written in. Older Korean and Japanese websites use EUC-KR,
 * EUC-JP or Shift_JIS, and read as UTF-8 every letter of theirs is broken. As in a browser, the content-type header
 * comes first, then the <meta charset> near the top of the page (or the encoding in an XML file's first line).
 * A page whose bytes are proper UTF-8 is always read as UTF-8: some websites name an old format they no longer use.
 */
export function decodePage(raw: Uint8Array, contentType: string | null): string {
  const utf8 = new TextDecoder('utf-8').decode(raw)
  // The very last letter may be cut in half, because safeFetch stops reading a page that is too long.
  if (!utf8.slice(0, -1).includes('\uFFFD')) return utf8
  const top = new TextDecoder('latin1').decode(raw.subarray(0, 4096))
  const named = contentType?.match(/charset\s*=\s*["']?([\w.:-]+)/i)?.[1]
    ?? top.match(/<meta\b[^>]*\bcharset\s*=\s*["']?\s*([\w.:-]+)/i)?.[1]
    ?? top.match(/^\s*<\?xml\b[^>]*\bencoding\s*=\s*["']([\w.:-]+)/i)?.[1]
  if (!named) return utf8
  try {
    return new TextDecoder(named).decode(raw)
  } catch {
    return utf8 // A name no decoder knows.
  }
}
