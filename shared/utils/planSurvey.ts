import { pickName, pickProblem, type ModulePick } from './modules'
import { fillPhrase, phrase, type Say } from './phrases'
import { AI_SCAN_LIMITS, PLANS, SCAN_QUOTAS, planIncludes, type PlanExtra, type PlanId } from './plans'

/**
 * The plan survey ("Help me choose my plan"): a few questions that end in a suggestion, SEO & GEO Scan, AI Content or both,
 * each in a size. Asked for by the owner on 29 December 2026, who also wants every finished survey kept, to compare
 * later what was suggested with what the customer really took: when customers do not follow the suggestion, the
 * survey is not helping them.
 *
 * The rule is simple on purpose. The first question says which plans. Every other answer asks for a smallest size,
 * and a plan gets the largest size any of its answers asks for. An answer is one of the sizes' own numbers (how many
 * full scans, how many articles, how many websites), read from the tables the server counts with, so the survey can
 * never promise something a size does not have, and it follows when a number is changed. One question has a list of
 * its own, CHANGES_ASKED; its sizes are read from the same tables.
 *
 * The page shows it (app/components/PlanSurvey.vue), the server works the suggestion out again from the answers
 * before it keeps them (server/services/planSurvey.service.ts), and the admin area reports on them (surveyReport).
 */

/**
 * Which wording of the questions this is. Change it whenever a question, an answer or the rule changes its meaning:
 * the admin report counts each version by itself, so old answers are never mixed with new questions.
 */
export const SURVEY_VERSION = '2026-12-29b'

/**
 * The answers to "How often does your website change?", in times a month; the last one reads "or more". The owner's
 * own list (29 December 2026), and the one question whose answers are not a size's numbers: the quick refreshes of
 * the sizes, up to 30 a month, were "too often, not realistic" for a small business. The size an answer needs is
 * still worked out from the quick refreshes each size has.
 */
export const CHANGES_ASKED: readonly number[] = [1, 2, 4, 6]

/** Where the survey can be opened: the price cards (home page and Pricing), and the plan step of the sign-up box. */
export const SURVEY_PLACES = ['cards', 'signup'] as const
export type SurveyPlace = (typeof SURVEY_PLACES)[number]

/** The two plans that have a size of their own. */
export type SurveyModule = 'scan' | 'content'
const MODULES_ASKED: readonly SurveyModule[] = ['scan', 'content']

export type SurveyQuestionId = 'goal' | 'sites' | 'team' | 'changes' | 'checks' | 'assistants' | 'rivals' | 'articles' | 'audience'
/** One answer. `size` is the smallest size that gives what the answer asks for (null on the first question). */
export interface SurveyOption { id: string; label: string; size: PlanId | null }
/** One question. `about` says which plans its answer sizes: the question is only asked when one of them is wanted. */
export interface SurveyQuestion { id: SurveyQuestionId; about: readonly SurveyModule[]; text: string; hint?: string; options: SurveyOption[] }
/** The answers: the id of the option picked, for each question that was asked. */
export type SurveyAnswers = Partial<Record<SurveyQuestionId, string>>

const SIZES = Object.keys(PLANS) as PlanId[]
const rank = (size: PlanId | null | undefined) => (size ? SIZES.indexOf(size) : -1)
const largest = (sizes: (PlanId | null)[]): PlanId => sizes.reduce<PlanId>((top, s) => (rank(s) > rank(top) ? s! : top), SIZES[0]!)

/**
 * One answer for each size, made from a number of that size (its websites, its full scans). A size whose number is
 * not larger than the one before it gets no answer of its own: it would be the same answer twice.
 */
function bySize(number: (size: PlanId) => number, label: (count: number, before: number) => string): SurveyOption[] {
  const options: SurveyOption[] = []
  let before = 0
  for (const size of SIZES) {
    const count = number(size)
    if (count <= before) continue
    options.push({ id: size, label: label(count, before), size })
    before = count
  }
  return options
}

/** Yes or no to something only some sizes have: "yes" needs the smallest size that has all of it. */
function yesNo(extras: readonly PlanExtra[], say: Say): SurveyOption[] {
  const size = SIZES.find(id => extras.every(extra => planIncludes(id, extra))) ?? SIZES[SIZES.length - 1]!
  // Their own two sentences, not the "Yes" and "No" of the plan tables: in some languages those read "has it" and
  // "does not have it", which is no answer to "Do you want …?".
  return [
    { id: 'yes', label: say(phrase('Yes, please')), size },
    { id: 'no', label: say(phrase('No, thanks')), size: SIZES[0]! }
  ]
}

