import type { ModuleId } from '../../shared/utils/entitlements'
import { moduleNotHeldMessage, noSeatMessage, siteNotCoveredMessage } from '../../shared/utils/moduleTabs'
import { fillPhrase, type PhraseValues } from '../../shared/utils/phrases'

/**
 * The error a customer's request is refused with when it needs a module the account does not hold: one sentence
 * that names the module, the same one the lock card of that module means (see shared/utils/moduleTabs.ts).
 *
 * Built the way sayError builds its errors (server/utils/phrases.ts): the message is English here and is put in
 * the reader's language on its way out.
 */
export function moduleNotHeld(module: ModuleId, statusCode = 402) {
  let say: { english: string; values?: PhraseValues } | undefined
  const message = moduleNotHeldMessage(module, (english, values) => {
    say = { english, values }
    return fillPhrase(english, values)
  })
  return createError({ statusCode, message, data: { say } })
}

/**
 * The error a request is refused with when the account holds the plan, but the plan does not work on the website
 * the request is about (websites are counted per plan: see shared/utils/planCover.ts). One sentence that names the
 * plan and the website, the same one the lock card of that website means.
 */
export function siteNotCovered(module: ModuleId, domain: string, statusCode = 403) {
  let say: { english: string; values?: PhraseValues } | undefined
  const message = siteNotCoveredMessage(module, domain, (english, values) => {
    say = { english, values }
    return fillPhrase(english, values)
  })
  return createError({ statusCode, message, data: { say } })
}

/** The error a person's request is refused with when the account holds the plan and they have no seat in it. */
export function noSeat(module: ModuleId, statusCode = 403) {
  let say: { english: string; values?: PhraseValues } | undefined
  const message = noSeatMessage(module, (english, values) => {
    say = { english, values }
    return fillPhrase(english, values)
  })
  return createError({ statusCode, message, data: { say } })
}
