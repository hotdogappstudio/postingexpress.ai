// Checks who may use the dashboard: only a running 7-day free trial or paid plan (or one in its grace period), or an
// unlimited account. Run: node scripts/test-access.mjs
import { build } from 'esbuild'
import { pathToFileURL } from 'node:url'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import assert from 'node:assert/strict'

const out = join(mkdtempSync(join(tmpdir(), 'access-')), 'bundle.mjs')
await build({ stdin: { contents: "export { accessFor, planAllowsDashboard } from './server/utils/access.ts'; export { hasFullAccess } from './shared/utils/plans.ts'", resolveDir: process.cwd(), loader: 'ts' }, bundle: true, format: 'esm', platform: 'node', outfile: out, logLevel: 'error' })
const { accessFor, planAllowsDashboard, hasFullAccess } = await import(pathToFileURL(out).href)
// Nuxt imports this one by itself on the server.
globalThis.hasFullAccess = hasFullAccess

const now = Date.parse('2026-12-15T08:00:00Z')
const day = 86400_000
const at = ms => new Date(now + ms).toISOString()
const sub = (status, periodEnd = at(5 * day), graceUntil = null) => ({ plan: 'growth', status, current_period_end: periodEnd, grace_until: graceUntil })

// Signed up but closed the payment page: no trial, no plan, no dashboard.
assert.equal(accessFor(sub('free', null), now).access, 'free')
assert.equal(planAllowsDashboard(sub('free', null), false, now), false)
assert.equal(planAllowsDashboard(null, false, now), false)
console.log('✓ an account that never paid or started a trial cannot use the dashboard')

assert.equal(planAllowsDashboard(sub('trialing'), false, now), true)
assert.equal(planAllowsDashboard(sub('active'), false, now), true)
console.log('✓ a running free trial or paid plan can')

assert.equal(planAllowsDashboard(sub('past_due', at(-day), at(day)), false, now), true)
assert.equal(planAllowsDashboard(sub('past_due', at(-4 * day), at(-day)), false, now), false)
console.log('✓ a failed payment keeps the dashboard only during the grace period')

assert.equal(planAllowsDashboard(sub('canceled', at(-day)), false, now), false)
assert.equal(planAllowsDashboard(sub('trialing', at(-3 * 3600_000)), false, now), false)
console.log('✓ an ended trial or plan cannot')

assert.equal(planAllowsDashboard(sub('free', null), true, now), true)
console.log('✓ an unlimited account always can')
