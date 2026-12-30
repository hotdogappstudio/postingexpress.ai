/**
 * Publishes the AI-readiness pilot as an Editor (admin-origin) Learn guide.
 * HTTP/DB only — no OpenRouter.
 *
 *   node --env-file=.env scripts/publish-ai-readiness-study.mjs
 */
import { createClient } from '@supabase/supabase-js'
import { mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { build } from 'esbuild'
import { pathToFileURL } from 'node:url'

const { NUXT_SUPABASE_URL: url, NUXT_SUPABASE_SERVICE_KEY: serviceKey } = process.env
if (!url || !serviceKey || serviceKey.includes('paste-')) {
  console.error('Set NUXT_SUPABASE_URL and NUXT_SUPABASE_SERVICE_KEY in .env first.')
  process.exit(1)
}

const ROOT = process.cwd()
const bodyPath = join(ROOT, 'research/ai-readiness-2026/article.md')
const bodyRaw = readFileSync(bodyPath, 'utf8')

const bundleOut = join(mkdtempSync(join(tmpdir(), 'editor-')), 'editor.mjs')
await build({
  stdin: {
    contents: "export { checkGuide, guideOutline, readMinutesFor, editorSlug } from './shared/utils/editor.ts'",
    resolveDir: ROOT,
    loader: 'ts'
  },
  bundle: true, format: 'esm', platform: 'node', outfile: bundleOut, logLevel: 'error'
})
const { checkGuide, guideOutline, readMinutesFor, editorSlug } = await import(pathToFileURL(bundleOut).href)

const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } })

const title = 'We checked 100 Hong Kong–tagged Shopify stores for AI search readiness'
const slug = 'shopify-ai-readiness-pilot-100-stores'
const description = 'Original pilot study: 100 Shopify storefronts from a public Hong Kong directory checked for OAI-SearchBot, GPTBot, llms.txt and homepage schema — with methodology and honest limits.'
const takeaways = [
  'In this 100-store pilot, 0% blocked OAI-SearchBot (ChatGPT search) in robots.txt.',
  '3% blocked GPTBot; 4% lacked llms.txt; 7% had no detectable homepage schema.',
  'Shopify platform defaults now supply Agent Instructions at /llms.txt for many larger stores.',
  'Technical crawler access is not the same as being recommended — still measure AI mentions separately.'
]
const faq = [
  {
    q: 'Does blocking GPTBot hide a store from ChatGPT search?',
    a: 'Not by itself. OpenAI documents OAI-SearchBot for ChatGPT search and GPTBot for training. In this pilot we treat only an OAI-SearchBot block as “hard to surface in ChatGPT search.”'
  },
  {
    q: 'Is 100 stores enough?',
    a: 'It is a pilot primary source, not a census. We state the sampling frame (Hong Kong–tagged StoreDetector list) and that some candidates could not be read because of rate limits.'
  },
  {
    q: 'Did you use paid AI to score the stores?',
    a: 'No. The batch job only downloads the homepage, robots.txt and llms.txt — the same class of free checks as our public tools.'
  }
]
const cta = {
  text: 'See whether your own robots.txt allows GPTBot, OAI-SearchBot and the other AI crawlers.',
  button: 'Open the free robots.txt checker',
  to: '/tools/robots-checker'
}
const related = ['ai-crawlers-robots-txt', 'llms-txt-explained', 'schema-markup-guide', 'measure-ai-visibility', 'shopify-guide']

const { data: published, error: liveError } = await admin.from('editor_articles').select('slug').eq('status', 'published')
if (liveError) throw liveError
const live = new Set((published || []).map(r => r.slug))
// File guides also resolve under /learn/<slug> — add known related ones so checkGuide keeps those links.
for (const s of related) live.add(s)

const checked = checkGuide(bodyRaw, live)
if (checked.problems.length) {
  console.error('Guide failed checks:')
  for (const p of checked.problems) console.error(' -', p)
  process.exit(1)
}
if (checked.notes.length) {
  console.log('Notes:')
  for (const n of checked.notes) console.log(' -', n)
}

const day = new Date().toISOString().slice(0, 10)
const row = {
  slug,
  origin: 'admin',
  status: 'published',
  title,
  description,
  level: 'intermediate',
  topic: 'ecommerce',
  keyword: 'Shopify AI search readiness',
  brief: 'Pilot benchmark of 100 HK-tagged Shopify stores for ChatGPT crawlers, llms.txt and schema.',
  read_minutes: readMinutesFor(checked.body),
  takeaways,
  faq,
  cta,
  related,
  outline: guideOutline(checked.body),
  body: checked.body,
  error: null,
  cost_usd: 0,
  published_on: day,
  updated_on: day,
  updated_at: new Date().toISOString()
}

const { data: existing, error: findError } = await admin.from('editor_articles').select('id, status').eq('slug', slug).maybeSingle()
if (findError) throw findError

if (existing?.id) {
  const { error } = await admin.from('editor_articles').update(row).eq('id', existing.id)
  if (error) throw error
  console.log(`Updated published guide /learn/${slug} (${existing.id})`)
} else {
  const { data, error } = await admin.from('editor_articles').insert(row).select('id, slug').single()
  if (error) throw error
  console.log(`Published guide /learn/${data.slug} (${data.id})`)
}

console.log(`Title: ${title}`)
console.log(`Words ≈ reading time: ${row.read_minutes} min`)
