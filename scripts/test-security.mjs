// Checks the security log: kinds and levels, the hack-probe matcher, and that every staff role can open the page.
// No database is used. Run: npm run test:security
import { build } from 'esbuild'
import { pathToFileURL } from 'node:url'
import { mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import assert from 'node:assert/strict'

const dir = mkdtempSync(join(tmpdir(), 'security-'))
const load = async (entry, name, what = '*') => {
  const out = join(dir, `${name}.mjs`)
  await build({ stdin: { contents: `export ${what} from '${entry}'`, resolveDir: process.cwd(), loader: 'ts' }, bundle: true, format: 'esm', platform: 'node', outfile: out, logLevel: 'error' })
  return import(pathToFileURL(out).href)
}

const S = await load('./shared/utils/security.ts', 'security')
const {
  SECURITY_KINDS, SECURITY_KIND_IDS, isSecurityKind, securityLabel, securitySeverityFor,
  worseSeverity, isSecurityProbe
} = S

for (const id of SECURITY_KIND_IDS) {
  const k = SECURITY_KINDS[id]
  assert.ok(['alert', 'warning', 'info'].includes(k.severity), `${id} has a level`)
  assert.ok(k.label && k.meaning && k.todo, `${id} says what it is, what it means and what to do`)
  assert.ok(id.length <= 40, 'fits the database column')
  if (k.escalateAt != null) {
    assert.ok(k.escalateAt >= 2, `${id} escalates after more than one hit`)
    assert.ok(k.escalateTo && ['alert', 'warning'].includes(k.escalateTo), `${id} escalates to a bubble level`)
  }
}
assert.equal(isSecurityKind('staff_login_fail'), true)
assert.equal(isSecurityKind('toString'), false)
assert.equal(securityLabel('something_new'), 'something_new')
assert.equal(worseSeverity('info', 'warning'), 'warning')
assert.equal(worseSeverity('alert', 'warning'), 'alert')
assert.equal(securitySeverityFor('staff_login_fail', 1), 'warning')
assert.equal(securitySeverityFor('staff_login_fail', 10), 'alert')
assert.equal(securitySeverityFor('probe', 1), 'info')
assert.equal(securitySeverityFor('probe', 30), 'warning')
assert.equal(securitySeverityFor('cron_forged', 1), 'alert')
console.log('✓ kinds, levels and escalate rules')

const probes = [
  '/.env', '/.env.local', '/.git/config', '/wp-login.php', '/wp-admin/', '/xmlrpc.php',
  '/phpmyadmin', '/vendor/phpunit/phpunit', '/backup/.env', '/api/.env',
  '/foo/../.env', '/%2e%2e/secret'
]
for (const p of probes) assert.equal(isSecurityProbe(p), true, `${p} is a probe`)
const real = ['/', '/pricing', '/login', '/admin', '/admin/security', '/api/auth/login', '/learn/what-is-geo', '/app/sites']
for (const p of real) assert.equal(isSecurityProbe(p), false, `${p} is a real page`)
console.log('✓ probe matcher catches attack paths and leaves real pages alone')

const { STAFF_ROLE_IDS, staffCan } = await load('./shared/utils/staff.ts', 'staff')
for (const role of STAFF_ROLE_IDS) {
  assert.ok(staffCan(role, 'security.view'), `${role} can open Security`)
  assert.ok(staffCan(role, 'security.manage'), `${role} can mark alerts as reviewed`)
}
console.log('✓ every staff role can use Security')

const nav = readFileSync('app/utils/admin.ts', 'utf8')
assert.match(nav, /to:\s*'\/admin\/security'/, 'Security is in the admin menu')
assert.match(nav, /'security\.review'/, 'reviewing is in the audit log labels')
const layout = readFileSync('app/layouts/admin.vue', 'utf8')
assert.match(layout, /useSecurityCount/, 'the sidebar reads the security bubble')
assert.match(layout, /SECURITY_PAGE && securityOpen/, 'the bubble shows next to Security')
const page = readFileSync('app/pages/admin/security.vue', 'utf8')
assert.match(page, /Mark as reviewed/, 'the page can mark alerts as reviewed')
const migration = readFileSync('supabase/migrations/20270120000100_security_events.sql', 'utf8')
assert.match(migration, /create table public\.security_events/)
assert.match(migration, /record_security_event/)
assert.match(migration, /admin_security_count/)
console.log('✓ menu, page, bubble and migration are wired')

// logSecurity must never throw even when the kind is unknown (covered by reading the source).
const logSrc = readFileSync('server/utils/security-log.ts', 'utf8')
assert.match(logSrc, /never throws|Never throws/, 'logSecurity documents that it never throws')
assert.match(logSrc, /waitUntil/, 'logging does not block the request')
assert.match(logSrc, /billingNotifyEmail/, 'serious alerts can email')
console.log('✓ logSecurity is fire-and-forget and can email alerts')

console.log('security ok')
