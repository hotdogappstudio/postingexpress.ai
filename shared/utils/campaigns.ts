import { fillPhrase, phrase, type PhraseValues } from './phrases'
import type { MarketCountry } from './brandMarkets'
import { socialNetwork, socialPostProblem } from './socialNetworks'

/**
 * Campaigns: one thing a brand wants to post about, and a post for each market and network it goes to.
 * The tables are in supabase/migrations/20270223000100_campaigns.sql, the AI's part in server/services/ai/postWriter.ts.
 */

/** The networks a campaign can write for, in the order shown. The same list is in the database (20270301000100_linkedin_pinterest.sql). */
export const POST_NETWORK_IDS = ['instagram', 'facebook', 'threads', 'x', 'linkedin', 'pinterest'] as const
export type PostNetwork = (typeof POST_NETWORK_IDS)[number]
/** Chosen in a new campaign: the networks of the first release. The others cost posts too, so a person adds them. */
export const FIRST_POST_NETWORKS: readonly PostNetwork[] = ['instagram', 'facebook', 'threads', 'x']
export const postNetworkName = (id: PostNetwork): string => socialNetwork(id).name
/** Instagram and Pinterest take no post without a picture. */
export const needsPicture = (id: PostNetwork): boolean => socialNetwork(id).picture === 'required'

/** What the AI is told about each network. How long a post may be and where a link goes: socialNetworks.ts. */
export const POST_NETWORK_STYLE: Record<PostNetwork, string> = {
  instagram: 'An Instagram caption. The first line must make people stop. Short lines with line breaks. A link cannot be clicked there, so never write one.',
  facebook: 'A Facebook Page post. A clear first line, then 2 to 4 short paragraphs.',
  threads: 'A Threads post. One idea, like a person talking. It may end with a question.',
  x: 'A post on X. One or two short sentences.',
  linkedin: 'A LinkedIn post of the business. A clear first line, then 3 to 5 short paragraphs around one useful point for people at work. Professional but human, without boasting.',
  pinterest: 'A Pinterest pin. The first line is its title: at most 90 characters, with the words people search for. Then an empty line, then 2 or 3 plain sentences that describe it, again with the words people search for.'
}

/** The most characters the title of a pin may have (help.pinterest.com, January 2027). */
export const MAX_PIN_TITLE = 100
/** A pin has a box for its title and one for its text. The title is the first line, when more lines follow. */
export function pinParts(text: string): { title: string; body: string } {
  const [first, ...rest] = text.trim().split('\n')
  const body = rest.join('\n').trim()
  return body ? { title: first!.trim(), body } : { title: '', body: first! }
}

export const MAX_CAMPAIGN_BRIEF = 1500
/** What the owner confirms about the product of a campaign. */
export const MAX_CONFIRMED = 1000
/** Photos of the product a campaign can start with. The database has five places too (campaign_photos). */
export const MAX_CAMPAIGN_PHOTOS = 5
/** Pictures a brand can keep. */
export const MAX_BRAND_PICTURES = 200
/** Posts one press of "Write" makes at most, such as 10 markets on 4 networks. */
export const MAX_POSTS_AT_ONCE = 40

/** Templates an account can keep. */
export const MAX_CAMPAIGN_TEMPLATES = 50
/** The doubt of a post that was copied from a template: "Approve all" leaves it out until a person has read it. */
export const COPIED_POST = phrase('This post was copied from a template. Check that everything in it is still right.')
/** What the reader is told about the doubt of a post. The AI writes its own in English. */
export const doubtText = (doubt: string, say: Say = fillPhrase): string => (doubt === COPIED_POST ? say(COPIED_POST) : say(phrase('The AI asks you to check: {text}'), { text: doubt }))

/** One press to have a post written another way. `ai`: what the AI is asked. */
export const POST_TONES = [
  { id: 'friendlier', label: phrase('Friendlier'), ai: 'Warmer and friendlier, like talking to a regular customer.' },
  { id: 'professional', label: phrase('More professional'), ai: 'More professional and matter-of-fact, without becoming stiff.' },
  { id: 'playful', label: phrase('More playful'), ai: 'More playful and light. No joke at anybody\'s expense.' },
  { id: 'shorter', label: phrase('Shorter'), ai: 'Clearly shorter: about half as long, with the most important thing kept.' },
  { id: 'longer', label: phrase('More detail'), ai: 'With more detail, taken only from FACTS and BRIEF. When there is no more to say, keep the length.' }
] as const
/** `hashtags`: only the hashtags are new, the text stays word for word. */
export type PostTweak = (typeof POST_TONES)[number]['id'] | 'hashtags'
export const POST_TWEAK_IDS: [PostTweak, ...PostTweak[]] = ['hashtags', ...POST_TONES.map(t => t.id)]