/**
 * Every question, in the order they are asked. `say` puts a sentence into words: a page hands over tx(), left out
 * the questions are in English (the server, the admin area, the tests).
 */
export const surveyQuestions = (say: Say = fillPhrase): SurveyQuestion[] => [
  {
    id: 'goal', about: [],
    text: say(phrase('What do you want PostingExpress.ai to do for you?')),
    options: [
      { id: 'scan', label: say(phrase('Show me how Google and the AI assistants see my website, and what to fix')), size: null },
      { id: 'content', label: say(phrase('Write and publish blog articles for me')), size: null },
      { id: 'both', label: say(phrase('Both')), size: null }
    ]
  },
  {
    // Each plan works on as many websites as its own size has, so this one sizes both.
    id: 'sites', about: MODULES_ASKED,
    text: say(phrase('How many websites should it work on?')),
    options: bySize(size => PLANS[size].siteLimit, (count, before) =>
      (count - before > 1 ? say(phrase('{from} to {to}'), { from: before + 1, to: count }) : String(count)))
  },
  {
    id: 'team', about: MODULES_ASKED,
    text: say(phrase('How many people in your team will use it?')),
    options: bySize(size => PLANS[size].seatLimit, count =>
      (count === 1 ? say(phrase('Just me')) : say(phrase('Up to {count} people'), { count })))
  },
  {
    // A quick refresh is what checks a website again after it changed.
    id: 'changes', about: ['scan'],
    text: say(phrase('How often does your website change: new products or services, photos, videos or pages?')),
    hint: say(phrase('After a change, a quick refresh checks your website again.')),
    options: CHANGES_ASKED.map((count, i) => {
      const more = i === CHANGES_ASKED.length - 1
      return {
        id: more ? `${count}+` : String(count),
        label: more ? say(phrase('{count} times a month or more'), { count })
          : count === 1 ? say(phrase('Once a month')) : say(phrase('{count} times a month'), { count }),
        // The smallest size with a quick refresh for every change.
        size: SIZES.find(size => SCAN_QUOTAS[size].lite >= count) ?? SIZES[SIZES.length - 1]!
      }
    })
  },
  {
    id: 'checks', about: ['scan'],
    text: say(phrase('How often do you want a full, deep check of your SEO and GEO progress?')),
    hint: say(phrase('A full scan checks your whole website and asks the AI assistants about your business.')),
    options: bySize(size => SCAN_QUOTAS[size].full, count =>
      (count === 1 ? say(phrase('Once a month')) : say(phrase('Up to {count} times a month'), { count })))
  },
  {
    id: 'assistants', about: ['scan'],
    text: say(phrase('How many AI assistants, such as ChatGPT and Gemini, should we ask about your business?')),
    options: bySize(size => AI_SCAN_LIMITS[size].engines, count =>
      (count === 1 ? String(count) : say(phrase('Up to {count}'), { count })))
  },
  {
    id: 'rivals', about: ['scan'],
    text: say(phrase('Do you want to see the keywords your competitors are found for, and who links to your website?')),
    options: yesNo(['rivals', 'backlinks'], say)
  },
  {
    id: 'articles', about: ['content'],
    text: say(phrase('How many blog articles do you want published each month?')),
    options: bySize(size => PLANS[size].articlesPerMonth, count => say(phrase('Up to {count}'), { count }))
  },
  {
    id: 'audience', about: ['content'],
    text: say(phrase('Should the articles be written for a target audience that we describe for you?')),
    options: yesNo(['personas'], say)
  }
]

/** Which of the two plans the first answer asks for. Nothing before it is answered. */
const wanted = (answers: SurveyAnswers): SurveyModule[] =>
  (answers.goal === 'both' ? [...MODULES_ASKED] : answers.goal === 'scan' || answers.goal === 'content' ? [answers.goal] : [])

/** The questions these answers lead through, in order: the first one, then the ones about the plans that are wanted. */
export function surveyPath(answers: SurveyAnswers): SurveyQuestionId[] {
  const plans = wanted(answers)
  return surveyQuestions().filter(q => q.id === 'goal' || q.about.some(m => plans.includes(m))).map(q => q.id)
}

