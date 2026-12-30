// In the test environment, log every /api/ request (status + time) and every error our API throws.
export default defineNitroPlugin((nitroApp) => {
  if (!isTestEnv()) return

  const started = new WeakMap<object, number>()
  nitroApp.hooks.hook('request', (event) => {
    started.set(event, Date.now())
  })

  nitroApp.hooks.hook('afterResponse', (event) => {
    if (!event.path.startsWith('/api/')) return
    const ms = Date.now() - (started.get(event) ?? Date.now())
    console.log(`[debug:api] ${event.method} ${event.path.split('?')[0]} -> ${event.node.res.statusCode} (${ms}ms)`)
  })

  nitroApp.hooks.hook('error', (error, ctx) => {
    const event = ctx?.event
    if (event && !event.path.startsWith('/api/')) return
    const where = event ? `${event.method} ${event.path.split('?')[0]}` : 'server'
    const status = (error as { statusCode?: number }).statusCode
    console.error(`[debug:api] ERROR ${where}${status ? ` (${status})` : ''}:`, error.cause ?? error)
  })
})
