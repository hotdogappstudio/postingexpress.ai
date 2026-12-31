import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto'

// The 6-digit codes of authenticator apps (RFC 6238: SHA-1, 30 seconds, 6 digits, the settings every app reads).
// Nothing in this file talks to the database.

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'
const STEP_SECONDS = 30

/** A new secret, in the Base32 letters the apps expect (32 characters, 160 bits). */
export function newTotpSecret(): string {
  const bytes = randomBytes(20)
  let bits = ''
  for (const b of bytes) bits += b.toString(2).padStart(8, '0')
  return bits.match(/.{5}/g)!.map(chunk => ALPHABET[parseInt(chunk, 2)]).join('')
}

function decode(secret: string): Buffer {
  let bits = ''
  for (const ch of secret.replace(/=+$/, '').toUpperCase()) {
    const i = ALPHABET.indexOf(ch)
    if (i < 0) throw new Error('not a Base32 secret')
    bits += i.toString(2).padStart(5, '0')
  }
  return Buffer.from(bits.match(/.{8}/g)!.map(byte => parseInt(byte, 2)))
}

function codeAt(key: Buffer, step: number): string {
  const counter = Buffer.alloc(8)
  counter.writeBigUInt64BE(BigInt(step))
  const mac = createHmac('sha1', key).update(counter).digest()
  const at = mac[mac.length - 1]! & 0xf
  return String((mac.readUInt32BE(at) & 0x7fffffff) % 1_000_000).padStart(6, '0')
}

/**
 * The 30-second step a code belongs to, or null when it is wrong. The step before and after count too, for a phone
 * clock that is a little off. A step at or below `usedStep` is refused, so a code that was seen cannot be used again.
 */
export function checkTotp(secret: string, code: string, usedStep: number | null = null, now = Date.now()): number | null {
  if (!/^\d{6}$/.test(code)) return null
  const key = decode(secret)
  const current = Math.floor(now / 1000 / STEP_SECONDS)
  let found: number | null = null
  for (const step of [current - 1, current, current + 1]) {
    // Every step is checked, whatever matched, so the time taken does not tell which one did.
    if (timingSafeEqual(Buffer.from(codeAt(key, step)), Buffer.from(code)) && (usedStep === null || step > usedStep)) found = step
  }
  return found
}

/** What the QR code holds: the app reads the secret and shows "PostingExpress.ai Admin (email)". */
export const totpLink = (secret: string, email: string) =>
  `otpauth://totp/${encodeURIComponent(`PostingExpress.ai Admin:${email}`)}?secret=${secret}&issuer=${encodeURIComponent('PostingExpress.ai Admin')}&algorithm=SHA1&digits=6&period=${STEP_SECONDS}`

/** The code an app shows right now. Only for tests. */
export const totpNow = (secret: string, now = Date.now()) => codeAt(decode(secret), Math.floor(now / 1000 / STEP_SECONDS))
