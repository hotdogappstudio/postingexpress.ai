import { createClient } from '@supabase/supabase-js'
import { build } from 'esbuild'
import { mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

const out = join(mkdtempSync(join(tmpdir(), 'fp-')), 'b.mjs')
await build({
  stdin: { contents: "export { editorGuideSource, editorCardSource } from './shared/utils/learnGuides.ts'", resolveDir: process.cwd(), loader: 'ts' },
  bundle: true, format: 'esm', platform: 'node', outfile: out, logLevel: 'error'
})
const { editorGuideSource, editorCardSource } = await import(pathToFileURL(out).href)
const admin = createClient(process.env.NUXT_SUPABASE_URL, process.env.NUXT_SUPABASE_SERVICE_KEY, { auth: { persistSession: false } })
const { data: r, error } = await admin.from('editor_articles').select('title, description, takeaways, faq, cta, body').eq('slug', 'shopify-ai-readiness-pilot-100-stores').single()
if (error) throw error
const guide = editorGuideSource(r)
const card = editorCardSource(r)
console.log('DB', guide, card)
let bad = 0
for (const lang of ['zh-tw', 'zh-hk', 'zh-cn', 'jp', 'kr', 'th', 'ms', 'vi', 'id', 'tl']) {
  const t = readFileSync(`content/learn/${lang}/shopify-ai-readiness-pilot-100-stores.md`, 'utf8')
  const from = t.match(/translatedFrom: "([^"]+)"/)?.[1]
  const fromCard = t.match(/translatedFromCard: "([^"]+)"/)?.[1]
  const ok = from === guide && fromCard === card
  if (!ok) bad++
  console.log(lang, ok ? 'OK' : 'MISMATCH', from, fromCard)
}
process.exit(bad ? 1 : 0)
