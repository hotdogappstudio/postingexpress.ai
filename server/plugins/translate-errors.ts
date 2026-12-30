// Every message the server answers a customer with ("Website not found.") leaves in the customer's language.
// This runs for each error just before it is sent, so the hundreds of places that write such a message stay as
// they are, in English. See server/utils/phrases.ts.
export default defineNitroPlugin((nitroApp) => {
  nitroApp.hooks.hook('error', (error, ctx) => {
    const event = ctx?.event
    // Only what our own API answers. A page that fails to draw, or a crash, is not a message to translate.
    if (!event || !event.path.startsWith('/api/')) return
    if (!(error as { statusCode?: number }).statusCode) return
    try {
      translateError(event, error as { message?: string, data?: unknown })
    } catch {
      // Never let a translation problem hide the real message.
    }
  })
})