/**
 * Reads answers that arrived from outside (the browser, the database). Gives back only the questions on their path,
 * and null when one of them has no answer or an answer that is not on the list: a survey is kept whole or not at all.
 */
export function cleanSurveyAnswers(raw: unknown): SurveyAnswers | null {
  if (!raw || typeof raw !== 'object') return null
  const given = raw as Record<string, unknown>
  const questions = surveyQuestions()
  const goal = questions[0]!.options.find(o => o.id === given.goal)?.id
  if (!goal) return null
  const clean: SurveyAnswers = { goal }
  for (const id of surveyPath(clean)) {
    const option = questions.find(q => q.id === id)!.options.find(o => o.id === given[id])
    if (!option) return null
    clean[id] = option.id
  }
  return clean
}

/** The size each wanted plan needs, and the questions whose answer asked for it. */
function sized(answers: SurveyAnswers): Partial<Record<SurveyModule, { size: PlanId; because: SurveyQuestionId[] }>> {
  const out: Partial<Record<SurveyModule, { size: PlanId; because: SurveyQuestionId[] }>> = {}
  const questions = surveyQuestions()
  for (const module of wanted(answers)) {
    const asked = questions.filter(q => q.about.includes(module))
      .map(q => ({ id: q.id, size: q.options.find(o => o.id === answers[q.id])?.size ?? null }))
    const size = largest(asked.map(a => a.size))
    out[module] = { size, because: asked.filter(a => a.size === size).map(a => a.id) }
  }
  return out
}

/**
 * What the answers lead to: the plans that are wanted, each in the largest size one of its answers asks for. Null
 * when the answers are not complete. Social Publish is never suggested: it is not on sale.
 */
export function surveySuggestion(raw: unknown): ModulePick | null {
  const answers = cleanSurveyAnswers(raw)
  if (!answers) return null
  const sizes = sized(answers)
  const pick: ModulePick = { scan: sizes.scan?.size ?? null, content: sizes.content?.size ?? null, social: false }
  return pickProblem(pick) === null ? pick : null
}

/**
 * Why a suggested plan has its size: the questions whose answer asked for exactly that size. Empty for a plan that
 * is not suggested, and for the smallest size (nothing asked for more).
 */
export function surveyReasons(raw: unknown): Record<SurveyModule, SurveyQuestionId[]> {
  const answers = cleanSurveyAnswers(raw)
  const sizes: ReturnType<typeof sized> = answers ? sized(answers) : {}
  const why = (module: SurveyModule) => {
    const found = sizes[module]
    return found && rank(found.size) > 0 ? found.because : []
  }
  return { scan: why('scan'), content: why('content') }
}

// ---------- Suggested against taken ----------

/**
 * What a customer did with a suggestion, once they started a trial or a plan:
 *   same     took exactly the plans and sizes that were suggested
 *   bigger   the same plans, at least one in a bigger size and none smaller
 *   smaller  the same plans, at least one in a smaller size and none bigger
 *   mixed    the same plans, one bigger and one smaller
 *   other    other plans: one more, one fewer, or the other one
 * Social Publish is left out: the survey never suggests it.
 */
export const SURVEY_OUTCOMES = ['same', 'bigger', 'smaller', 'mixed', 'other'] as const
export type SurveyOutcome = (typeof SURVEY_OUTCOMES)[number]
type Sizes = Pick<ModulePick, SurveyModule>

export function surveyFollowed(suggested: Sizes, picked: Sizes): SurveyOutcome {
  if (MODULES_ASKED.some(m => !suggested[m] !== !picked[m])) return 'other'
  const moves = MODULES_ASKED.filter(m => suggested[m]).map(m => rank(picked[m]) - rank(suggested[m]))
  const up = moves.some(d => d > 0)
  const down = moves.some(d => d < 0)
  return up && down ? 'mixed' : up ? 'bigger' : down ? 'smaller' : 'same'
}

// ---------- The admin report ----------

/** One finished survey, as the database keeps it (the table `plan_surveys`). */
export interface SurveyFact {
  id: string
  at: string
  version: string
  answers: SurveyAnswers
  suggested: Sizes
  /** "Use these plans" was pressed on the last screen. */
  used: boolean
  place: string
  language: string
  country: string
  device: string
  /** This visitor went on to the payment page (the survey then belongs to an account). */
  linked: boolean
  /** What that account took when its trial or plan started. Null while it has not. */
  picked: Sizes | null
}

