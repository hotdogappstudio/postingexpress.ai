/**
 * Checks that moving text into the language files did not change what a page says.
 *
 * It asks the running website for each page as a visitor gets it (the HTML the server sends), keeps only what a person
 * reads (the words on the page, plus hints, labels read aloud, picture descriptions, the title and the description),
 * and saves that as one text file per page. Run it before a change and again after: every difference is listed.
 *
 *   node scripts/i18n-snapshot.mjs save <folder>       keep what the pages say now
 *   node scripts/i18n-snapshot.mjs compare <folder>    list what is different from what was kept
 *
 * Options:
 *   --base http://localhost:3000    the website to ask (this is the default)
 *   --prefix /zh-tw                 ask for the pages of one language: /zh-tw/pricing instead of /pricing
 *   --cookie "name=value; …"        send these cookies
 *   --login someone@example.com     log in as this customer first, to read the dashboard. The password is read from
 *                                   I18N_CHECK_PASSWORD, or from the file named in I18N_CHECK_PASSWORD_FILE.
 *   --session <file>                keep the login in this file and use it again on the next run
 *   --dashboard                     the pages of the customer dashboard, instead of the public ones (needs --login)
 *   --paths /app,/app/seo           only these pages
 *   --also /app/report/123          these pages as well as the usual ones
 *
 * Without --paths or --dashboard the pages are the ones in the website's own sitemap, plus the sign-up and login pages.
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

const [mode, folder, ...rest] = process.argv.slice(2)
const option = (name, fallback = '') => {
  const i = rest.indexOf(`--${name}`)
  return i >= 0 && rest[i + 1] ? rest[i + 1] : fallback
}
if (!['save', 'compare'].includes(mode) || !folder) {
  console.error('Use: node scripts/i18n-snapshot.mjs save|compare <folder> [--base URL] [--prefix /zh-tw] [--cookie "…"] [--paths /a,/b]')
  process.exit(2)
}
const base = option('base', 'http://localhost:3000').replace(/\/$/, '')
const prefix = option('prefix').replace(/\/$/, '')
let cookie = option('cookie')

/** Pages that are not in the sitemap on purpose, but that visitors read. */
const EXTRA = ['/login', '/scan', '/forgot-password', '/reset-password', '/verify-email', '/newsletter', '/unsubscribe', '/email-preferences']
/** The customer dashboard. */
const DASHBOARD = ['/app', '/app/seo', '/app/ai-visibility', '/app/traffic', '/app/local', '/app/content', '/app/social', '/app/ads', '/app/pr',
  '/app/reports', '/app/apps', '/app/billing', '/app/settings', '/app/review']

