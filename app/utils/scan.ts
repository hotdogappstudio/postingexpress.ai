export const screenshotUrl = (host: string) =>
  `https://api.microlink.io/?url=${encodeURIComponent(`https://${host}`)}&screenshot=true&meta=false&embed=screenshot.url&viewport.width=1280&viewport.height=960`

// Used when Microlink fails or its free daily limit is reached. Answers with a small
// placeholder image until the capture is ready, so it has to be polled.
export const fallbackScreenshotUrl = (host: string, attempt: number) =>
  `https://s.wordpress.com/mshots/v1/${encodeURIComponent(`https://${host}`)}?w=1280&h=960&a=${attempt}`

// Both services cache a capture once it has been made, so requesting it early
// (while the visitor is still typing) makes it load instantly on the scan page.
const warmed = new Set<string>()
export function warmScreenshot(host: string) {
  if (!import.meta.client || !host || warmed.has(host)) return
  warmed.add(host)
  new Image().src = screenshotUrl(host)
  new Image().src = fallbackScreenshotUrl(host, -1)
}

/**
 * What a "check my website" form says when it refuses what was typed. It names the thing to change: one visitor was
 * refused nine times in a minute by a form that only repeated "please type your website". Empty when the website is fine.
 */
export function websiteFormError(typed: string): string {
  const problem = domainProblem(typed)
  if (!problem) return ''
  if (problem.reason === 'email') return tx('Enter your website, e.g. yourshop.com')
  if (problem.reason === 'ending') return tx('Add the ending of your website, like {example}', { example: problem.example || 'yourshop.com' })
  return tx('Oops! Please type your website, like yourshop.com')
}

/**
 * What a report's AI numbers are based on, in one sentence: "Based on 5 customer questions on ChatGPT, each asked
 * 2–3 times and averaged." The size differs by plan (see AI_SCAN_LIMITS), so every page that shows the numbers says it.
 *
 * `locked`: a free-trial report, where the hidden assistants carry filler names (server/services/scan/lock.ts). Two
 * assistants are then counted too, because the second name is not a real one.
 */
export function aiBasisText(v: VisibilityResult, locked = false): string {
  const n = v.questions.length
  // One or two assistants are named ("ChatGPT and Gemini"); more are counted.
  const names = v.engines.map(e => e.name)
  const who = names.length > 2 || (locked && names.length === 2)
    ? tx('{count} AI assistants', { count: names.length })
    : names.length === 2 ? tx('{first} and {second}', { first: names[0]!, second: names[1]! }) : names.join('')
  const from = v.runsPerQuestion
  if (from > 1) {
    return n === 1
      ? tx('Based on {n} customer question on {who}, each asked {from}–{to} times and averaged.', { n, who, from, to: from + 1 })
      : tx('Based on {n} customer questions on {who}, each asked {from}–{to} times and averaged.', { n, who, from, to: from + 1 })
  }
  return n === 1
    ? tx('Based on {n} customer question on {who}, each asked once.', { n, who })
    : tx('Based on {n} customer questions on {who}, each asked once.', { n, who })
}

export function hash(text: string) {
  let h = 2166136261
  for (const c of text) h = Math.imul(h ^ c.charCodeAt(0), 16777619)
  return h >>> 0
}
