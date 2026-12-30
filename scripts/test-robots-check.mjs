// Checks the robots.txt reader used by the free AI-crawler checker.  Run: npm run test:robots
import { build } from 'esbuild'
import { pathToFileURL } from 'node:url'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import assert from 'node:assert/strict'

// The file is bundled first, because it uses other files of the website (the helpers that mark text for translation).
const out = join(mkdtempSync(join(tmpdir(), 'robots-')), 'bundle.mjs')
await build({ stdin: { contents: "export * from './shared/utils/robotsCheck.ts'", resolveDir: process.cwd(), loader: 'ts' }, bundle: true, format: 'esm', platform: 'node', outfile: out, logLevel: 'error' })
const { analyzeRobots } = await import(pathToFileURL(out).href)

const allowed = (text, token) => analyzeRobots(text).verdicts.find(v => v.crawler.token === token).allowed

// No rules: everything is allowed.
assert.equal(allowed('', 'GPTBot'), true)
// A blanket block hits every crawler.
assert.equal(allowed('User-agent: *\nDisallow: /', 'ClaudeBot'), false)
// A specific group beats the wildcard group, in both directions.
assert.equal(allowed('User-agent: *\nDisallow: /\n\nUser-agent: GPTBot\nAllow: /', 'GPTBot'), true)
assert.equal(allowed('User-agent: *\nAllow: /\n\nUser-agent: GPTBot\nDisallow: /', 'GPTBot'), false)
assert.equal(allowed('User-agent: *\nAllow: /\n\nUser-agent: GPTBot\nDisallow: /', 'OAI-SearchBot'), true)
// Several User-agent lines share one group; names are not case sensitive.
assert.equal(allowed('User-agent: gptbot\nUser-agent: CCBot\nDisallow: /', 'CCBot'), false)
// "Disallow:" with nothing after it allows everything.
assert.equal(allowed('User-agent: *\nDisallow:', 'GPTBot'), true)
// Only some folders blocked: the home page stays allowed.
assert.equal(allowed('User-agent: *\nDisallow: /private/', 'GPTBot'), true)
// Longest rule wins, and Allow wins a tie.
assert.equal(allowed('User-agent: *\nDisallow: /\nAllow: /$', 'GPTBot'), true)
assert.equal(allowed('User-agent: *\nDisallow: /\nAllow: /', 'GPTBot'), true)
// Comments are ignored and sitemaps are collected.
const r = analyzeRobots('# hi\nUser-agent: * # everyone\nDisallow: /x\nSitemap: https://a.com/sitemap.xml')
assert.deepEqual(r.sitemaps, ['https://a.com/sitemap.xml'])

console.log('robots checker: all checks passed')
