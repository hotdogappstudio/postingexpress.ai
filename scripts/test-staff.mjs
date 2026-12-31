// Checks the passwords and tokens of staff accounts (the staff login at /admin-login). No database is used.
// Run: npm run test:staff
import { build } from 'esbuild'
import { pathToFileURL } from 'node:url'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import assert from 'node:assert/strict'

const dir = mkdtempSync(join(tmpdir(), 'staff-'))
const load = async (entry, name) => {
  const out = join(dir, `${name}.mjs`)
  await build({ stdin: { contents: `export * from '${entry}'`, resolveDir: process.cwd(), loader: 'ts' }, bundle: true, format: 'esm', platform: 'node', outfile: out, logLevel: 'error' })
  return import(pathToFileURL(out).href)
}

const { hashStaffPassword, checkStaffPassword, checkAgainstNothing, newStaffToken, isStaffToken, hashStaffToken } = await load('./server/utils/staff-password.ts', 'staff-password')

// ---------- Passwords ----------
const stored = await hashStaffPassword('Correct horse 9')
assert.match(stored, /^scrypt\$32768\$8\$1\$[A-Za-z0-9_-]{22}\$[A-Za-z0-9_-]{43}$/, 'the stored form names how it was made')
assert.ok(!stored.includes('Correct'), 'the password itself is never stored')
assert.notEqual(await hashStaffPassword('Correct horse 9'), stored, 'the same password is stored differently every time')
assert.equal(await checkStaffPassword('Correct horse 9', stored), true)
assert.equal(await checkStaffPassword('correct horse 9', stored), false, 'capital letters matter')
assert.equal(await checkStaffPassword('Correct horse 9 ', stored), false)
assert.equal(await checkStaffPassword('', stored), false)
console.log('✓ a password is stored hashed and only the right one matches')

for (const bad of [null, undefined, '', 'plain-text-password', 'scrypt$32768$8$1$$', '$2b$10$abcdefghijklmnopqrstuv', stored.slice(0, -2)]) {
  assert.equal(await checkStaffPassword('Correct horse 9', bad), false, `"${bad}" is not a stored password`)
}
// A changed work factor must be refused, not run: it could keep the server busy for minutes.
const heavy = stored.replace('$32768$', '$1073741824$')
const began = Date.now()
assert.equal(await checkStaffPassword('Correct horse 9', heavy), false)
assert.ok(Date.now() - began < 100, 'a tampered work factor is refused at once')
assert.equal(await checkStaffPassword('Correct horse 9', stored.replace('$32768$', '$16384$')), false)
console.log('✓ nothing else passes as a stored password')

// Someone with no account (or no password yet) takes as long as a real check, and never gets in.
await checkAgainstNothing('warm up')
const time = async (fn) => { const t = performance.now(); await fn(); return performance.now() - t }
const real = await time(() => checkStaffPassword('wrong', stored))
const nothing = await time(() => checkAgainstNothing('wrong'))
assert.equal(await checkAgainstNothing('Correct horse 9'), false)
assert.ok(nothing > real / 3 && nothing < real * 3, `an unknown email takes about as long as a wrong password (${nothing.toFixed(0)} ms against ${real.toFixed(0)} ms)`)
assert.ok(real > 20, `a check costs real work (${real.toFixed(0)} ms)`)
console.log('✓ an unknown email cannot be told apart by how long the answer takes')

// ---------- Tokens ----------
const tokens = new Set(Array.from({ length: 200 }, newStaffToken))
assert.equal(tokens.size, 200, 'every token is different')
for (const t of tokens) assert.ok(isStaffToken(t), `${t} is a token`)
for (const bad of [undefined, null, '', 42, 'short', `${newStaffToken()}x`, newStaffToken().slice(1), `${newStaffToken().slice(0, 42)}.`, `${newStaffToken().slice(0, 42)}/`]) {
  assert.equal(isStaffToken(bad), false, `${bad} is not a token`)
}
const token = newStaffToken()
assert.match(hashStaffToken(token), /^[0-9a-f]{64}$/)
assert.equal(hashStaffToken(token), hashStaffToken(token), 'the same token always gives the same stored value')
assert.notEqual(hashStaffToken(token), hashStaffToken(newStaffToken()))
assert.ok(!hashStaffToken(token).includes(token))
console.log('✓ login and link tokens')

