// Keeps background jobs running on Vercel.
//
// A scan, an article being written and a few smaller jobs are started by a request and carry on after its answer has
// been sent: the code hands them to `event.waitUntil(job)`. Vercel pauses a server function the moment its answer is
// sent, unless it has been told there is still work to wait for. Nitro's Vercel build does not pass that on, so on
// the live site a job started this way stopped right after it began: a scan stayed on 1% ("Crawling your website")
// until it was given up as "took too long".
//
// This hands every `event.waitUntil(job)` to Vercel, which then keeps the function running until the job ends or
// `maxDuration` (nuxt.config.ts) is reached. Anywhere else (your own computer, a plain Node server) nothing is paused
// and this does nothing.
type WaitUntil = (job: Promise<unknown>) => void

/** Where Vercel keeps the request it is serving right now. The same place its own `@vercel/functions` package reads. */
const VERCEL_REQUEST = Symbol.for('@vercel/request-context')

export default defineNitroPlugin((nitroApp) => {
  nitroApp.hooks.hook('request', (event) => {
    if (event.context.waitUntil) return
    const vercel = (globalThis as { [VERCEL_REQUEST]?: { get?: () => { waitUntil?: WaitUntil } | undefined } })[VERCEL_REQUEST]?.get?.()
    if (typeof vercel?.waitUntil !== 'function') return
    event.context.waitUntil = (job: Promise<unknown>) => vercel.waitUntil!(job)
  })
})
