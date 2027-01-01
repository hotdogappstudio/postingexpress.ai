// Checks the rules for the OK and the calendar: when a post may be approved, who may do it, what "Approve all" leaves
// out, and which day a post falls on.
//   npm run test:post-plan
import { build } from 'esbuild'
import { pathToFileURL } from 'node:url'
import { mkdtempSync, readdirSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import assert from 'node:assert/strict'

process.env.TZ = 'Asia/Hong_Kong'
const dir = mkdtempSync(join(tmpdir(), 'post-plan-'))
async function load(contents, name, external = []) {
  const outfile = join(dir, `${name}.mjs`)
  await build({ stdin: { contents, resolveDir: process.cwd(), loader: 'ts' }, bundle: true, format: 'esm', platform: 'node', outfile, logLevel: 'error', external })
  return import(pathToFileURL(outfile).href)
}
Object.assign(globalThis, { phrase: s => s })
const p = await load("export * from './shared/utils/postPlan.ts'; export { ROLES, PERMISSION_ITEMS } from './shared/utils/permissions.ts'; export * from './shared/utils/schemas.ts'", 'rules')

// ---------- Where a post is ----------
const now = Date.parse('2027-01-05T10:00:00Z')
const state = (approvedAt, plannedAt, postedAt) => p.postState({ approvedAt, plannedAt, postedAt }, now)
const [past, future] = ['2027-01-05T09:00:00Z', '2027-01-05T11:00:00Z']
assert.equal(state(null, null, null), 'waiting')
assert.equal(state(null, past, null), 'waiting', 'its time has come, but nobody has approved it')
assert.equal(state(past, null, null), 'approved')
assert.equal(state(past, future, null), 'approved')
assert.equal(state(past, past, null), 'due')
assert.equal(state(past, future, past), 'posted')

// ---------- When it may be approved ----------
const stop = { stop: true, text: 'Bad word' }, look = { stop: false, text: 'A number' }
assert.deepEqual(p.approvalStops('x', [look], false), [], 'something to look at does not stop it')
assert.deepEqual(p.approvalStops('x', [stop, look], false), ['Bad word'])
assert.equal(p.approvalStops('instagram', [], false).length, 1, 'Instagram needs a picture')
assert.equal(p.approvalStops('instagram', [], true).length, 0)
assert.deepEqual(['facebook', 'threads', 'x', 'linkedin', 'pinterest'].map(n => p.approvalStops(n, [], false)), [[], [], [], [], ['Pinterest needs a picture. Add one to the campaign.']])
assert.equal(p.cleanPost('x', [], '', false), true)
for (const [what, clean] of [['a number', p.cleanPost('x', [look], '', true)], ['a doubt of the AI', p.cleanPost('x', [], 'Is it open?', true)], ['no picture', p.cleanPost('instagram', [], '', false)], ['a bad word', p.cleanPost('x', [stop], '', true)]]) assert.equal(clean, false, `"Approve all" leaves out: ${what}`)
console.log('✓ a post with a broken rule cannot be approved, and "Approve all" leaves out what needs a look')

// ---------- Who may ----------
assert.deepEqual(Object.keys(p.ROLES).filter(r => p.ROLES[r].permissions.includes('posts.approve')), ['owner', 'admin', 'manager'])
assert.ok(p.ROLES.editor.permissions.includes('social.post'), 'an editor writes, and somebody else approves')
assert.ok(p.PERMISSION_ITEMS.some(i => i.id === 'posts.approve'), 'the owner can tick it for a member')

// ---------- Days ----------
assert.equal(p.dayKey('2027-01-05T17:30:00Z'), '2027-01-06', 'half past one at night in Hong Kong is the next day')
assert.equal(p.fieldTime('2027-01-05T17:30:00Z'), '2027-01-06T01:30')
assert.equal(new Date(p.fieldTime('2027-01-05T17:30:00Z')).toISOString(), '2027-01-05T17:30:00.000Z', 'and back')
for (let m = 0; m < 24; m++) {
  const days = p.calendarDays(2027, m)
  assert.equal(days.length % 7, 0)
  assert.equal(days[0].getDay(), 1, 'weeks start on Monday')
  assert.ok(days[0] <= new Date(2027, m, 1) && days.at(-1) >= new Date(2027, m + 1, 0))
  assert.equal(new Set(days.map(p.dayKey)).size, days.length)
  assert.ok(days.length <= p.MAX_CALENDAR_DAYS)
}
assert.equal(p.calendarDays(2027, 1).length, 28, 'February 2027 fits in four weeks')
console.log('✓ days follow the clock of the person who looks')

// ---------- What a form may send ----------
const id = '11111111-1111-4111-8111-111111111111'
const version = '2027-01-05T10:00:00.123456+00:00'
assert.equal(p.approvePostsSchema.parse({ posts: [{ id, version }] }).posts[0].version, version, 'the version goes back exactly as it came')
assert.equal(p.approvePostsSchema.safeParse({ posts: [{ id }] }).success, false, 'no OK without the version that was read')
assert.equal(p.approvePostsSchema.safeParse({ posts: [{ id, version }, { id, version }] }).success, false)
assert.deepEqual(p.planPostsSchema.parse({ posts: [id, id], at: null }), { posts: [id], at: null })
assert.equal(p.planPostsSchema.safeParse({ posts: [id], at: '2027-01-05T10:00' }).success, false, 'a time without its zone is no moment')
assert.equal(p.planPostsSchema.safeParse({ posts: [id] }).success, false)
assert.equal(p.postedSchema.parse({}).link, null)
assert.equal(p.postedSchema.safeParse({ link: 'javascript:alert(1)' }).success, false)
assert.equal(p.calendarSchema.safeParse({ from: '2027-01-01T00:00:00.000Z', to: '2027-12-01T00:00:00.000Z' }).success, false, 'not a whole year at once')

// ---------- The routes and the queries ----------
const routes = readdirSync('server/api/posts', { recursive: true, withFileTypes: true }).filter(f => f.isFile()).map(f => join(f.parentPath, f.name))
assert.equal(routes.length, 8)
for (const file of routes) {
  const text = readFileSync(file, 'utf8')
  const need = /\.get\.ts$/.test(file) ? 'requireMember' : /approv/.test(file) ? 'requirePostApprover' : 'requirePostEditor'
  assert.match(text, new RegExp(`=> \\{\\r?\\n {2}const ws = await ${need}\\(event\\)`), `${file}: the permission comes first`)
  if (need !== 'requireMember') assert.match(text, /rateLimit\(event[\s\S]+logActivity\(event/, file)
}
const service = readFileSync('server/services/postPlan.service.ts', 'utf8').replace(/\r\n/g, '\n')
for (const query of service.split(/(?=\.from\('brand_posts'\))/).slice(1)) assert.match(query.split(/\n {2,4}(?:if|return|const) /)[0], /\.eq\('workspace_id', workspace\)/, query.slice(0, 120))
const approving = service.slice(service.indexOf('export async function approvePosts'), service.indexOf('export async function withdrawApproval'))
assert.match(approving, /approvalStops\(/, 'the server checks the rules itself')
assert.match(approving, /\.eq\('updated_at', version\)/, 'and approves only the version that was read')
for (const file of ['server/services/postPlan.service.ts', 'server/services/campaigns.service.ts']) assert.doesNotMatch(readFileSync(file, 'utf8'), /graph\.facebook|graph\.threads|api\.x\.com|fetch\(/, `${file} sends nothing`)
console.log('✓ an OK has its own permission, every query names the workspace, and nothing is sent anywhere')
