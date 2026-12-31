import { fillPhrase, phrase, type PhraseValues } from './phrases'
import { socialNetwork, socialPostProblem } from './socialNetworks'

/**
 * Campaigns: one thing a brand wants to post about, and a post for each market and network it goes to.
 * The tables are in supabase/migrations/20270223000100_campaigns.sql, the AI's part in server/services/ai/postWriter.ts.
 */

/** The networks of the first release (docs/PRODUCT_REQUIREMENTS.md, section 8), in the order shown. */
export const POST_NETWORK_IDS = ['instagram', 'facebook', 'threads', 'x'] as const
export type PostNetwork = (typeof POST_NETWORK_IDS)[number]
export const postNetworkName = (id: PostNetwork): string => socialNetwork(id).name

/** What the AI is told about each network. How long a post may be and where a link goes: socialNetworks.ts. */
export const POST_NETWORK_STYLE: Record<PostNetwork, string> = {
  instagram: 'An Instagram caption. The first line must make people stop. Short lines with line breaks. A link cannot be clicked there, so never write one.',
  facebook: 'A Facebook Page post. A clear first line, then 2 to 4 short paragraphs.',
  threads: 'A Threads post. One idea, like a person talking. It may end with a question.',
  x: 'A post on X. One or two short sentences.'
}

export const MAX_CAMPAIGN_BRIEF = 1500
/** What the owner confirms about the product of a campaign. */
export const MAX_CONFIRMED = 1000
/** Photos of the product a campaign can start with. The database has five places too (campaign_photos). */
export const MAX_CAMPAIGN_PHOTOS = 5
/** Pictures a brand can keep. */
export const MAX_BRAND_PICTURES = 200
/** Posts one press of "Write" makes at most: 10 markets on 4 networks. */
export const MAX_POSTS_AT_ONCE = 40

export interface CampaignIdea { title: string; angle: string; why: string; facts: string[] }

/**
 * What the AI wrote about the photos of a product (server/services/ai/productReader.ts). `known` holds lines of the
 * brand's own facts, word for word, with the page they come from. Everything else is what can be seen, or a suggestion:
 * it is never used as a fact.
 */
export interface ProductReport {
  what: string
  packaging: string
  /** The words printed on the product. */
  label: string
  features: string[]
  style: string
  known: { text: string; source: string | null }[]
  /** Possible selling points. `known`: one of the brand's facts proves it. */
  points: { text: string; known: boolean }[]
  audience: string
  /** What the owner should tell us, because nobody has written it down. */
  check: string[]
  /** The photos it was made from. */
  photos: string[]
}
/** Lines in a list of the report: what can be seen, and selling points. */
export const MAX_REPORT_LINES = 6

/** A corrected report. A selling point keeps its proof only while its words stay the same. */
export function correctReport(now: ProductReport, change: Pick<ProductReport, 'what' | 'packaging' | 'label' | 'features' | 'style' | 'audience'> & { points: string[] }): ProductReport {
  return { ...now, ...change, points: change.points.map(text => ({ text, known: now.points.some(p => p.known && p.text === text) })) }
}

export const PICTURE_SHAPES = [
  { id: 'square', label: phrase('Square'), ratio: '1:1' },
  { id: 'portrait', label: phrase('Tall'), ratio: '4:5' },
  { id: 'wide', label: phrase('Wide'), ratio: '16:9' }
] as const
export type PictureShape = (typeof PICTURE_SHAPES)[number]['id']
export const PICTURE_SHAPE_IDS = PICTURE_SHAPES.map(s => s.id) as [PictureShape, ...PictureShape[]]

/** A first name for a campaign, from what its owner wrote. */
export function campaignTitle(brief: string): string {
  const line = brief.trim().split(/\n|(?<=[.!?。！？])\s*/u)[0]!.trim()
  const letters = [...line]
  return letters.length <= 60 ? line : `${letters.slice(0, 59).join('').trimEnd()}…`
}

// ---------- Checking a post against the brand's rules ----------

/** What a post is checked against. `known`: everything the owner or their website said, as one text. */
export interface PostRules { neverWords: readonly string[]; keep: readonly string[]; noEmoji: boolean; known: string }
/** `stop`: the post cannot be approved like this. Otherwise it is something to look at. */
export interface PostCheck { stop: boolean; text: string }

type Say = (english: string, values?: PhraseValues) => string
const plain = (s: string) => s.normalize('NFKC').toLowerCase()
/** Letters that are written without spaces between the words. */
const NO_SPACES = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}]/u

/** Is the word in the text? A word of an alphabet only counts as a whole ("art" is not in "start"). */
export function hasWord(text: string, word: string): boolean {
  const [t, w] = [plain(text), plain(word).trim()]
  if (!w) return false
  for (let at = t.indexOf(w); at >= 0; at = t.indexOf(w, at + 1)) {
    if (NO_SPACES.test(w)) return true
    const edge = (ch: string | undefined) => !ch || !/[\p{L}\p{N}]/u.test(ch) || NO_SPACES.test(ch)
    if (edge(t[at - 1]) && edge(t[at + w.length])) return true
  }
  return false
}

/** The numbers in a text, however they are written: "1,280" and "1280" are the same. Links are left out. */
export const numbersIn = (text: string): string[] =>
  [...new Set((text.replace(/https?:\/\/\S+/g, ' ').normalize('NFKC').replace(/(\d)[,\s](?=\d{3}(?!\d))/g, '$1').match(/\d+(?:\.\d+)?/g) ?? []).map(n => String(Number(n))))]

/**
 * What is wrong with a post, as far as a rule can tell. "Things we never claim" needs a reader: the AI is told them,
 * and a person looks at every post before it goes out.
 */
export function checkPost(network: PostNetwork, text: string, rules: PostRules, say: Say = fillPhrase): PostCheck[] {
  const found: PostCheck[] = []
  const long = socialPostProblem(network, text, say)
  if (long) found.push({ stop: true, text: long })
  for (const word of rules.neverWords) if (hasWord(text, word)) found.push({ stop: true, text: say(phrase('"{word}" is on your list of words you never use.'), { word }) })
  for (const name of rules.keep) if (!text.includes(name) && hasWord(text, name)) found.push({ stop: false, text: say(phrase('Write "{name}" exactly like this, as in your rules.'), { name }) })
  const known = new Set(numbersIn(rules.known))
  // Small counts ("3 ideas", "1 candle") are ordinary language. A price, a size or a percentage is a claim.
  const strange = numbersIn(text).filter(n => !known.has(n) && (Number(n) > 10 || n.includes('.')))
  if (strange.length) found.push({ stop: false, text: say(phrase('Not in your facts or your brief: {numbers}. Is it right?'), { numbers: strange.join(', ') }) })
  if (rules.noEmoji && /\p{Extended_Pictographic}/u.test(text)) found.push({ stop: false, text: say(phrase('Your brand uses no emoji, and this post has one.')) })
  return found
}
