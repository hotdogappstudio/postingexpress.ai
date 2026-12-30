// Temporary link audit: crawls server-rendered public pages and checks every <a href>.
import { parse } from 'node-html-parser'

const BASE = process.env.BASE || 'http://localhost:3000'
const START = [
  '/', '/about', '/cancellation-policy', '/careers', '/contact', '/customer-stories', '/dashboard',
  '/forgot-password', '/free-check', '/how-it-works', '/integrations', '/languages', '/login',
  '/pricing', '/privacy', '/reset-password', '/results', '/scan', '/terms',
  '/learn/shopify-guide', '/learn/what-is-geo', '/learn/what-is-seo', '/learn/wix-guide', '/learn/wordpress-guide'
]

const pages = new Map()
async function load(path) {
  if (pages.has(path)) return pages.get(path)
  const p = (async () => {
    try {
      const res = await fetch(BASE + path, { redirect: 'manual' })
      const html = res.status === 200 ? await res.text() : ''
      const root = html ? parse(html) : null
      const ids = new Set(root ? root.querySelectorAll('[id]').map(e => e.id) : [])
      return { status: res.status, location: res.headers.get('location'), root, ids }
    } catch (e) {
      return { status: 'ERR ' + e.message, ids: new Set() }
    }
  })()
  pages.set(path, p)
  return p
}

const external = new Map()
async function checkExternal(url) {
  if (external.has(url)) return external.get(url)
  const p = (async () => {
    const opts = { redirect: 'follow', signal: AbortSignal.timeout(15000), headers: { 'user-agent': 'Mozilla/5.0 link-audit' } }
    try {
      let res = await fetch(url, { ...opts, method: 'HEAD' })
      if (res.status >= 400) res = await fetch(url, { ...opts, method: 'GET' })
      return res.status
    } catch (e) {
      return 'ERR ' + (e.cause?.code || e.message)
    }
  })()
  external.set(url, p)
  return p
}

const rows = []
for (const from of START) {
  const page = await load(from)
  if (page.status !== 200) { rows.push({ from, text: '(page itself)', href: from, result: `HTTP ${page.status} ${page.location || ''}` }); continue }
  for (const a of page.root.querySelectorAll('a')) {
    const href = a.getAttribute('href')
    const text = a.text.replace(/\s+/g, ' ').trim().slice(0, 60) || a.getAttribute('aria-label') || '(no text)'
    const target = a.getAttribute('target')
    const rel = a.getAttribute('rel') || ''
    let result = 'OK'
    if (href == null || href === '' || href === '#' || href.startsWith('javascript:')) result = 'DUMMY href'
    else if (href.startsWith('mailto:') || href.startsWith('tel:')) result = 'OK (mailto/tel)'
    else if (/^https?:/.test(href) && !href.startsWith(BASE)) {
      const s = await checkExternal(href)
      result = typeof s === 'number' && s < 400 ? `OK ext ${s}` : `EXTERNAL ${s}`
    } else {
      const url = new URL(href, BASE + from)
      const dest = await load(url.pathname)
      if (dest.status !== 200) result = `HTTP ${dest.status}${dest.location ? ' -> ' + dest.location : ''}`
      else if (url.hash && !dest.ids.has(decodeURIComponent(url.hash.slice(1)))) result = `MISSING ANCHOR ${url.hash}`
    }
    if (target === '_blank' && !rel.includes('noopener') && /^https?:/.test(href || '')) result += ' (no rel=noopener)'
    rows.push({ from, text, href, result })
  }
}

const bad = rows.filter(r => !r.result.startsWith('OK') || r.result.includes('noopener'))
console.log(`Checked ${rows.length} links on ${START.length} pages; ${bad.length} problems.\n`)
for (const r of bad) console.log(`${r.from}\t"${r.text}"\t${r.href}\t${r.result}`)
console.log('\nUnique internal targets:')
for (const [p, v] of pages) console.log(`  ${p}\t${(await v).status}`)
console.log('\nExternal targets:')
for (const [u, v] of external) console.log(`  ${u}\t${await v}`)