// ---------- What the forms accept ----------
// ---------- The authenticator app code (second step) ----------
const { newTotpSecret, checkTotp, totpNow, totpLink } = await load('./server/utils/totp.ts', 'totp')
// The published test values (RFC 6238, SHA-1), last 6 digits.
const rfc = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ'
assert.equal(totpNow(rfc, 59e3), '287082')
assert.equal(totpNow(rfc, 1111111109e3), '081804')
assert.equal(totpNow(rfc, 20000000000e3), '353130')
const secret = newTotpSecret()
assert.match(secret, /^[A-Z2-7]{32}$/, '160 random bits in the letters the apps read')
assert.notEqual(newTotpSecret(), secret)
const at = 1_800_000_000_000
const step = checkTotp(secret, totpNow(secret, at), null, at)
assert.equal(typeof step, 'number')
assert.equal(checkTotp(secret, totpNow(secret, at), step, at), null, 'a code that was used once is refused')
assert.equal(typeof checkTotp(secret, totpNow(secret, at - 30e3), null, at), 'number', 'a phone 30 seconds behind still works')
assert.equal(checkTotp(secret, totpNow(secret, at - 90e3), null, at), null, 'an old code does not')
assert.equal(checkTotp(secret, totpNow(secret, at + 90e3), null, at), null, 'nor a code from the future')
for (const bad of ['', '12345', '1234567', 'abcdef', ' 12345']) assert.equal(checkTotp(secret, bad, null, at), null)
assert.match(totpLink(secret, 'sam@example.com'), new RegExp(`^otpauth://totp/PostingExpress\\.ai%20Admin%3Asam%40example\\.com\\?secret=${secret}&issuer=`))
console.log('✓ app codes: the standard values, used once, a little clock drift')

const { staffLoginSchema, staffForgotSchema, staffResetSchema, staffCodeSchema } = await load('./shared/utils/schemas.ts', 'schemas')
assert.deepEqual(staffLoginSchema.parse({ email: '  Sam@Example.COM ', password: 'x' }), { email: 'sam@example.com', password: 'x' }, 'the email is trimmed and lower case')
assert.equal(staffLoginSchema.safeParse({ email: 'sam@example.com', password: '' }).success, false)
assert.equal(staffLoginSchema.safeParse({ email: 'not an email', password: 'x' }).success, false)
assert.equal(staffLoginSchema.safeParse({ email: 'sam@example.com', password: 'x'.repeat(129) }).success, false, 'no endless passwords to hash')
assert.equal(staffForgotSchema.parse({ email: 'SAM@example.com' }).email, 'sam@example.com')
assert.equal(staffResetSchema.safeParse({ token, password: 'Abcdefghijk1' }).success, true)
assert.equal(staffResetSchema.safeParse({ token, password: 'Abcdefg1' }).success, false, 'a staff password has at least 12 characters')
assert.equal(staffResetSchema.safeParse({ token, password: 'onlylettersatall' }).success, false)
assert.equal(staffResetSchema.safeParse({ token: 'abc', password: 'Abcdefghijk1' }).success, false)
assert.equal(staffCodeSchema.parse({ code: ' 123 456 ' }).code, '123456', 'spaces from the app are fine')
for (const bad of ['12345', '1234567', 'abcdef', '']) assert.equal(staffCodeSchema.safeParse({ code: bad }).success, false)
console.log('✓ the login, forgot, new-password and code forms')

const { readFileSync } = await import('node:fs')
const staffAuth = readFileSync('./server/services/admin/auth.ts', 'utf8')
const resetFn = staffAuth.slice(staffAuth.indexOf('export async function staffReset'))
assert.match(resetFn, /if \(!row\.totp_enabled_at\)/, 'a password link before two-step is on does not start setup')
assert.match(resetFn, /step: 'password'/, 'that link sends the person back to the password login')
assert.match(resetFn, /totp_secret: null/, 'an unfinished authenticator secret is cleared')
assert.ok(resetFn.indexOf("step: 'password'") < resetFn.indexOf('return secondStep'), 'the authenticator step is only for an account that already has two-step login')
console.log('✓ a staff password link does not hand out the authenticator secret before two-step login is on')

console.log('\nAll staff login checks passed.')
