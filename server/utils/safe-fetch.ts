import { lookup as lookupEach, type LookupAddress } from 'node:dns'
import { lookup } from 'node:dns/promises'
import { isIP } from 'node:net'
import { gunzipSync } from 'node:zlib'
import { Agent, fetch as undiciFetch } from 'undici'
import { decodePage } from './page-text'

export const CRAWLER_UA = 'Mozilla/5.0 (compatible; PostingExpressBot/1.0; +https://postingexpress.ai/bot)'

function isPrivateIp(ip: string) {
  ip = ip.toLowerCase()
  const mapped = ip.startsWith('::ffff:')
  if (mapped) ip = ip.slice(7)
  // The same IPv4 address written in hex, as addresses like http://[::ffff:127.0.0.1] are rewritten (::ffff:7f00:1).
  const hex = mapped ? ip.match(/^([0-9a-f]{1,4}):([0-9a-f]{1,4})$/) : null
  if (hex) {
    const n = (parseInt(hex[1]!, 16) << 16 | parseInt(hex[2]!, 16)) >>> 0
    ip = [n >>> 24, (n >>> 16) & 255, (n >>> 8) & 255, n & 255].join('.')
  }
  if (isIP(ip) === 4) {
    const [a, b, c] = ip.split('.').map(Number) as [number, number, number]
    // Local proxies and VPNs in "fake IP" mode answer DNS with 198.18.0.0/15, so it's only blocked outside dev.
    const benchmarkRange = a === 198 && (b === 18 || b === 19) && !import.meta.dev
    return a === 0 || a === 10 || a === 127 || (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254)
      || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 192 && b === 0 && c === 0) || benchmarkRange || a >= 224
  }
  // NAT64 (64:ff9b::) and 6to4 (2002::) carry an IPv4 address inside, which could be a private one.
  return ip === '::' || ip === '::1' || ip.startsWith('fc') || ip.startsWith('fd') || ip.startsWith('fe8') || ip.startsWith('fe9')
    || ip.startsWith('fea') || ip.startsWith('feb') || ip.startsWith('ff') || ip.startsWith('64:ff9b:') || ip.startsWith('2002:')
}

const hostChecks = new Map<string, Promise<boolean>>()

/** True when the host resolves only to public addresses. Cached per host for the process. */
export function isPublicHost(host: string): Promise<boolean> {
  if (!hostChecks.has(host)) {
    hostChecks.set(host, (async () => {
      if (host === 'localhost' || host.endsWith('.local') || host.endsWith('.internal')) return false
      if (isIP(host)) return !isPrivateIp(host)
      try {
        const addrs = await lookup(host, { all: true })
        return addrs.length > 0 && addrs.every(a => !isPrivateIp(a.address))
      } catch {
        return false
      }
    })())
    if (hostChecks.size > 5000) hostChecks.clear()
  }
  return hostChecks.get(host)!
}

// isPublicHost answers early with a clear message, but fetch looks the name up again when it connects, and a website
// can answer "public" the first time and "private" the second. This agent checks the address it actually connects to.
const publicAgent = new Agent({
  connect: {
    lookup(hostname, options, callback) {
      lookupEach(hostname, options, (err, address, family) => {
        if (err) return callback(err, address, family)
        const all = Array.isArray(address) ? address as LookupAddress[] : [{ address, family } as LookupAddress]
        if (!all.length || all.some(a => isPrivateIp(a.address))) {
          return callback(Object.assign(new Error('This address is not a public website.'), { code: 'EPRIVATE' }), address, family)
        }
        callback(null, address, family)
      })
    }
  }
})

function refusePrivate(url: string): never {
  logSecurity(undefined, 'ssrf_blocked', { detail: { url: url.slice(0, 300) } })
  throw new Error('This address is not a public website.')
}

/** fetch() that only ever connects to public addresses. Use it for every address a customer or another website chose. */
export async function publicFetch(url: string, init: RequestInit = {}): Promise<Response> {
  // An address written as numbers is connected to without a lookup, so it is checked here.
  const host = new URL(url).hostname.replace(/^\[|\]$/g, '')
  if (isIP(host) && isPrivateIp(host)) refusePrivate(url)
  try {
    return await undiciFetch(url, { ...init, dispatcher: publicAgent } as never) as unknown as Promise<Response>
  } catch (err) {
    if ((err as { code?: string }).code === 'EPRIVATE') refusePrivate(url)
    throw err
  }
}

export interface SafeResponse {
  url: string
  status: number
  redirects: string[]
  headers: Headers
  body: string
  ms: number
  bytes: number
}

/**
 * GET a public URL. Redirects are followed by hand so every hop is checked against private
 * networks, and bodies are capped so a huge page cannot exhaust memory.
 */
export async function safeFetch(url: string, opts: { timeoutMs?: number; maxBytes?: number; method?: 'GET' | 'HEAD'; readBody?: boolean } = {}): Promise<SafeResponse> {
  const { timeoutMs = 12_000, maxBytes = 3_000_000, method = 'GET', readBody = true } = opts
  const started = Date.now()
  const redirects: string[] = []
  let current = url

  for (let hop = 0; hop <= 5; hop++) {
    const u = new URL(current)
    if (!['http:', 'https:'].includes(u.protocol) || (u.port && !['80', '443'].includes(u.port))) {
      throw new Error('Only normal web addresses can be scanned.')
    }
    if (!(await isPublicHost(u.hostname))) refusePrivate(current)

    const res = await publicFetch(current, {
      method,
      redirect: 'manual',
      signal: AbortSignal.timeout(timeoutMs),
      headers: { 'user-agent': CRAWLER_UA, accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8' }
    })
    const location = res.headers.get('location')
    if (res.status >= 300 && res.status < 400 && location) {
      redirects.push(current)
      current = new URL(location, current).toString()
      await res.body?.cancel()
      continue
    }

    let body = ''
    let bytes = 0
    if (readBody && method === 'GET' && res.body) {
      const reader = res.body.getReader()
      const chunks: Uint8Array[] = []
      while (true) {
        const { done, value } = await reader.read()
        if (done) break
        bytes += value.byteLength
        if (bytes > maxBytes) { await reader.cancel(); break }
        chunks.push(value)
      }
      let raw = Buffer.concat(chunks)
      // A gzip file itself (like sitemap.xml.gz), not gzip transfer encoding, which fetch already undoes.
      if (raw[0] === 0x1f && raw[1] === 0x8b) {
        try {
          raw = gunzipSync(raw, { maxOutputLength: maxBytes * 10 })
        } catch {
          raw = Buffer.alloc(0)
        }
      }
      body = decodePage(raw, res.headers.get('content-type'))
    } else {
      await res.body?.cancel()
    }
    return { url: current, status: res.status, redirects, headers: res.headers, body, ms: Date.now() - started, bytes }
  }
  throw new Error('Too many redirects.')
}
