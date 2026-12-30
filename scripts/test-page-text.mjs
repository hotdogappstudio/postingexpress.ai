// Locks how a page's bytes become text: older Korean and Japanese websites are not written in UTF-8, and a scan that
// reads them as UTF-8 sees broken letters. Run: node scripts/test-page-text.mjs   (part of npm run test:fixes)
import { build } from 'esbuild'
import { pathToFileURL } from 'node:url'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import assert from 'node:assert/strict'

const out = join(mkdtempSync(join(tmpdir(), 'page-text-')), 'bundle.mjs')
await build({ entryPoints: ['server/utils/page-text.ts'], bundle: true, format: 'esm', platform: 'node', outfile: out, logLevel: 'error' })
const { decodePage } = await import(pathToFileURL(out).href)

// Node writes UTF-8 only, so the old formats are given as their bytes.
const page = (meta, bytes) => Buffer.concat([Buffer.from(`<html><head>${meta}<title>`), Buffer.from(bytes), Buffer.from('</title>')])
const KOREAN = [0xc7, 0xd1, 0xb1, 0xdb] // 한글 in EUC-KR
const JAPANESE_EUC = [0xc6, 0xfc, 0xcb, 0xdc] // 日本 in EUC-JP
const JAPANESE_SJIS = [0x93, 0xfa, 0x96, 0x7b] // 日本 in Shift_JIS

// The format is named in the page alone, as on beplain.co.kr, whose server only says "text/html".
assert.match(decodePage(page('<meta charset="EUC-KR">', KOREAN), 'text/html'), /<title>한글</)
assert.match(decodePage(page('<meta http-equiv="Content-Type" content="text/html; charset=euc-kr">', KOREAN), null), /<title>한글</)
// The server names it.
assert.match(decodePage(page('', JAPANESE_EUC), 'text/html; charset=EUC-JP'), /<title>日本</)
assert.match(decodePage(page('', JAPANESE_SJIS), 'text/html; charset="Shift_JIS"'), /<title>日本</)
// Both do: the server comes first, as in a browser.
assert.match(decodePage(page('<meta charset="shift_jis">', JAPANESE_EUC), 'text/html; charset=EUC-JP'), /<title>日本</)
// An XML file, such as a sitemap, names it in its first line.
assert.match(decodePage(Buffer.concat([Buffer.from('<?xml version="1.0" encoding="EUC-KR"?><a>'), Buffer.from(KOREAN)]), 'text/xml'), /<a>한글/)

// Proper UTF-8 stays UTF-8, whatever the website says about itself.
const utf8 = Buffer.from('<meta charset="EUC-KR"><title>한글 日本</title>')
assert.match(decodePage(utf8, 'text/html; charset=EUC-KR'), /<title>한글 日本</)
// Also when the page was cut off in the middle of its last letter.
assert.match(decodePage(Buffer.from('<meta charset="EUC-KR">한글').subarray(0, -1), 'text/html'), /한/)
// Nothing named, or a name nobody knows: read as before, never an error.
assert.match(decodePage(page('', KOREAN), 'text/html'), /<title>\uFFFD/)
assert.match(decodePage(page('<meta charset="no-such-format">', KOREAN), null), /<title>\uFFFD/)
assert.equal(decodePage(Buffer.alloc(0), null), '')

console.log('page text ok')
