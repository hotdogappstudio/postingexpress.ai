// Checks the share buttons of the public website: the apps offered, the link that opens each, the address shared.
// Run: npm run test:share
import { build } from 'esbuild'
import { pathToFileURL } from 'node:url'
import { mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import assert from 'node:assert/strict'
import { encode } from 'uqr'

const out = join(mkdtempSync(join(tmpdir(), 'share-')), 'bundle.mjs')
await build({ stdin: { contents: "export * from './shared/utils/shareLinks.ts'; export { SITE_PAGES } from './shared/utils/sitePages.ts'; export { builtUiLanguages } from './shared/utils/uiLanguages.ts'", resolveDir: process.cwd(), loader: 'ts' }, bundle: true, format: 'esm', platform: 'node', outfile: out, logLevel: 'error' })
const { SHARE_APPS, publicPagePath, shareAddress, shareLink, qrPath, SITE_PAGES, builtUiLanguages } = await import(pathToFileURL(out).href)

const site = 'https://www.postingexpress.ai'

// ---------- The apps ----------
assert.deepEqual(SHARE_APPS.map(a => a.id), ['whatsapp', 'line', 'facebook', 'x', 'linkedin', 'wechat', 'naver', 'email'], 'the apps the owner chose, in this order')
assert.ok(!SHARE_APPS.some(a => /telegram|discord/i.test(a.id + a.name)), 'Telegram and Discord are left out on purpose')
assert.deepEqual(SHARE_APPS.filter(a => a.opens === 'code').map(a => a.id), ['wechat'], 'only WeChat is shared by scanning a code')
assert.deepEqual(SHARE_APPS.filter(a => a.opens === 'mail').map(a => a.id), ['email'])
console.log('✓ the apps')

// ---------- Which page is shared ----------
assert.equal(publicPagePath('/'), '/')
assert.equal(publicPagePath('/pricing'), '/pricing')
assert.equal(publicPagePath('/pricing/'), '/pricing', 'a slash at the end is the same page')
assert.equal(publicPagePath('/learn?level=beginner'), '/learn', 'what follows a ? is not part of the page')
assert.equal(publicPagePath('/pricing#faq'), '/pricing')
assert.equal(publicPagePath('/learn/what-is-seo'), '/learn/what-is-seo', 'a Learn guide is a public page')
assert.equal(publicPagePath('/tools/robots-checker'), '/tools/robots-checker')
for (const page of SITE_PAGES) assert.equal(publicPagePath(page.path), page.path, `${page.path} is shared as itself`)
for (const hidden of ['/login', '/scan', '/app', '/app/billing', '/app/report/abc', '/join/some-token', '/reset-password', '/payment/success', '/admin', '/no-such-page']) {
  assert.equal(publicPagePath(hidden), null, `${hidden} is not a public page`)
}

assert.equal(shareAddress(site, '/', 'en'), site, 'the home page has no slash at the end')
assert.equal(shareAddress(site, '/pricing', 'en'), `${site}/pricing`)
assert.equal(shareAddress(site, '/login', 'en'), site, 'a page that is not public shares the home page')
assert.equal(shareAddress(site, '/app/report/abc?token=secret', 'en'), site, 'nothing of a private address is ever shared')
for (const language of builtUiLanguages()) {
  if (language.code === 'en') continue
  const code = language.code
  assert.equal(publicPagePath(`/${code}`), '/')
  assert.equal(publicPagePath(`/${code}/pricing`), '/pricing')
  assert.equal(shareAddress(site, `/${code}/pricing`, code), `${site}/${code}/pricing`, `${language.name}: the page is shared in the reader's language`)
  assert.equal(shareAddress(site, `/${code}`, code), `${site}/${code}`)
  assert.equal(shareAddress(site, `/${code}/learn/what-is-seo?x=1`, code), `${site}/${code}/learn/what-is-seo`)
  assert.equal(shareAddress(site, '/login', code), `${site}/${code}`, `${language.name}: a page that is not public shares the home page in the reader's language`)
}
console.log('✓ which page is shared')

// ---------- The link that opens each app ----------
// A title with every sign that could break a link, and letters that are not Latin.
const page = { url: `${site}/jp/pricing`, title: 'Pricing & plans: 100% "simple"? #1 — 料金プラン' }
const hosts = {
  whatsapp: 'wa.me', line: 'social-plugins.line.me', facebook: 'www.facebook.com', x: 'x.com',
  linkedin: 'www.linkedin.com', naver: 'share.naver.com'
}
for (const app of SHARE_APPS) {
  const link = shareLink(app.id, page)
  if (app.opens === 'code') { assert.equal(link, null, `${app.name} has no link`); continue }
  assert.equal(typeof link, 'string', `${app.name} has a link`)
  assert.ok(!/[\s"<>#]/.test(link), `${app.name}: nothing in the link is left unwritten as a code`)
  const read = new URL(link)
  if (app.opens === 'mail') {
    assert.equal(read.protocol, 'mailto:')
    assert.equal(read.pathname, '', 'the visitor fills in who it goes to')
    assert.equal(read.searchParams.get('subject'), page.title)
    assert.equal(read.searchParams.get('body'), `${page.title}\r\n${page.url}`)
    continue
  }
  assert.equal(read.protocol, 'https:')
  assert.equal(read.host, hosts[app.id], `${app.name} opens its own share page`)
  const values = [...read.searchParams.values()]
  assert.ok(values.some(v => v === page.url || v.endsWith(` ${page.url}`)), `${app.name} is handed the address, whole`)
}
assert.equal(shareLink('whatsapp', page), `https://wa.me/?text=${encodeURIComponent(`${page.title} ${page.url}`)}`)
assert.equal(shareLink('line', page), `https://social-plugins.line.me/lineit/share?url=${encodeURIComponent(page.url)}`)
assert.equal(shareLink('facebook', page), `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(page.url)}`)
assert.equal(shareLink('x', page), `https://x.com/intent/post?url=${encodeURIComponent(page.url)}&text=${encodeURIComponent(page.title)}`)
assert.equal(shareLink('linkedin', page), `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(page.url)}`)
assert.equal(shareLink('naver', page), `https://share.naver.com/web/shareView?url=${encodeURIComponent(page.url)}&title=${encodeURIComponent(page.title)}`)
assert.equal(new URL(shareLink('x', page)).searchParams.get('text'), page.title, 'the title arrives as it was written')
console.log('✓ the link that opens each app')

// ---------- The QR code for WeChat ----------
assert.equal(qrPath([]), '')
assert.equal(qrPath([[false, false], [false, false]]), '')
assert.equal(qrPath([[true]]), 'M0 0h1v1h-1z')
assert.equal(qrPath([[true, true, false, true], [false, false, false, false], [false, true, true, true]]), 'M0 0h2v1h-2zM3 0h1v1h-1zM1 2h3v1h-3z', 'dark squares side by side are one bar')
{
  // The real code of a real address: every dark square is drawn, and nothing else.
  const code = encode(`${site}/zh-tw/learn/what-is-seo`, { ecc: 'M', border: 2 })
  assert.equal(code.data.length, code.size)
  const dark = code.data.flat().filter(Boolean).length
  const drawn = [...qrPath(code.data).matchAll(/M(\d+) (\d+)h(\d+)v1h-\d+z/g)]
  assert.equal(drawn.reduce((sum, bar) => sum + Number(bar[3]), 0), dark)
  for (const [, x, y, width] of drawn) for (let i = 0; i < Number(width); i++) assert.equal(code.data[Number(y)][Number(x) + i], true)
  assert.ok(code.data[0].every(cell => !cell) && code.data.every(row => !row[0]), 'the code has a light edge, which a phone needs to read it')
}
console.log('✓ the QR code for WeChat')

// ---------- The buttons on the page ----------
{
  const buttons = readFileSync('app/components/ShareLinks.vue', 'utf8')
  for (const app of SHARE_APPS) if (app.id !== 'email') assert.match(buttons, new RegExp(`\\b${app.id}: '<`), `${app.name} has its logo`)
  assert.ok(!/api\.qrserver|chart\.googleapis|quickchart/i.test(buttons), 'the QR code is drawn in the browser: the address is not sent to another company')
  for (const file of ['app/components/AppHeader.vue', 'app/components/AppFooter.vue']) assert.match(readFileSync(file, 'utf8'), /<ShareLinks\b/, `${file} shows the share buttons`)
  // The share buttons are plain links: they must not lean on the login with the same companies.
  assert.ok(!/authProviders|startSocialLogin|social-login/.test(buttons + readFileSync('shared/utils/shareLinks.ts', 'utf8').replace(/^\s*\*.*$/gm, '')))
}
console.log('✓ the buttons on the page')

console.log('\nshare: all checks passed')
