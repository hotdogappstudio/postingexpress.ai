import { createTicket } from '../../services/support.service'

// Public: anyone can send a question from the help bubble, logged in or not.
export default defineEventHandler(async (event) => {
  rateLimit(event, 'support-ticket', 5, 10 * 60_000)
  const { company, ...input } = await validateBody(event, supportTicketSchema)
  // Hidden field a real person never fills in. Answer as if it worked so bots learn nothing.
  if (company) return { ticketNo: 'PX-0000', confirmed: true }
  await ipLimit(event, 'support-ticket', 10, 60 * 60_000)
  // Every ticket emails the address typed in, so one address gets at most 5 an hour, whoever sends them.
  await accountLimit(input.email.trim().toLowerCase(), 'support-ticket', 5)
  return createTicket(event, input)
})