/** The shape a new picture for a network starts with. The person can choose another. */
export const NETWORK_SHAPE: Record<PostNetwork, PictureShape> = { instagram: 'portrait', facebook: 'square', threads: 'portrait', x: 'wide', linkedin: 'square', pinterest: 'pin' }
/** The picture the posts of a network go out with: its own, or the campaign's. */
export const pictureFor = <T>(campaign: { picture: T | null; networkPictures: Partial<Record<PostNetwork, T>> }, network: PostNetwork): T | null => campaign.networkPictures[network] ?? campaign.picture

/** The four kinds of campaign, one idea for each. `ai`: what the AI is told about it. */
export const CAMPAIGN_TYPES = [
  { id: 'introduction', label: phrase('Product introduction'), about: phrase('What the product is, and why people may like it.'),
    ai: 'Introduce the product: what it is, what anyone can see of it, and why people may like it, from the FACTS.' },
  { id: 'educational', label: phrase('Educational'), about: phrase('Teaches one useful thing about this kind of product.'),
    ai: 'Teach one useful thing about this kind of product, such as how to choose, use or look after it. Start from the FACTS. Here, and only here, common knowledge about this kind of product or ingredient in general is allowed, without numbers and as "commonly used for", never as a promise and never as something this very product does or contains.' },
  { id: 'lifestyle', label: phrase('Lifestyle'), about: phrase('Shows the product in a moment of everyday life.'),
    ai: 'Show how the product fits into a moment of an ordinary day. It is a scene, not a claim. No customer, quote or story that is told as if it really happened.' },
  { id: 'promotional', label: phrase('Promotional'), about: phrase('Presents an offer that you have confirmed.'),
    ai: 'Present the OFFER exactly as the owner confirmed it. Add no discount, price, gift, condition, deadline or shortage that is not in it.' }
] as const
export type CampaignType = (typeof CAMPAIGN_TYPES)[number]['id']
export const CAMPAIGN_TYPE_IDS = CAMPAIGN_TYPES.map(t => t.id) as [CampaignType, ...CampaignType[]]

// ---------- The offer of a promotional campaign ----------

export const MAX_OFFER = 300
/** Hours ahead of UTC. None of these countries changes its clocks. Indonesia: Jakarta. */
const CLOCK: Record<MarketCountry, number> = { HK: 8, TW: 8, CN: 8, JP: 9, KR: 9, SG: 8, MY: 8, TH: 7, VN: 7, ID: 7, PH: 8 }
/** Is the last day of an offer ('2027-01-15') over at that moment, in that country? An offer without one never ends. */
export const offerOver = (ends: string | null, country: MarketCountry, at: number): boolean =>
  !!ends && at >= Date.parse(`${ends}T00:00:00Z`) + (24 - CLOCK[country]) * 3600_000

/** What is wrong with a promotional post because of its offer. Such a post cannot be approved. */
export function offerChecks(post: { promotes: boolean; country: MarketCountry; plannedAt: string | null }, offer: { ends: string | null } | null, now: number, say: Say = fillPhrase): PostCheck[] {
  if (!post.promotes) return []
  if (!offer) return [{ stop: true, text: say(phrase('This post is about an offer that is not confirmed any more.')) }]
  if (offerOver(offer.ends, post.country, now)) return [{ stop: true, text: say(phrase('The offer in this post has ended.')) }]
  if (post.plannedAt && offerOver(offer.ends, post.country, Date.parse(post.plannedAt))) return [{ stop: true, text: say(phrase('This post is planned for after the last day of the offer.')) }]
  return []
}

/** `type` is missing in ideas from before the four kinds (1 January 2027). */
export interface CampaignIdea { type?: CampaignType; title: string; angle: string; why: string; facts: string[] }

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
  // What Pinterest asks for. Instagram would cut it.
  { id: 'pin', label: phrase('Extra tall'), ratio: '2:3' },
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
  if (network === 'pinterest' && [...pinParts(text).title].length > MAX_PIN_TITLE) found.push({ stop: true, text: say(phrase('The first line is the title of the pin. It may have {limit} characters: shorten it a little.'), { limit: MAX_PIN_TITLE }) })
  for (const word of rules.neverWords) if (hasWord(text, word)) found.push({ stop: true, text: say(phrase('"{word}" is on your list of words you never use.'), { word }) })
  for (const name of rules.keep) if (!text.includes(name) && hasWord(text, name)) found.push({ stop: false, text: say(phrase('Write "{name}" exactly like this, as in your rules.'), { name }) })
  const known = new Set(numbersIn(rules.known))
  // Small counts ("3 ideas", "1 candle") are ordinary language. A price, a size or a percentage is a claim.
  const strange = numbersIn(text).filter(n => !known.has(n) && (Number(n) > 10 || n.includes('.')))
  if (strange.length) found.push({ stop: false, text: say(phrase('Not in your facts or your brief: {numbers}. Is it right?'), { numbers: strange.join(', ') }) })
  if (rules.noEmoji && /\p{Extended_Pictographic}/u.test(text)) found.push({ stop: false, text: say(phrase('Your brand uses no emoji, and this post has one.')) })
  return found
}