export interface SurveyReport {
  /** Every version of the questions there are surveys of, newest first, with how many. */
  versions: { version: string; finished: number }[]
  /** The version the numbers below are about. */
  version: string
  finished: number
  /** Pressed "Use these plans". */
  used: number
  /** Went on to the payment page. */
  linked: number
  /** Started a trial or a plan. */
  started: number
  /** Of those who started: what they took, against what was suggested. */
  outcomes: Record<SurveyOutcome, number>
  /** Of those who pressed "Use these plans" and started: how many, and how many of them kept the suggestion. */
  usedStarted: number
  usedSame: number
  /** The same, suggestion by suggestion, most suggested first. */
  suggestions: { name: string; finished: number; started: number; same: number }[]
  /** How often each answer was given. `asked` is how many were asked the question at all. */
  questions: { id: string; text: string; asked: number; options: { id: string; label: string; times: number }[] }[]
  /** The newest surveys, one by one. */
  recent: { id: string; at: string; place: string; country: string; language: string; device: string; suggested: string; used: boolean; linked: boolean; picked: string | null; outcome: SurveyOutcome | null }[]
}

const nameOf = (sizes: Sizes) => pickName({ scan: sizes.scan, content: sizes.content, social: false }) || 'Nothing'

/**
 * The report of the admin area (Subscriptions → Plan survey), for one version of the questions: the newest one there
 * are surveys of, unless another is asked for. Plain English: the admin area is not translated.
 */
export function surveyReport(facts: readonly SurveyFact[], version?: string): SurveyReport {
  const counts = new Map<string, number>()
  for (const f of facts) counts.set(f.version, (counts.get(f.version) ?? 0) + 1)
  const versions = [...counts].map(([v, finished]) => ({ version: v, finished })).sort((a, b) => b.version.localeCompare(a.version))
  const shown = version && counts.has(version) ? version : versions[0]?.version ?? SURVEY_VERSION
  const rows = facts.filter(f => f.version === shown).sort((a, b) => b.at.localeCompare(a.at))

  const outcomes = Object.fromEntries(SURVEY_OUTCOMES.map(o => [o, 0])) as Record<SurveyOutcome, number>
  const bySuggestion = new Map<string, { name: string; finished: number; started: number; same: number }>()
  let usedStarted = 0
  let usedSame = 0
  for (const f of rows) {
    const name = nameOf(f.suggested)
    const line = bySuggestion.get(name) ?? { name, finished: 0, started: 0, same: 0 }
    line.finished++
    if (f.picked) {
      const outcome = surveyFollowed(f.suggested, f.picked)
      outcomes[outcome]++
      line.started++
      if (outcome === 'same') line.same++
      if (f.used) {
        usedStarted++
        if (outcome === 'same') usedSame++
      }
    }
    bySuggestion.set(name, line)
  }

  // The questions as they are worded today. An answer of an older version that is no longer on the list is shown
  // by its id, after the ones that are.
  const questions = surveyQuestions().map((q) => {
    const given = rows.map(f => f.answers[q.id]).filter((a): a is string => typeof a === 'string')
    const known = q.options.map(o => ({ id: o.id, label: o.label, times: given.filter(a => a === o.id).length }))
    const gone = [...new Set(given.filter(a => !q.options.some(o => o.id === a)))].map(id => ({ id, label: id, times: given.filter(a => a === id).length }))
    return { id: q.id, text: q.text, asked: given.length, options: [...known, ...gone] }
  })

  return {
    versions, version: shown,
    finished: rows.length,
    used: rows.filter(f => f.used).length,
    linked: rows.filter(f => f.linked).length,
    started: rows.filter(f => f.picked).length,
    outcomes, usedStarted, usedSame,
    suggestions: [...bySuggestion.values()].sort((a, b) => b.finished - a.finished || a.name.localeCompare(b.name)),
    questions,
    recent: rows.slice(0, 50).map(f => ({
      id: f.id, at: f.at, place: f.place, country: f.country, language: f.language, device: f.device,
      suggested: nameOf(f.suggested), used: f.used, linked: f.linked,
      picked: f.picked ? nameOf(f.picked) : null, outcome: f.picked ? surveyFollowed(f.suggested, f.picked) : null
    }))
  }
}
