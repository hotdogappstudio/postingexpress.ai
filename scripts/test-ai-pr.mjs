// Checks the AI PR rules without a database, a scan or a paid AI call.
// Run: npm run test:ai-pr
import { build } from 'esbuild'
import { pathToFileURL } from 'node:url'
import { mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import assert from 'node:assert/strict'

const out = join(mkdtempSync(join(tmpdir(), 'ai-pr-')), 'bundle.mjs')
await build({
  stdin: { contents: "export * from './shared/utils/aiPr.ts'", resolveDir: process.cwd(), loader: 'ts' },
  bundle: true, format: 'esm', platform: 'node', outfile: out, logLevel: 'error'
})
const p = await import(pathToFileURL(out).href)

assert.equal(p.AI_PR_LIVE, false, 'customers still see Coming soon; only the testing account can open the tab')
assert.deepEqual(p.AI_PR_LIMITS.starter, { gaps: 15, directoryKits: 5, drafts: 5, tracked: 10 })
assert.deepEqual(p.AI_PR_LIMITS.growth, { gaps: 50, directoryKits: 20, drafts: 25, tracked: 50 })
assert.deepEqual(p.AI_PR_LIMITS.agency, { gaps: null, directoryKits: null, drafts: 100, tracked: 250 })
console.log('✓ plan quotas')

assert.equal(p.shouldSkipCitation('https://shop.example/about', 'shop.example'), true, 'the customer\'s own pages are left out')
assert.equal(p.shouldSkipCitation('https://blog.shop.example/post', 'shop.example'), true, 'and its subdomains')
assert.equal(p.shouldSkipCitation('https://chatgpt.com/share/1', 'shop.example'), true)
assert.equal(p.shouldSkipCitation('https://www.yelp.com/biz/other', 'shop.example'), false)
assert.equal(p.normalizeCitationUrl('https://WWW.Yelp.com/biz/x/#reviews'), 'https://www.yelp.com/biz/x')
assert.equal(p.normalizeCitationUrl(`https://news.example/?q=${'a'.repeat(2100)}`), null, 'an address too long for the database to index is left out')
console.log('✓ citation URLs')

// A database that does not have AI PR yet is told apart from a fault, so the page can say which it is.
for (const code of ['42P01', '42703', '42883', 'PGRST202', 'PGRST204', 'PGRST205']) {
  assert.equal(p.aiPrNotInDatabase({ code }), true, `${code}: a table, column or function that is not there`)
}
assert.equal(p.aiPrNotInDatabase({ code: '23505' }), false, 'a row saved twice is a fault, not a missing table')
assert.equal(p.aiPrNotInDatabase({ code: null }), false)
assert.equal(p.aiPrNotInDatabase(null), false)
console.log('✓ a database without AI PR is recognised')

// What went wrong on the live website on 29 December 2026: the page was asked for twice at the same moment (once
// while the server drew it, once by the browser), both saved the same cited page, and the second was refused.
const captureSource = readFileSync('server/services/aiPr/capture.ts', 'utf8')
assert.match(captureSource, /\.upsert\([^)]*\{ onConflict: 'site_id,url' \}\)/, 'a cited page is saved with "on conflict", so saving it twice is not an error')
assert.doesNotMatch(captureSource, /from\('ai_citation_sources'\)\s*\.insert\(/, 'and never with a plain insert')
const pageSource = readFileSync('app/pages/app/pr.vue', 'utf8')
assert.match(pageSource, /useFetch<AiPrState>\('\/api\/ai-pr', \{[\s\S]{0,80}server: false/, 'the page asks from the browser only')
assert.doesNotMatch(pageSource, /watch: \[selected, aiPrOpen\]/, 'and once, not once per thing that changed')
console.log('✓ opening the tab twice at once cannot fail it')

assert.equal(p.classifyCitationUrl('https://www.yelp.com/biz/cafe'), 'directory')
assert.equal(p.classifyCitationUrl('https://www.reddit.com/r/hongkong/comments/abc'), 'community')
assert.equal(p.classifyCitationUrl('https://example.com/best-cafes-hong-kong'), 'listicle')
assert.equal(p.classifyCitationUrl('https://www.scmp.com/lifestyle/food-drink'), 'editorial')
assert.equal(p.classifyCitationUrl('https://random-site.example/page'), 'ambiguous')
assert.equal(p.actionForSource('directory'), 'directory_kit')
assert.equal(p.actionForSource('community'), 'community_reply')
assert.equal(p.sendMethodFor('editorial'), 'mailto_copy')
assert.equal(p.sendMethodFor('community'), 'manual_post')
console.log('✓ source types')

const high = p.priorityScore({ citationCount: 5, sourceType: 'directory', domainRank: 80 })
const low = p.priorityScore({ citationCount: 1, sourceType: 'editorial', domainRank: null })
assert.ok(high > low && high <= 100 && low >= 0)
console.log('✓ priority score')

assert.equal(p.pageMentionsBrand('<p>Visit acme.hk for tea</p>', 'Acme Tea', 'acme.hk'), true)
assert.equal(p.pageMentionsBrand('<p>Best cafes in town</p>', 'Acme Tea', 'acme.hk'), false)
assert.equal(p.pageMentionsBrand('<script>var host="acme.hk"</script><p>Best cafes in town</p>', 'Acme Tea', 'acme.hk'), false, 'a domain inside a script is not a mention')
assert.equal(p.pageMentionsBrand('<style>.acme.hk{}</style><p>Best cafes in town</p>', 'Acme Tea', 'acme.hk'), false, 'a domain inside a style tag is not a mention')
assert.equal(p.pageMentionsBrand('<meta name="author" content="acme.hk"><p>Best cafes in town</p>', 'Acme Tea', 'acme.hk'), false, 'a domain inside a meta tag is not a mention')
assert.equal(p.pageMentionsBrand('<p>The acmeology shop is nearby</p>', 'Acme', 'other.example'), false, 'a brand name inside a longer word is not a mention')
assert.deepEqual(p.urlsFromAnswer('See [Yelp](https://www.yelp.com/biz/cafe) and https://news.example/best-cafes.'), ['https://www.yelp.com/biz/cafe', 'https://news.example/best-cafes'])
assert.equal(p.languageFromPage('<html lang="ja"><body></body></html>', 'https://example.com', 'English'), 'Japanese')
assert.equal(p.languageFromPage('<html><body></body></html>', 'https://shop.kr/list', 'English'), 'Korean')
console.log('✓ brand and language')

const contacts = p.extractContacts('<a href="mailto:editor@news.example">Email</a><a href="/write-for-us">Write</a>', 'https://news.example/best')
assert.equal(contacts.email, 'editor@news.example')
assert.equal(contacts.submissionUrl, 'https://news.example/write-for-us')
assert.equal(p.extractContacts('<p>No contact here</p>', 'https://news.example').email, null)
console.log('✓ contact extraction, including a page with no public email')

const link = p.findBacklink('<a href="https://acme.hk/tea" rel="nofollow">Acme</a>', 'acme.hk')
assert.deepEqual(link, { hasBacklink: true, linkRel: 'nofollow' })
assert.equal(p.findBacklink('<a href="https://other.example">x</a>', 'acme.hk').hasBacklink, false)
assert.match(p.mailtoHref('a@b.c', 'Hello', 'Body text'), /^mailto:/)
console.log('✓ backlinks and mailto')

const kit = p.fallbackDraft('directory_kit', {
  brand: 'Acme Tea', domain: 'acme.hk', summary: 'Hong Kong tea shop', offerings: 'tea',
  audience: 'office workers', differentiator: 'roasts in small batches', voice: 'warm', area: 'Hong Kong'
}, 'English')
assert.match(kit.body, /Acme Tea/)
assert.match(kit.body, /acme.hk/)
const reply = p.fallbackDraft('community_reply', {
  brand: 'Acme Tea', domain: 'acme.hk', summary: 'Hong Kong tea shop', offerings: 'tea',
  audience: '', differentiator: '', voice: '', area: ''
}, 'English')
assert.equal(reply.subject, '')
console.log('✓ fallback drafts when AI is unavailable')

console.log('\nAll AI PR checks passed.')
