import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto'

// Encrypts values we must keep in the database (like a Google refresh token), so a leaked database
// dump alone is not enough to use them. The key is derived from the Supabase service key, which never
// lives in the database. Rotating that key means connected Google accounts must reconnect.
const key = () => createHash('sha256').update(`sealed:${useRuntimeConfig().supabase.serviceKey}`).digest()

export function sealSecret(plain: string): string {
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', key(), iv)
  const body = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()])
  return [iv, cipher.getAuthTag(), body].map(b => b.toString('base64url')).join('.')
}

export function openSecret(sealed: string): string {
  const [iv, tag, body] = sealed.split('.').map(p => Buffer.from(p, 'base64url'))
  const decipher = createDecipheriv('aes-256-gcm', key(), iv!)
  decipher.setAuthTag(tag!)
  return Buffer.concat([decipher.update(body!), decipher.final()]).toString('utf8')
}

// Signatures for values handed out in emailed links (like "stop these emails"), so a link cannot be made up or changed.
const signKey = () => createHash('sha256').update(`signed:${useRuntimeConfig().supabase.serviceKey}`).digest()
export const signValue = (value: string) => createHmac('sha256', signKey()).update(value).digest('base64url')
export function isSigned(value: string, signature: unknown): boolean {
  if (typeof signature !== 'string') return false
  const want = Buffer.from(signValue(value))
  const got = Buffer.from(signature)
  return got.length === want.length && timingSafeEqual(got, want)
}
