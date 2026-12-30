// Looks at every mascot (app/components/mascot: one looking out from behind a box, or a scene of one or two standing
// or playing) on the public pages, on several screen widths and in every language that is switched on, and fails
// when the space a mascot uses is not empty: a letter, a picture, a button or a box is in its way, or it reaches
// past the side of the screen. A mascot is only ever a decoration next to the page, never on top of it.
//
// Needs the website running (npm run dev) and Chrome or Edge on this computer. It costs nothing: it only reads pages.
// Run: npm run check:mascots                                    every page, every language
//      npm run check:mascots -- --page /pricing,/ --lang en,jp  some of them
//      npm run check:mascots -- --shots mascot-shots            also saves a picture of each mascot in that folder
import { spawn } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const arg = (name, fallback) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : fallback }
const site = arg('site', 'http://localhost:3000').replace(/\/$/, '')
const shots = arg('shots', '')
// From a small phone to a wide desktop, with Tailwind's steps (640, 768, 1024, 1280) and the pixel before each lg step.
const WIDTHS = (arg('widths', '') || '360,390,640,768,1023,1024,1280,1536').split(',').map(Number)

// The public pages (shared/utils/sitePages.ts), the page about the dashboard, and one Learn guide for all of them.
const pages = arg('page', '')
  ? arg('page').split(',')
  : [...[...readFileSync('shared/utils/sitePages.ts', 'utf8').matchAll(/^\s+path: '([^']+)'/gm)].map(m => m[1]), '/dashboard', '/learn/what-is-seo']
const languages = arg('lang', '')
  ? arg('lang').split(',')
  : [...readFileSync('shared/utils/uiLanguages.ts', 'utf8').matchAll(/\{ code: '([^']+)'[^}]*status: 'live'/g)].map(m => m[1])

const browserPath = [
  process.env.CHROME_PATH,
  `${process.env.ProgramFiles}\\Google\\Chrome\\Application\\chrome.exe`,
  `${process.env['ProgramFiles(x86)']}\\Google\\Chrome\\Application\\chrome.exe`,
  `${process.env.LOCALAPPDATA}\\Google\\Chrome\\Application\\chrome.exe`,
  `${process.env['ProgramFiles(x86)']}\\Microsoft\\Edge\\Application\\msedge.exe`,
  `${process.env.ProgramFiles}\\Microsoft\\Edge\\Application\\msedge.exe`,
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'
].find(p => p && existsSync(p))
if (!browserPath) { console.error('Chrome or Edge was not found. Set CHROME_PATH to the browser program.'); process.exit(2) }
try { await fetch(site, { redirect: 'manual' }) } catch { console.error(`The website is not running at ${site}. Start it with: npm run dev`); process.exit(2) }

// ---------- The browser, without a window, spoken to over its DevTools connection ----------
const profile = mkdtempSync(join(tmpdir(), 'mascots-'))
const browser = spawn(browserPath, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--no-first-run', '--no-default-browser-check', '--hide-scrollbars', '--lang=en-US', 'about:blank'], { stdio: 'ignore' })
const sleep = ms => new Promise(r => setTimeout(r, ms))
const portFile = join(profile, 'DevToolsActivePort')
// The browser writes where it listens into this file. For a moment the file is there but still being written.
let listening = ''
for (let i = 0; i < 150 && !listening.includes('\n'); i++) {
  await sleep(100)
  try { listening = readFileSync(portFile, 'utf8').trim() } catch { /* not there yet, or still being written */ }
}
if (!listening.includes('\n')) { browser.kill(); console.error('The browser did not start.'); process.exit(2) }
const [port, wsPath] = listening.split('\n')
const ws = new WebSocket(`ws://127.0.0.1:${port}${wsPath}`)
await new Promise((ok, fail) => { ws.onopen = ok; ws.onerror = fail })
let lastId = 0
const waiting = new Map()
const listeners = new Set()
ws.onmessage = ({ data }) => {
  const msg = JSON.parse(data)
  if (msg.id) { const w = waiting.get(msg.id); waiting.delete(msg.id); if (msg.error) w?.fail(new Error(msg.error.message)); else w?.ok(msg.result) } else for (const l of listeners) l(msg)
}
const send = (method, params = {}, sessionId) => new Promise((ok, fail) => { const id = ++lastId; waiting.set(id, { ok, fail }); ws.send(JSON.stringify({ id, method, params, sessionId })) })
const once = (sessionId, method, ms = 60000) => new Promise((ok, fail) => {
  const l = (msg) => { if (msg.sessionId === sessionId && msg.method === method) { listeners.delete(l); clearTimeout(t); ok(msg.params) } }
  const t = setTimeout(() => { listeners.delete(l); fail(new Error(`${method} did not happen`)) }, ms)
  listeners.add(l)
})

// ---------- What is looked at, inside the page ----------
// For each mascot that is shown: the space it comes out into (with its wobble), and what else is in that space.
const look = () => {
  const found = []
  const fixed = new WeakMap()
  const isFixed = (el) => {
    if (!el || el === document.documentElement) return false
    if (!fixed.has(el)) fixed.set(el, getComputedStyle(el).position === 'fixed' || isFixed(el.parentElement))
    return fixed.get(el)
  }
  const sx = scrollX, sy = scrollY
  const hits = (a, b) => Math.min(a.r, b.right + sx) - Math.max(a.l, b.left + sx) > 1.5 && Math.min(a.b, b.bottom + sy) - Math.max(a.t, b.top + sy) > 1.5
  const name = el => `<${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : ''}${typeof el.className === 'string' && el.className ? `.${el.className.trim().split(/\s+/).slice(0, 3).join('.')}` : ''}>`
  for (const m of document.querySelectorAll('.mascot-peek, .mascot-scene, .mascot-still, .mascot-mega')) {
    if (getComputedStyle(m).display === 'none') continue
    const box = m.getBoundingClientRect()
    const scene = m.classList.contains('mascot-scene') || m.classList.contains('mascot-mega')
    const still = m.classList.contains('mascot-still')
    const flat = m.classList.contains('mascot-peek--flat')
    const w = flat ? box.height : box.width
    const from = scene ? 'scene' : still ? 'still' : m.classList.contains('mascot-peek--left') ? 'left' : m.classList.contains('mascot-peek--right') ? 'right' : 'top'
    const x = box.left + sx, y = box.top + sy
    // A scene keeps to its own block. A still side-peek shows its right 3/4. An animated peek comes out of its line
    // by parts of its width (see the keyframes in app/components/mascot/Peek.vue), with its wobble added.
    const rise = (parseFloat(getComputedStyle(m).getPropertyValue('--mascot-rise')) || 48) / 100
    const topReach = (rise + 0.04) * (1289 / 734)
    const reach = scene ? { l: x, r: x + w, t: y, b: y + box.height }
      : still ? { l: x + 1, r: x + w, t: y, b: y + box.height }
        : flat && from === 'right' ? { l: x, r: x + topReach * w, t: y - 0.12 * w, b: y + 1.12 * w }
          : flat && from === 'left' ? { l: x - topReach * w, r: x, t: y - 0.12 * w, b: y + 1.12 * w }
            : from === 'top' ? { l: x - 0.12 * w, r: x + 1.12 * w, t: y - topReach * w, b: y }
              : from === 'left' ? { l: x - 1.05 * w, r: x, t: y - 0.1 * w, b: y + 1.58 * w }
                : { l: x + w, r: x + 2.05 * w, t: y - 0.1 * w, b: y + 1.58 * w }
    const inWay = []
    if (reach.l < -1 || reach.r > document.documentElement.clientWidth + 1) inWay.push('the side of the screen')
    // Letters.
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      // Not counted: words that are not shown, such as the answer of a question that is closed.
      if (!n.nodeValue.trim() || m.contains(n) || isFixed(n.parentElement) || !n.parentElement.checkVisibility()) continue
      const range = document.createRange()
      range.selectNodeContents(n)
      if ([...range.getClientRects()].some(r => r.width > 1 && r.height > 1 && hits(reach, r))) inWay.push(`the words "${n.nodeValue.trim().slice(0, 50)}"`)
    }
    // Pictures, buttons, fields and anything with a colour, a border or a shadow of its own. What lies under the
    // whole space (the section, the page) is the background it stands on, and soft decorations do not count.
    for (const el of document.body.querySelectorAll('*')) {
      if (m.contains(el) || el.contains(m)) continue
      const r = el.getBoundingClientRect()
      if (r.width < 2 || r.height < 2 || !hits(reach, r)) continue
      if (r.left + sx <= reach.l && r.right + sx >= reach.r && r.top + sy <= reach.t && r.bottom + sy >= reach.b) continue
      const cs = getComputedStyle(el)
      if (cs.visibility === 'hidden' || cs.pointerEvents === 'none' || Number(cs.opacity) === 0 || isFixed(el) || !el.checkVisibility()) continue
      const painted = /^(IMG|SVG|INPUT|BUTTON|SELECT|TEXTAREA|VIDEO|CANVAS|IFRAME)$/i.test(el.tagName)
        || !/rgba\(\d+, \d+, \d+, 0\)|transparent/.test(cs.backgroundColor) || cs.backgroundImage !== 'none'
        || parseFloat(cs.borderTopWidth) + parseFloat(cs.borderBottomWidth) + parseFloat(cs.borderLeftWidth) + parseFloat(cs.borderRightWidth) > 0 || cs.boxShadow !== 'none'
      if (painted) inWay.push(name(el))
    }
    const what = m.classList.contains('mascot-mega') ? 'the mega mascot' : scene ? `the mascot scene "${[...m.classList].find(c => c.startsWith('mascot-scene--')).slice(14)}"` : still ? 'the still mascot' : `the mascot looking out from the ${from}`
    found.push({ what, width: Math.round(w), reach, inWay: [...new Set(inWay)].slice(0, 6) })
  }
  return found
}

// ---------- Every page, in every language, on every width ----------
const jobs = []
// The page about the dashboard has one address only (it is not in sitePages.ts), so it is looked at once.
for (const language of languages) for (const page of pages) if (language === 'en' || page !== '/dashboard') jobs.push({ language, page, url: `${site}${language === 'en' ? '' : `/${language}`}${page === '/' && language !== 'en' ? '' : page}` })
const problems = []
let seen = 0
const counted = new Map()
if (shots) mkdirSync(shots, { recursive: true })

async function worker() {
  const { targetId } = await send('Target.createTarget', { url: 'about:blank' })
  const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true })
  const run = (method, params) => send(method, params, sessionId)
  await run('Page.enable')
  // The mascots stand still, fully out, for a device that asks for less motion: that is the moment to look at.
  await run('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] })
  const evaluate = async (expression) => {
    const { result, exceptionDetails } = await run('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })
    if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text)
    return result.value
  }
  for (let job = jobs.shift(); job; job = jobs.shift()) {
    await run('Emulation.setDeviceMetricsOverride', { width: WIDTHS[0], height: 900, deviceScaleFactor: 1, mobile: false })
    const loaded = once(sessionId, 'Page.loadEventFired')
    await run('Page.navigate', { url: job.url })
    await loaded
    await evaluate('document.fonts.ready.then(() => new Promise(r => setTimeout(r, 700)))')
    for (const width of WIDTHS) {
      await run('Emulation.setDeviceMetricsOverride', { width, height: 900, deviceScaleFactor: shots ? 2 : 1, mobile: false })
      await evaluate(`new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 60))))`)
      // For a picture, the mascot's own image has to be there: a wider screen may ask for a larger copy of it.
      if (shots) await evaluate(`Promise.race([Promise.all([...document.querySelectorAll('.mascot-figure img, .mascot-still img, .mascot-mega img')].map(i => { i.loading = 'eager'; return i.decode().catch(() => {}) })), new Promise(r => setTimeout(r, 4000))]).then(() => new Promise(r => setTimeout(r, 150)))`)
      const mascots = await evaluate(`(${look})()`)
      counted.set(`${job.page} ${width}`, mascots.length)
      for (const [i, m] of mascots.entries()) {
        seen++
        if (m.inWay.length) problems.push(`${job.url} at ${width}px wide: ${m.what} (${m.width}px wide) has ${m.inWay.join(', ')} in its space`)
        if (shots) {
          const pad = 150
          const clip = { x: Math.max(0, m.reach.l - pad), y: Math.max(0, m.reach.t - pad), width: Math.min(m.reach.r - m.reach.l + pad * 2, width), height: m.reach.b - m.reach.t + pad * 2, scale: 1 }
          const { data } = await run('Page.captureScreenshot', { format: 'png', clip, captureBeyondViewport: true })
          writeFileSync(join(shots, `${job.language}${job.page.replace(/\//g, '_')}-${width}-${i + 1}.png`), Buffer.from(data, 'base64'))
        }
      }
    }
    process.stdout.write('.')
  }
  await send('Target.closeTarget', { targetId })
}

try {
  await Promise.all(Array.from({ length: Math.min(4, jobs.length) }, worker))
} finally {
  ws.close()
  browser.kill()
  await sleep(300)
  try { rmSync(profile, { recursive: true, force: true }) } catch { /* the browser may still hold a file for a moment */ }
}

console.log('')
// How many mascots each page shows, on the narrowest and the widest screen (English).
for (const page of pages) console.log(`${page.padEnd(30)} ${WIDTHS.map(w => `${w}: ${counted.get(`${page} ${w}`) ?? '-'}`).join('   ')}`)
if (problems.length) {
  console.error(`\n${problems.length} mascot${problems.length === 1 ? ' is' : 's are'} in the way of something:`)
  for (const p of problems) console.error(`  ✗ ${p}`)
  process.exit(1)
}
console.log(`\n✓ ${seen} mascots looked at on ${pages.length} pages, in ${languages.length} language${languages.length === 1 ? '' : 's'} and ${WIDTHS.length} widths: none is in the way of anything`)
