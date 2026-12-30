import { subscribe } from '../../services/newsletter.service'

// Public: anyone can join the Learn hub newsletter. Double opt-in, so nothing is sent to an address until its owner confirms.
export default defineEventHandler(async (event) => {
  rateLimit(event, 'newsletter', 5, 10 * 60_000)
  const { company, ...input } = await validateBody(event, newsletterSchema)
  // Hidden field a real person never fills in. Answer as if it worked so bots learn nothing.
  if (company) return { ok: true }
  await ipLimit(event, 'newsletter', 10, 60 * 60_000)
  await subscribe(event, input)
  return { ok: true }
})
