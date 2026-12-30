// Fails when a Learn article has a broken internal link, a `related` entry that does not exist, or missing required fields.
// Run: npm run check:learn
import { readdir, readFile } from 'node:fs/promises'

const dir = new URL('../content/learn/', import.meta.url)
const files = (await readdir(dir)).filter(f => f.endsWith('.md'))
const slugs = new Set(files.map(f => f.replace(/\.md$/, '')))

// Pages that exist outside the content folder.
const staticPaths = new Set([
  '/', '/learn', '/learn/how-we-test', '/tools', '/tools/robots-checker', '/tools/schema-generator', '/tools/llms-txt-generator', '/tools/internal-link-tools',
  '/changelog', '/free-check', '/pricing', '/how-it-works', '/results', '/languages', '/integrations', '/customer-stories',
  '/about', '/contact', '/privacy', '/terms', '/careers', '/cancellation-policy', '/data-deletion'
])

const problems = []
const required = ['title', 'description', 'level', 'topic', 'published', 'updated', 'readMinutes', 'takeaways']

for (const file of files) {
  const text = await readFile(new URL(file, dir), 'utf8')
  const name = file.replace(/\.md$/, '')
  const front = text.match(/^---\r?\n([\s\S]*?)\r?\n---/)?.[1] ?? ''

  for (const key of required) if (!new RegExp(`^${key}:`, 'm').test(front)) problems.push(`${name}: missing "${key}" in the frontmatter`)

  const related = front.match(/^related:\s*\[(.*)\]/m)?.[1]
  for (const r of (related?.match(/"([^"]+)"/g) ?? []).map(s => s.slice(1, -1))) if (!slugs.has(r)) problems.push(`${name}: related "${r}" does not exist`)

  for (const m of text.matchAll(/\]\((\/[^)\s#]*)(?:#[^)]*)?\)/g)) {
    const path = m[1].replace(/\/$/, '') || '/'
    const ok = staticPaths.has(path) || (path.startsWith('/learn/') && slugs.has(path.slice(7)))
    if (!ok) problems.push(`${name}: broken link ${m[1]}`)
  }

  // Every statistic block must name its source.
  const blocks = front.length ? text.slice(front.length) : text
  for (const s of blocks.matchAll(/- value: "([^"]+)"\r?\n\s+label: "[^"]+"(\r?\n\s+source:)?/g)) if (!s[2]) problems.push(`${name}: stat "${s[1]}" has no source`)
}

if (problems.length) {
  console.error(problems.join('\n'))
  console.error(`\n${problems.length} problem(s) in ${files.length} article(s).`)
  process.exit(1)
}
console.log(`Learn content OK: ${files.length} article(s), no broken links, every stat has a source.`)
