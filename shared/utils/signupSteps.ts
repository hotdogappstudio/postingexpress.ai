/**
 * The steps of the free check (/scan) and its sign-up box, in the order a visitor goes through them. The page tells
 * the server each time a step is reached (app/composables/useSignupSteps.ts), the server only counts
 * (server/api/site/signup-step.post.ts), and the admin's Marketing page shows where people stop.
 *
 *   opened    the free check was opened for a website
 *   signup    the sign-up box was opened on its first step (create an account)
 *   email     an account was created with an email and password (the confirmation email went out)
 *   social    a Google, LINE, Facebook or Naver button was pressed
 *   plan      the plan step was reached (the person is logged in by then)
 *   payment   the payment step was reached
 *   checkout  the button that leads to the payment page was pressed
 *   started   a free trial or a plan was started
 */
export const SIGNUP_STEPS = ['opened', 'signup', 'email', 'social', 'plan', 'payment', 'checkout', 'started'] as const
export type SignupStep = (typeof SIGNUP_STEPS)[number]
export const isSignupStep = (v: unknown): v is SignupStep => SIGNUP_STEPS.includes(v as SignupStep)

/** One count from the database: how often a step was reached on one kind of device. */
export interface SignupStepFact { step: string; device: string; times: number }

/** One line of the admin's report. `detail` says how many of the step before came this far. */
export interface SignupFunnelRow { key: string; label: string; value: number; detail: string }

// The report is for staff, so it is English only (the admin area is not translated).
const ROWS: { key: string; label: string; steps: SignupStep[] }[] = [
  { key: 'opened', label: 'Opened the free check', steps: ['opened'] },
  { key: 'signup', label: 'Opened the sign-up box', steps: ['signup'] },
  { key: 'account', label: 'Chose how to sign up', steps: ['email', 'social'] },
  { key: 'plan', label: 'Reached the plan step', steps: ['plan'] },
  { key: 'payment', label: 'Reached the payment step', steps: ['payment'] },
  { key: 'checkout', label: 'Went on to the payment page', steps: ['checkout'] },
  { key: 'started', label: 'Started a trial or a plan', steps: ['started'] }
]

const share = (part: number, whole: number) => (whole > 0 ? `${Math.round(part / whole * 100)}%` : '')

/**
 * The seven lines of the report, in order. Under each line: what share of the step before came this far, and what
 * share of the people on this step were on a phone. The "Chose how to sign up" line also says which way: an email
 * and password (the account exists from then on), or a social login button (the account exists once they come back).
 */
export function buildSignupFunnel(facts: SignupStepFact[]): SignupFunnelRow[] {
  const times = (steps: readonly string[], device?: string) =>
    facts.filter(f => steps.includes(f.step) && (!device || f.device === device)).reduce((n, f) => n + Math.max(0, f.times), 0)
  let before = 0
  return ROWS.map((row, i) => {
    const value = times(row.steps)
    const parts: string[] = []
    if (i > 0 && before > 0) parts.push(`${share(value, before)} of the step before`)
    if (row.key === 'account' && value > 0) parts.push(`${times(['email'])} with email, ${times(['social'])} pressed a social login`)
    if (value > 0) parts.push(`${share(times(row.steps, 'mobile'), value)} on a phone`)
    before = value
    return { key: row.key, label: row.label, value, detail: parts.join(' · ') }
  })
}
