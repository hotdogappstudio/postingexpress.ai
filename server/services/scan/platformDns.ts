import { resolveCname } from 'node:dns/promises'
import { platformFromHostnames } from './platform'

const withTimeout = <T>(p: Promise<T>, ms: number): Promise<T | null> =>
  Promise.race([p, new Promise<null>(resolve => setTimeout(() => resolve(null), ms))])

/** Follows a name's CNAME chain (a few hops at most). Names with no CNAME, or that fail to resolve, give an empty list. */
async function cnameChain(name: string): Promise<string[]> {
  const chain: string[] = []
  let current = name
  for (let i = 0; i < 4; i++) {
    const next = (await withTimeout(resolveCname(current).catch(() => [] as string[]), 3000))?.[0]
    if (!next || chain.includes(next)) break
    chain.push(next)
    current = next
  }
  return chain
}

/**
 * Names the platform from where the website's address points, for when the homepage can't be read (for example a 403).
 * Checks the bare domain and the www version, since shops usually point only one of them at the builder.
 */
export async function detectPlatformByDns(host: string): Promise<string | null> {
  const bare = host.replace(/^www\./i, '')
  const chains = await Promise.all([bare, `www.${bare}`].map(cnameChain))
  return platformFromHostnames(chains.flat())
}