const loginEmail = option('login')
const sessionFile = option('session')
const sleep = ms => new Promise(done => setTimeout(done, ms))
/** Logs in and gives the session cookies. The login page lets one browser try 5 times a minute, so it waits when told to. */
async function logIn() {
  const password = process.env.I18N_CHECK_PASSWORD || (process.env.I18N_CHECK_PASSWORD_FILE ? (await readFile(process.env.I18N_CHECK_PASSWORD_FILE, 'utf8')).trim() : '')
  if (!password) { console.error('Set I18N_CHECK_PASSWORD (or I18N_CHECK_PASSWORD_FILE) to log in.'); process.exit(2) }
  for (let attempt = 1; ; attempt++) {
    const res = await fetch(`${base}/api/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json', origin: base }, body: JSON.stringify({ email: loginEmail, password, remember: true }) })
    if (res.status === 429 && attempt < 8) { await sleep(20_000); continue }
    if (!res.ok) { console.error(`Could not log in as ${loginEmail}: ${res.status} ${(await res.text()).slice(0, 200)}`); process.exit(2) }
    const session = res.headers.getSetCookie().map(c => c.split(';')[0]).join('; ')
    if (sessionFile) await writeFile(sessionFile, session, 'utf8')
    return session
  }
}
const extraCookie = cookie
if (loginEmail) {
  // With --session the login is kept in that file and used again, instead of logging in on every run.
  let session = ''
  if (sessionFile) { try { session = (await readFile(sessionFile, 'utf8')).trim() } catch { /* first run */ } }
  if (session) {
    const still = await fetch(`${base}/api/auth/me`, { headers: { cookie: session } }).then(r => r.ok ? r.json() : null).catch(() => null)
    if (!still?.account) session = ''
  }
  if (!session) session = await logIn()
  cookie = [extraCookie, session].filter(Boolean).join('; ')
}
const entities = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' }
const decode = s => s
  .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
  .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
  .replace(/&([a-z]+);/g, (whole, name) => entities[name] ?? whole)

/** What a person reads on the page, one piece per line, in the order of the page. */
export function readable(html) {
  const head = []
  const title = html.match(/<title>([\s\S]*?)<\/title>/)
  if (title) head.push(`[title] ${decode(title[1]).trim()}`)
  for (const name of ['description', 'og:title', 'og:description', 'twitter:title', 'twitter:description']) {
    const tag = html.match(new RegExp(`<meta[^>]+(?:name|property)="${name}"[^>]*>`))
    const content = tag?.[0].match(/content="([^"]*)"/)
    if (content) head.push(`[${name}] ${decode(content[1]).trim()}`)
  }
  let body = html.slice(Math.max(0, html.indexOf('<body')))
  body = body.replace(/<script[\s\S]*?<\/script>/g, '\n').replace(/<style[\s\S]*?<\/style>/g, '\n').replace(/<!--[\s\S]*?-->/g, '')
  // Words that sit in a tag instead of between tags: hints in boxes, labels read aloud, tooltips, picture descriptions.
  body = body.replace(/<[^>]+>/g, (tag) => {
    const kept = [...tag.matchAll(/\s(placeholder|aria-label|title|alt)="([^"]*)"/g)].filter(m => m[2].trim()).map(m => `[${m[1]}] ${m[2]}`)
    return `\n${kept.join('\n')}\n`
  })
  const lines = decode(body).split('\n').map(l => l.replace(/\s+/g, ' ').trim()).filter(Boolean)
  return [...head, ...lines].join('\n') + '\n'
}

const fileName = path => (path === '/' ? 'home' : path.replace(/^\//, '').replace(/[^a-z0-9-]+/gi, '_')) + '.txt'

async function pagePaths() {
  const given = option('paths')
  if (given) return given.split(',').map(p => p.trim()).filter(Boolean)
  const also = option('also').split(',').map(p => p.trim()).filter(Boolean)
  if (rest.includes('--dashboard')) return [...DASHBOARD, ...also]
  const xml = await (await fetch(`${base}/sitemap.xml`)).text()
  const listed = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => new URL(m[1]).pathname.replace(/\/$/, '') || '/')
  // The sitemap lists every language of a page. The pages of one language are asked for with --prefix.
  const plain = listed.filter(p => !/^\/(zh-(tw|hk|cn)|jp|kr|th|ms|vi|id|tl)(\/|$)/.test(p))
  return [...new Set([...plain, ...EXTRA, ...also])]
}

async function fetchPage(path) {
  const url = `${base}${prefix}${path === '/' && prefix ? '' : path}`
  const res = await fetch(url, { headers: cookie ? { cookie } : {}, redirect: 'manual' })
  if (res.status >= 300 && res.status < 400) return `[redirect ${res.status}] ${res.headers.get('location')}\n`
  if (!res.ok) return `[status ${res.status}]\n`
  return readable(await res.text())
}

const paths = await pagePaths()
await mkdir(folder, { recursive: true })
let different = 0
for (const path of paths) {
  const now = await fetchPage(path)
  const file = join(folder, fileName(path))
  if (mode === 'save') {
    await writeFile(file, now, 'utf8')
    continue
  }
  let kept
  try { kept = await readFile(file, 'utf8') } catch { console.log(`NEW   ${path} (nothing was kept for it)`); different++; continue }
  if (kept === now) continue
  different++
  // A line that is on the page three times and now only twice counts as gone once.
  const without = (from, taken) => {
    const left = new Map()
    for (const l of taken) left.set(l, (left.get(l) ?? 0) + 1)
    return from.filter((l) => { const n = left.get(l) ?? 0; if (n) left.set(l, n - 1); return !n })
  }
  const a = kept.split('\n'), b = now.split('\n')
  const gone = without(a, b), added = without(b, a)
  console.log(`DIFF  ${path}: ${gone.length} line(s) gone, ${added.length} new${!gone.length && !added.length ? ' (same lines, another order)' : ''}`)
  for (const l of gone.slice(0, 6)) console.log(`   - ${l.slice(0, 200)}`)
  for (const l of added.slice(0, 6)) console.log(`   + ${l.slice(0, 200)}`)
}
console.log(mode === 'save' ? `Kept ${paths.length} pages in ${folder}` : different ? `${different} of ${paths.length} pages are different.` : `All ${paths.length} pages say the same as before.`)
if (mode === 'compare' && different) process.exit(1)
