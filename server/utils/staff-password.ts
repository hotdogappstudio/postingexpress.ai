import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto'

// Passwords and login tokens of staff accounts. Staff accounts are apart from customer accounts (which Supabase
// looks after), so their passwords are hashed here, with Node's own scrypt. Nothing in this file talks to the database.

const N = 32768 // work factor: about a tenth of a second per try
const R = 8
const P = 1
const KEY_BYTES = 32

const derive = (password: string, salt: Buffer, n: number, r: number, p: number, bytes: number) =>
  new Promise<Buffer>((resolve, reject) => {
    scrypt(password.normalize('NFKC'), salt, bytes, { N: n, r, p, maxmem: 256 * n * r }, (err, key) => (err ? reject(err) : resolve(key)))
  })

/** A password as it is stored: `scrypt$N$r$p$salt$key`. Every call gives a different result for the same password. */
export async function hashStaffPassword(password: string): Promise<string> {
  const salt = randomBytes(16)
  const key = await derive(password, salt, N, R, P, KEY_BYTES)
  return ['scrypt', N, R, P, salt.toString('base64url'), key.toString('base64url')].join('$')
}

/** True when the password is the one that was stored. Anything that is not one of our stored passwords is false. */
export async function checkStaffPassword(password: string, stored: string | null | undefined): Promise<boolean> {
  const [kind, n, r, p, salt, key] = (stored ?? '').split('$')
  if (kind !== 'scrypt' || !salt || !key) return false
  const cost = [Number(n), Number(r), Number(p)]
  // Only the settings this file has ever written, so a tampered value cannot make the server work for minutes.
  if (cost[0] !== N || cost[1] !== R || cost[2] !== P) return false
  try {
    const want = Buffer.from(key, 'base64url')
    if (want.length !== KEY_BYTES) return false
    return timingSafeEqual(await derive(password, Buffer.from(salt, 'base64url'), N, R, P, KEY_BYTES), want)
  } catch {
    return false
  }
}

let decoy: Promise<string> | undefined
/**
 * Checks a password against nothing, taking as long as a real check. Used when the email is not a staff account, so
 * the time the answer takes does not give away which emails are.
 */
export async function checkAgainstNothing(password: string): Promise<false> {
  decoy ??= hashStaffPassword(randomBytes(18).toString('base64url'))
  await checkStaffPassword(password, await decoy)
  return false
}

/** A fresh random token for a login session or a password link: 43 characters that are safe in a link. */
export const newStaffToken = () => randomBytes(32).toString('base64url')
export const isStaffToken = (v: unknown): v is string => typeof v === 'string' && /^[A-Za-z0-9_-]{43}$/.test(v)
/** What is stored instead of the token itself, so a copy of the database cannot be used to log in. */
export const hashStaffToken = (token: string) => createHash('sha256').update(token).digest('hex')
