// Reads the published Editor guide and writes it as an English Learn file plus its two fingerprints. Database read only.
//   node --env-file=.env research/ai-readiness-2026/learn-work/fetch-published.mjs
import { createClient } from '@supabase/supabase-js'
import { build } from 'esbuild'
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

const ROOT = process.cwd()
const SLUG = 'shopify-ai-readiness-pilot-100-stores'
const out = join(mkdtempSync(join(tmpdir(), 'learn-')), 'bundle.mjs')
await build({ stdin: { contents: "export { editorGuideSource, editorCardSource } from './shared/utils/learnGuides.ts'", resolveDir: ROOT, loader: 'ts' }, bundle: true, format: 'esm', platform: 'node', outfile: out, logLevel: 'error' })
const { editorGuideSource, editorCardSource } = await import(pathToFileURL(out).href)

const db = createClient(process.env.NUXT_SUPABASE_URL, process.env.NUXT_SUPABASE_SERVICE_KEY, { auth: { persistSession: false, autoRefreshToken: false } })
const { data: g, error } = await db.from('editor_articles')
  .select('slug, status, title, description, level, topic, read_minutes, takeaways, faq, cta, related, body, published_on, updated_on')
  .eq('slug', SLUG).single()
if (error) throw error
if (g.status !== 'published') throw new Error(`status is ${g.status}`)

const q = s => JSON.stringify(s)
const lines = ['---', `title: ${q(g.title)}`, `description: ${q(g.description)}`, `level: ${g.level}`, `topic: ${g.topic}`,
  `published: ${q(g.published_on)}`, `updated: ${q(g.updated_on)}`, `readMinutes: ${g.read_minutes}`]
if (g.takeaways?.length) { lines.push('takeaways:'); for (const t of g.takeaways) lines.push(`  - ${q(t)}`) }
if (g.faq?.length) { lines.push('faq:'); for (const f of g.faq) lines.push(`  - q: ${q(f.q)}`, `    a: ${q(f.a)}`) }
if (g.related?.length) lines.push(`related: [${g.related.map(q).join(', ')}]`)
if (g.cta) { lines.push('cta:', `  text: ${q(g.cta.text)}`, `  button: ${q(g.cta.button)}`); if (g.cta.to) lines.push(`  to: ${q(g.cta.to)}`) }
lines.push('---', '', g.body.replace(/\r\n/g, '\n').trim(), '')

const dir = join(ROOT, 'research/ai-readiness-2026/learn-export')
mkdirSync(dir, { recursive: true })
writeFileSync(join(dir, `${SLUG}.md`), lines.join('\n'), 'utf8')
const fingerprints = { [SLUG]: [editorGuideSource(g), editorCardSource(g)] }
writeFileSync(join(ROOT, 'research/ai-readiness-2026/learn-work/editor.json'), JSON.stringify(fingerprints, null, 2) + '\n', 'utf8')
writeFileSync(join(ROOT, 'research/ai-readiness-2026/learn-work/published-row.json'), JSON.stringify(g, null, 2) + '\n', 'utf8')
console.log(fingerprints)
