// Encrypt / decrypt .env <-> .env.enc so secrets can travel through git safely.
//
//   node scripts/env-crypt.mjs keygen    create .env.key (never commit it)
//   node scripts/env-crypt.mjs encrypt   .env      -> .env.enc
//   node scripts/env-crypt.mjs decrypt   .env.enc  -> .env
//
// Add --quiet to silence normal output (used by git hooks).
// Cipher: AES-256-GCM. File format: base64( iv[12] | authTag[16] | ciphertext ).
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const ENV = join(root, '.env')
const ENC = join(root, '.env.enc')
const KEY = join(root, '.env.key')

const args = process.argv.slice(2)
const quiet = args.includes('--quiet')
const cmd = args.find((a) => !a.startsWith('--'))
const log = (m) => { if (!quiet) console.log(m) }

function loadKey() {
  if (!existsSync(KEY)) return null
  const key = Buffer.from(readFileSync(KEY, 'utf8').trim(), 'hex')
  if (key.length !== 32) throw new Error('.env.key is invalid (expected 64 hex characters)')
  return key
}

function encrypt(plain, key) {
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', key, iv)
  const data = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()])
  return Buffer.concat([iv, cipher.getAuthTag(), data]).toString('base64') + '\n'
}

function decrypt(text, key) {
  const buf = Buffer.from(text.trim(), 'base64')
  const decipher = createDecipheriv('aes-256-gcm', key, buf.subarray(0, 12))
  decipher.setAuthTag(buf.subarray(12, 28))
  return Buffer.concat([decipher.update(buf.subarray(28)), decipher.final()]).toString('utf8')
}

function needKey() {
  const key = loadKey()
  if (!key) {
    log('[env-crypt] .env.key not found - copy it from your other computer, then run: npm run env:decrypt')
    process.exit(quiet ? 0 : 1)
  }
  return key
}

if (cmd === 'keygen') {
  if (existsSync(KEY)) {
    console.error('[env-crypt] .env.key already exists - refusing to overwrite it.')
    process.exit(1)
  }
  writeFileSync(KEY, randomBytes(32).toString('hex') + '\n', { mode: 0o600 })
  console.log('[env-crypt] Created .env.key. Back it up (password manager) and copy it to your other computer.')
} else if (cmd === 'encrypt') {
  if (!existsSync(ENV)) { log('[env-crypt] no .env to encrypt, skipping'); process.exit(0) }
  const key = needKey()
  const out = encrypt(readFileSync(ENV, 'utf8'), key)
  // Random IV means ciphertext changes every run; skip the write when content is unchanged
  // so commits don't pick up a meaningless .env.enc diff.
  if (existsSync(ENC)) {
    try {
      if (decrypt(readFileSync(ENC, 'utf8'), key) === readFileSync(ENV, 'utf8')) {
        log('[env-crypt] .env.enc already up to date')
        process.exit(0)
      }
    } catch { /* unreadable old file: overwrite */ }
  }
  writeFileSync(ENC, out)
  log('[env-crypt] .env -> .env.enc')
} else if (cmd === 'decrypt') {
  if (!existsSync(ENC)) { log('[env-crypt] no .env.enc to decrypt, skipping'); process.exit(0) }
  const key = needKey()
  let plain
  try {
    plain = decrypt(readFileSync(ENC, 'utf8'), key)
  } catch {
    console.error('[env-crypt] Could not decrypt .env.enc - is .env.key the same key used to encrypt it?')
    process.exit(quiet ? 0 : 1)
  }
  if (existsSync(ENV) && readFileSync(ENV, 'utf8') === plain) {
    log('[env-crypt] .env already up to date')
    process.exit(0)
  }
  writeFileSync(ENV, plain)
  log('[env-crypt] .env.enc -> .env')
} else {
  console.error('Usage: node scripts/env-crypt.mjs <keygen|encrypt|decrypt> [--quiet]')
  process.exit(1)
}
