/**
 * Export published benchmark Editor guides for translation work.
 *   node --env-file=.env scripts/fetch-benchmark-studies.mjs
 */
import { createClient } from '@supabase/supabase-js'
import { build } from 'esbuild'
import { mkdtempSync, mkdirSync, writeFileSync, readdirSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const ROOT = process.cwd()
const STUDIES = resolve(ROOT, 'research/benchmarks-2026/studies')
const EXPORT = resolve(ROOT, 'research/benchmarks-2026/learn-export')
const WORK = resolve(ROOT, 'research/benchmarks-2026/learn-work')

const slugs = readdirSync(STUDIES).filter(s => existsSync(join(STUDIES, s, 'article.md')))
if (!slugs.length) {
  console.error('No study articles found.')
  process.exit(1)
}

const out = join(mkdtempSync(join(tmpdir(), 'learn-')), 'bundle.mjs')
await build({
  stdin: { contents: "export { editorGuideSource, editorCardSource } from './shared/utils/learnGuides.ts'", resolveDir: ROOT, loader: 'ts' },
  bundle: true, format: 'esm', platform: 'node', outfile: out, logLevel: 'error'
})
const { editorGuideSource, editorCardSource } = await import(pathToFileURL(out).href)

const db = createClient(process.env.NUXT_SUPABASE_URL, process.env.NUXT_SUPABASE_SERVICE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false }
})

mkdirSync(EXPORT, { recursive: true })
mkdirSync(WORK, { recursive: true })
const fingerprints = {}

for (const slug of slugs) {
  const { data: g, error } = await db.from('editor_articles')
    .select('slug, status, title, description, level, topic, read_minutes, takeaways, faq, cta, related, body, published_on, updated_on')
    .eq('slug', slug).maybeSingle()
  if (error) throw error
  if (!g || g.status !== 'published') {
    console.warn(`Skip ${slug}: not published`)
    continue
  }
  const q = s => JSON.stringify(s)
  const lines = ['---', `title: ${q(g.title)}`, `description: ${q(g.description)}`, `level: ${g.level}`, `topic: ${g.topic}`,
    `published: ${q(g.published_on)}`, `updated: ${q(g.updated_on)}`, `readMinutes: ${g.read_minutes}`]
  if (g.takeaways?.length) { lines.push('takeaways:'); for (const t of g.takeaways) lines.push(`  - ${q(t)}`) }
  if (g.faq?.length) { lines.push('faq:'); for (const f of g.faq) lines.push(`  - q: ${q(f.q)}`, `    a: ${q(f.a)}`) }
  if (g.related?.length) lines.push(`related: [${g.related.map(q).join(', ')}]`)
  if (g.cta) {
    lines.push('cta:', `  text: ${q(g.cta.text)}`, `  button: ${q(g.cta.button)}`)
    if (g.cta.to) lines.push(`  to: ${q(g.cta.to)}`)
  }
  lines.push('---', '', g.body.replace(/\r\n/g, '\n').trim(), '')
  writeFileSync(join(EXPORT, `${slug}.md`), lines.join('\n'), 'utf8')
  fingerprints[slug] = [editorGuideSource(g), editorCardSource(g)]
  console.log(`Exported ${slug}`)
}

writeFileSync(join(WORK, 'editor.json'), JSON.stringify(fingerprints, null, 2) + '\n')
console.log(`Fingerprints → ${join(WORK, 'editor.json')}`)
