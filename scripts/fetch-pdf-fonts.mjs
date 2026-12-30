/**
 * Puts TTF fonts into server/assets/fonts for scan-report PDFs.
 * Prefers copying from @reogrid packages (installed as dependencies — reliable on Vercel).
 * Thai and Vietnamese are downloaded when missing. Safe to re-run.
 */
import { copyFileSync, existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const require = createRequire(import.meta.url)
const dir = join(dirname(fileURLToPath(import.meta.url)), '..', 'server', 'assets', 'fonts')
mkdirSync(dir, { recursive: true })

/** @type {{ name: string, fromPkg?: string, url?: string }[]} */
const files = [
  { name: 'NotoSansTC-Regular.ttf', fromPkg: '@reogrid/font-tc/NotoSansTC-Regular.ttf' },
  { name: 'NotoSansSC-Regular.ttf', fromPkg: '@reogrid/font-sc/NotoSansSC-Regular.ttf' },
  { name: 'NotoSansJP-Regular.ttf', fromPkg: '@reogrid/font-jp/NotoSansJP-Regular.ttf' },
  { name: 'NotoSansKR-Regular.ttf', fromPkg: '@reogrid/font-kr/NotoSansKR-Regular.ttf' },
  {
    name: 'NotoSansThai-Regular.ttf',
    url: 'https://cdn.jsdelivr.net/gh/googlefonts/noto-fonts@main/hinted/ttf/NotoSansThai/NotoSansThai-Regular.ttf'
  },
  {
    // Latin Extended (Vietnamese diacritics). Helvetica / WinAnsi drops ệ, ơ, ư, etc.
    name: 'NotoSans-Regular.ttf',
    url: 'https://cdn.jsdelivr.net/gh/googlefonts/noto-fonts@main/hinted/ttf/NotoSans/NotoSans-Regular.ttf'
  }
]

for (const f of files) {
  const path = join(dir, f.name)
  if (existsSync(path)) {
    console.log(`✓ ${f.name} (already there)`)
    continue
  }
  if (f.fromPkg) {
    process.stdout.write(`→ ${f.name} from ${f.fromPkg} … `)
    const src = require.resolve(f.fromPkg)
    copyFileSync(src, path)
    console.log('ok')
    continue
  }
  process.stdout.write(`↓ ${f.name} … `)
  const res = await fetch(f.url)
  if (!res.ok) throw new Error(`Failed to download ${f.name}: ${res.status}`)
  const buf = Buffer.from(await res.arrayBuffer())
  if (buf.length < 1000) throw new Error(`${f.name} is too small (${buf.length} bytes)`)
  writeFileSync(path, buf)
  console.log(`${(buf.length / 1e6).toFixed(1)} MB`)
}

console.log('PDF fonts ready.')
