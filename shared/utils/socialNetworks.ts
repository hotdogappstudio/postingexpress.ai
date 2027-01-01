// The Social tab: which networks there are, what each one takes, and the small rules of a post that need no network
// and no database, so they can be tested on their own (npm run test:social). The calls themselves are in
// server/services/social/.
//
// Two kinds of network:
//   publish   we can post for the person once they connect their account (Facebook Page, Instagram, Threads,
//             LinkedIn profile, Google Business Profile, Telegram channel, X);
//   handover  the network lets no outside app post (or only after a long approval), so we write the post and the
//             person copies it, downloads the picture and posts it themselves. Where the network has a share
//             window, a button opens it with the post filled in.
import { fillPhrase, phrase, type PhraseValues } from './phrases'
import { shareLink } from './shareLinks'

type Say = (english: string, values?: PhraseValues) => string

export type PublishNetworkId = 'facebook' | 'instagram' | 'threads' | 'linkedin' | 'google_business' | 'telegram' | 'x'
export type HandoverNetworkId = 'tiktok' | 'naver_blog' | 'naver_cafe' | 'naver_band' | 'kakao_channel' | 'line' | 'xiaohongshu' | 'whatsapp' | 'pinterest'
export type SocialNetworkId = PublishNetworkId | HandoverNetworkId

export interface SocialNetwork {
  id: SocialNetworkId
  /** The network's own name, the same in every language. */
  name: string
  /** Two letters for the round badge. */
  short: string
  color: string
  mode: 'publish' | 'handover'
  /**
   * The most characters one post may have, counted the network's own way (see socialLength). For the hand-over
   * networks it is the length we keep a post under: the person pastes it by hand, and the network's own box has
   * the last word.
   */
  limit: number
  /** The length the AI is asked for, in characters. */
  aim: number
  /**
   * Where the link to the article goes. `text`: at the end of the post, where the network makes it clickable.
   * `separate`: the network has its own place for it (a button or a link box). `none`: a link in the post cannot
   * be clicked there, so none is written.
   */
  link: 'text' | 'separate' | 'none'
  /** The most hashtags a post gets. 0: the network does not use them. */
  hashtags: number
  /** `required`: the network takes no post without a picture or video. */
  picture: 'required' | 'optional' | 'none'
  /** The most posts we send to one account in 24 hours: the network's own limit where it has one, ours otherwise. */
  dailyLimit: number
  /** The network's own page to post on, for the networks with no share window. */
  home?: string
  /** What the AI is told about writing for this network. Never shown to a customer. */
  style: string
}

export const SOCIAL_NETWORKS: readonly SocialNetwork[] = [
  // Facebook takes far longer posts; one that long is not read.
  { id: 'facebook', name: 'Facebook', short: 'FB', color: '#1877f2', mode: 'publish', limit: 5000, aim: 400, link: 'text', hashtags: 3, picture: 'optional', dailyLimit: 25, style: 'A Facebook Page post: a strong first line, 2 to 4 short paragraphs, friendly, ends with a reason to read the article.' },
  // Instagram's own limits: 2,200 characters, JPEG pictures only, 100 posts a day through the API (we stop at 50).
  { id: 'instagram', name: 'Instagram', short: 'IG', color: '#e1306c', mode: 'publish', limit: 2200, aim: 600, link: 'none', hashtags: 5, picture: 'required', dailyLimit: 50, home: 'https://www.instagram.com/', style: 'An Instagram caption: the first line must stop the scroll, short lines with line breaks, a few emoji. A link cannot be clicked there: end by telling readers the link is in the profile.' },
  // Threads: 500 characters (an emoji counts as its bytes), one topic tag, 250 posts a day.
  { id: 'threads', name: 'Threads', short: 'TH', color: '#111827', mode: 'publish', limit: 500, aim: 280, link: 'text', hashtags: 1, picture: 'optional', dailyLimit: 250, style: 'A Threads post: conversational, one idea, reads like a person talking, may end with a question.' },
  { id: 'linkedin', name: 'LinkedIn', short: 'in', color: '#0a66c2', mode: 'publish', limit: 3000, aim: 700, link: 'text', hashtags: 3, picture: 'optional', dailyLimit: 20, style: 'A LinkedIn post by the business owner: a hook in the first line, then 3 to 5 short paragraphs with one practical insight from the article, professional but human.' },
  { id: 'google_business', name: 'Google Business Profile', short: 'G', color: '#34a853', mode: 'publish', limit: 1500, aim: 500, link: 'separate', hashtags: 0, picture: 'optional', dailyLimit: 10, home: 'https://business.google.com/', style: 'A Google Business Profile update shown on Google Search and Maps: plain and useful for a local customer, no hashtags, no emoji. Do not write the link: a "Learn more" button carries it.' },
  { id: 'telegram', name: 'Telegram', short: 'TG', color: '#229ed9', mode: 'publish', limit: 4096, aim: 500, link: 'text', hashtags: 3, picture: 'optional', dailyLimit: 50, style: 'A Telegram channel post: a short headline line, then 2 or 3 short paragraphs.' },
  // X counts a link as 23 characters and most Asian characters as 2 (see socialLength).
  { id: 'x', name: 'X', short: 'X', color: '#000000', mode: 'publish', limit: 280, aim: 200, link: 'text', hashtags: 2, picture: 'none', dailyLimit: 50, style: 'A post on X: one sharp sentence or two, no filler. Keep it well under the limit: the link is added after it.' },
  { id: 'tiktok', name: 'TikTok', short: 'TT', color: '#111111', mode: 'handover', limit: 2200, aim: 300, link: 'none', hashtags: 5, picture: 'required', dailyLimit: 0, home: 'https://www.tiktok.com/tiktokstudio/upload', style: 'A TikTok caption for a photo or short video about the article: a hook, one or two lines, casual.' },
  { id: 'naver_blog', name: 'Naver Blog', short: 'N', color: '#03c75a', mode: 'handover', limit: 5000, aim: 900, link: 'text', hashtags: 10, picture: 'optional', dailyLimit: 0, style: 'A Naver Blog post that retells the article\'s main points in the blog\'s friendly, detailed style: a title line first, then short paragraphs with the key facts.' },
  { id: 'naver_cafe', name: 'Naver Cafe', short: 'NC', color: '#03c75a', mode: 'handover', limit: 3000, aim: 500, link: 'text', hashtags: 5, picture: 'optional', dailyLimit: 0, style: 'A Naver Cafe post for a community: helpful first, written as a member sharing a tip, never as an advert.' },
  { id: 'naver_band', name: 'BAND', short: 'B', color: '#00c73c', mode: 'handover', limit: 3000, aim: 400, link: 'text', hashtags: 5, picture: 'optional', dailyLimit: 0, style: 'A BAND post to members of a group: warm, direct, a few short paragraphs.' },
  { id: 'kakao_channel', name: 'KakaoTalk Channel', short: 'K', color: '#3c1e1e', mode: 'handover', limit: 1000, aim: 300, link: 'text', hashtags: 0, picture: 'optional', dailyLimit: 0, home: 'https://center-pf.kakao.com/', style: 'A KakaoTalk Channel post to followers: short, polite, one clear message.' },
  { id: 'line', name: 'LINE', short: 'L', color: '#06c755', mode: 'handover', limit: 5000, aim: 300, link: 'text', hashtags: 0, picture: 'optional', dailyLimit: 0, style: 'A LINE message to friends of the shop\'s official account: short, polite, friendly, one clear message.' },
  { id: 'xiaohongshu', name: 'Xiaohongshu', short: '小', color: '#ff2442', mode: 'handover', limit: 1000, aim: 500, link: 'none', hashtags: 8, picture: 'required', dailyLimit: 0, home: 'https://creator.xiaohongshu.com/publish/publish', style: 'A Xiaohongshu (RED) note: the first line is a title of at most 20 characters, then a personal, practical note with short lines and emoji as bullet points. No link: links are not allowed there.' },
  { id: 'whatsapp', name: 'WhatsApp', short: 'WA', color: '#25d366', mode: 'handover', limit: 4096, aim: 300, link: 'text', hashtags: 0, picture: 'optional', dailyLimit: 0, style: 'A WhatsApp message for a channel or a status: short and personal, one clear message.' },
  { id: 'pinterest', name: 'Pinterest', short: 'P', color: '#e60023', mode: 'handover', limit: 800, aim: 300, link: 'separate', hashtags: 5, picture: 'required', dailyLimit: 0, style: 'A Pinterest pin description: says what the reader will learn, with the words people search for.' }
]

export const SOCIAL_NETWORK_IDS = SOCIAL_NETWORKS.map(n => n.id)
export const PUBLISH_NETWORK_IDS = SOCIAL_NETWORKS.filter(n => n.mode === 'publish').map(n => n.id) as PublishNetworkId[]
export const isSocialNetworkId = (v: unknown): v is SocialNetworkId => typeof v === 'string' && (SOCIAL_NETWORK_IDS as string[]).includes(v)
export const isPublishNetworkId = (v: unknown): v is PublishNetworkId => typeof v === 'string' && (PUBLISH_NETWORK_IDS as string[]).includes(v)
export const socialNetwork = (id: SocialNetworkId): SocialNetwork => SOCIAL_NETWORKS.find(n => n.id === id)!
/** The most networks one "Turn into social posts" writes for: every one of them. */
export const MAX_POST_NETWORKS = SOCIAL_NETWORKS.length

/**
 * Whether the Social tab is open to customers. Until it is, its menu entry says "Coming soon" and the server answers
 * only the testing accounts (NUXT_UNLIMITED_EMAILS), the accounts the owner tries new tabs on
 * (server/utils/earlyTabs.ts) and a developer's own machine, so it can be tried first.
 * Switch it on once a few of the networks below are confirmed.
 */
export const SOCIAL_TAB_LIVE: boolean = false
export const socialTabReady = (): boolean => SOCIAL_TAB_LIVE || !!import.meta.dev

/**
 * Which networks customers can connect and publish to. A network is switched on here only after one real post has
 * gone out through it (and, for Facebook, Instagram and Threads, after Meta approved our app). Until then it works
 * like a hand-over network for customers: the post is written, and the person posts it themselves.
 * The testing accounts and a developer's own machine can connect every one of them (see socialPublishAllowed in
 * server/services/social/accounts.service.ts).
 * Google Business Profile also needs BUSINESS_PROFILE_LIVE (shared/utils/localProfile.ts): Google has to approve our
 * app before it may post at all.
 */
export const SOCIAL_NETWORK_LIVE: Record<PublishNetworkId, boolean> = {
  facebook: false, instagram: false, threads: false, linkedin: false, google_business: false, telegram: false, x: false
}
export const socialNetworkReady = (id: PublishNetworkId): boolean => SOCIAL_NETWORK_LIVE[id] || !!import.meta.dev

/**
 * Networks of the first release, which few customers have posted through yet: once a network can be connected, its
 * row in the Social tab's "Accounts" says "Beta". Built like BLOG_PLATFORM_BETA (shared/utils/blogPlatforms.ts).
 * A network that is switched on later is added here in the same change. Take one out of the list only when the
 * owner says it has proven itself (see .cursor/rules/beta-before-new.mdc).
 */
export const SOCIAL_NETWORK_BETA: PublishNetworkId[] = ['facebook', 'instagram', 'threads']

// ---------- What X charges ----------
// X has no free posting: each post made through its API is paid for from credit bought in advance (December 2026).
/** One post on X with a link in it, in USD. */
export const X_POST_WITH_LINK_USD = 0.2
/** One post on X without a link, in USD. */
export const X_POST_USD = 0.015

const LINK = /https?:\/\/[^\s<>"']+/g
export const hasLink = (text: string): boolean => text.search(LINK) >= 0
/** What X charges for this post. */
export const xPostCostUsd = (text: string): number => hasLink(text) ? X_POST_WITH_LINK_USD : X_POST_USD

// ---------- How long a post is ----------

/** X counts these as one character and everything else (Chinese, Japanese, Korean, emoji) as two. */
const xLight = (code: number) =>
  code <= 0x10ff || (code >= 0x2000 && code <= 0x200d) || (code >= 0x2010 && code <= 0x201f) || (code >= 0x2032 && code <= 0x2037)

/**
 * How long a post is, the way its network counts:
 * - X: a link is always 23, Latin letters 1, most other scripts and emoji 2.
 * - Threads: an emoji counts as its bytes (4).
 * - The others: the characters a reader sees (an emoji is one or two).
 * Where a network's own count is finer than ours, ours is never the smaller one, so a post we call short enough is.
 */
export function socialLength(id: SocialNetworkId, text: string): number {
  if (id === 'x') {
    let n = 0
    const plain = text.replace(LINK, () => { n += 23; return '' })
    for (const ch of plain) n += xLight(ch.codePointAt(0)!) ? 1 : 2
    return n
  }
  let n = 0
  for (const ch of text) n += id === 'threads' && ch.codePointAt(0)! > 0xffff ? 4 : 1
  return n
}

/**
 * Cuts a text to at most `max` (counted with socialLength), at the end of a word where there is one near, and ends
 * it with "…". A text that fits comes back as it is.
 */
export function trimToLength(id: SocialNetworkId, text: string, max: number): string {
  const clean = text.trim()
  if (socialLength(id, clean) <= max) return clean
  if (max < 2) return ''
  let kept = ''
  for (const ch of clean) {
    if (socialLength(id, `${kept}${ch}…`) > max) break
    kept += ch
  }
  // Back to the last space, unless that throws away more than a third (Chinese and Japanese have no spaces).
  const space = kept.search(/\s\S*$/)
  if (space > kept.length * 2 / 3) kept = kept.slice(0, space)
  kept = kept.replace(/[\s,;:、，；：\-–—]+$/u, '')
  return kept ? `${kept}…` : ''
}

// ---------- Putting a post together ----------

/**
 * Hashtags as the networks take them: no "#", no spaces or signs, none twice, none that is only a number, and no
 * more than `max`.
 */
export function cleanHashtags(tags: readonly string[], max: number): string[] {
  const seen = new Set<string>()
  const out: string[] = []
  for (const raw of tags) {
    if (out.length >= max) break
    const tag = String(raw ?? '').replace(/[^\p{L}\p{N}\p{M}_]/gu, '').slice(0, 50)
    if (!tag || /^\d+$/.test(tag) || seen.has(tag.toLowerCase())) continue
    seen.add(tag.toLowerCase())
    out.push(tag)
  }
  return out
}

/** The most hashtags of their own a person can add to one set of posts. */
export const MAX_OWN_HASHTAGS = 10

/**
 * The hashtags a person typed into one box, with or without "#", with spaces or commas between them
 * ("#bloomcoffee, #hongkong" or "bloomcoffee hongkong"), cleaned like the AI's. A space starts a new hashtag.
 */
export const ownHashtags = (typed: string): string[] => cleanHashtags(String(typed ?? '').split(/[\s,，、;；#＃]+/u), MAX_OWN_HASHTAGS)

/**
 * The networks whose number of hashtags is their own rule: Threads makes one topic of a post, and Instagram refuses
 * a post with more than five (since December 2025). For every other network the number is one we chose.
 */
const HASHTAG_RULE_IS_THEIRS: readonly SocialNetworkId[] = ['threads', 'instagram']

/**
 * The reminder shown with a post that has not gone out yet: how many hashtags this network gets and whose rule that
 * is, so a person who typed more hashtags of their own than they see in the post knows why.
 */
export function socialHashtagNote(id: SocialNetworkId, say: Say = fillPhrase): string {
  const n = socialNetwork(id)
  if (!n.hashtags) return say(phrase('Hashtags are not used on {network}, so none are added.'), { network: n.name })
  if (n.hashtags === 1) return say(phrase('{network} allows only one hashtag per post. If you typed your own, the first one is used.'), { network: n.name })
  if (HASHTAG_RULE_IS_THEIRS.includes(id)) return say(phrase('{network} allows up to {count} hashtags per post. Yours go in first, then the ones we choose.'), { network: n.name, count: n.hashtags })
  return say(phrase('We keep posts on {network} to {count} hashtags, because a few work better there than many. Yours go in first. To add more, press Edit.'), { network: n.name, count: n.hashtags })
}

/** The body as the AI wrote it, without the things we place ourselves: links, and hashtags at its end. */
const bodyOnly = (text: string) => text.replace(LINK, '').replace(/(\s*#[\p{L}\p{N}\p{M}_]+)+\s*$/u, '')
  .replace(/[ \t]+$/gm, '').replace(/\n{3,}/g, '\n\n').trim()

/**
 * One finished post: the body, then the link (where the network makes it clickable), then the hashtags (as many as
 * the network takes). When it is too long for the network, only the body is cut: the link and the hashtags stay whole.
 */
export function composeSocialPost(id: SocialNetworkId, parts: { text: string; hashtags?: readonly string[]; link?: string | null }): string {
  const n = socialNetwork(id)
  const tags = cleanHashtags(parts.hashtags ?? [], n.hashtags).map(t => `#${t}`).join(' ')
  const link = n.link === 'text' && parts.link ? parts.link.trim() : ''
  const tail = [link, tags].filter(Boolean).join('\n\n')
  const room = n.limit - (tail ? socialLength(id, `\n\n${tail}`) : 0)
  const body = trimToLength(id, bodyOnly(parts.text), room)
  return [body, tail].filter(Boolean).join('\n\n')
}

/**
 * The same post with other hashtags: those at its end are replaced, and every other word stays. Hashtags that do not
 * fit any more are left out, the last ones first.
 */
export function replaceHashtags(id: SocialNetworkId, text: string, tags: readonly string[]): string {
  const n = socialNetwork(id)
  const body = text.replace(/(\s*[#＃][\p{L}\p{N}\p{M}_]+)+\s*$/u, '').trimEnd()
  const list = cleanHashtags(tags, n.hashtags).map(t => `#${t}`)
  const post = () => [body, list.join(' ')].filter(Boolean).join('\n\n')
  while (list.length && socialLength(id, post()) > n.limit) list.pop()
  return post()
}

/** Why a post cannot be saved or sent as it is, in words for the person. Empty when it is fine. */
export function socialPostProblem(id: SocialNetworkId, text: string, say: Say = fillPhrase): string {
  const n = socialNetwork(id)
  if (!text.trim()) return say(phrase('Write something first: the post is empty.'))
  const over = socialLength(id, text.trim()) - n.limit
  if (over <= 0) return ''
  return over === 1
    ? say(phrase('This post is {over} character too long for {network}. Shorten it a little.'), { over, network: n.name })
    : say(phrase('This post is {over} characters too long for {network}. Shorten it a little.'), { over, network: n.name })
}

// ---------- What the AI is asked ----------

/** What the posts are written from. `text` is the article as plain text. */
export interface SocialBrief {
  business: string
  /** The brand voice from the website's brief, in the owner's words. May be empty. */
  voice: string
  /** The language the posts are written in: the article's own. */
  language: string
  title: string
  summary: string
  text: string
  networks: readonly SocialNetworkId[]
}

/** The most of the article the AI is given. The start of an article says what it is about; the rest only costs. */
export const SOCIAL_ARTICLE_CHARS = 6000
/** Kept free in each post for the link we add after the AI's words. */
const LINK_ROOM = 80

/**
 * The request for one set of posts: one AI call writes a post for every network asked for. The AI writes words and
 * hashtags only; the link and the place of the hashtags are ours (see composeSocialPost).
 */
export function socialPrompt(b: SocialBrief): { system: string; prompt: string } {
  const system = `You write social media posts for a small business in Asia, from an article the business published on its own website.
Each post is written for one network and follows that network's habits, so the posts differ in length, tone and shape: never the same text twice.
Write the way the business talks, for real customers, in plain words. Open with what is in it for the reader, not with the business's name.
Never invent facts: no prices, dates, offers, awards or numbers that are not in the article.
Write no link and no web address: the link is added after your text. Write no hashtags inside the text: they go in their own list.`
  const lines = b.networks.map((id) => {
    const n = socialNetwork(id)
    const most = n.limit - (n.link === 'text' ? LINK_ROOM : 0) - n.hashtags * 15
    const tags = n.hashtags ? `Up to ${n.hashtags} hashtag${n.hashtags === 1 ? '' : 's'}.` : 'No hashtags.'
    return `- ${id} (${n.name}): about ${Math.min(n.aim, most)} characters, never more than ${most}. ${tags} ${n.style}`
  })
  const prompt = `Business: ${b.business}
Brand voice: ${b.voice.trim() || 'Friendly, clear and helpful.'}
Write every post in ${b.language}.

The article
Title: ${b.title}
Summary: ${b.summary}
Text: ${b.text.slice(0, SOCIAL_ARTICLE_CHARS)}

Write one post for each of these networks:
${lines.join('\n')}

Answer with "posts": exactly one entry for each network above, in the same order. "network" is the id at the start of its line. "text" is the post. "hashtags" is a list of single words without "#", in the language of the post, and an empty list for a network that takes none.`
  return { system, prompt }
}

/**
 * The AI's answer as finished posts: one for each network that was asked for, in that order, with the link and the
 * hashtags in place and cut to the network's length. A network the AI left out or left empty gets no post, and
 * anything it added that was not asked for is dropped.
 * `own` are the person's own hashtags: they go first in every post, then the AI's, as many as the network takes.
 * So on a network that takes fewer hashtags than there are, the person's are the ones kept.
 */
export function socialPostsFrom(written: readonly { network: string; text: string; hashtags?: readonly string[] }[], networks: readonly SocialNetworkId[], link: string | null, own: readonly string[] = []): { network: SocialNetworkId; text: string }[] {
  const posts: { network: SocialNetworkId; text: string }[] = []
  for (const id of networks) {
    const w = written.find(p => p.network.trim().toLowerCase() === id)
    if (!w?.text.trim()) continue
    const text = composeSocialPost(id, { text: w.text, hashtags: [...own, ...(w.hashtags ?? [])], link })
    if (text && !socialPostProblem(id, text)) posts.push({ network: id, text })
  }
  return posts
}

// ---------- Handing a post over ----------

const withoutLink = (text: string, link: string) => (link ? text.split(link).join('') : text).replace(/\n{3,}/g, '\n\n').trim()
const firstLine = (text: string) => text.split('\n').find(l => l.trim())?.trim().slice(0, 100) ?? ''

/**
 * The address that opens the network's own share window with as much of the post filled in as the network allows.
 * Null when it has none: the person then copies the text and opens the network themselves (see `home`).
 * Some windows only take the link (Facebook, LinkedIn, LINE), so the page always copies the text first.
 */
export function socialShareUrl(id: SocialNetworkId, post: { text: string; link?: string | null; image?: string | null }): string | null {
  const link = post.link?.trim() ?? ''
  const text = withoutLink(post.text, link)
  const page = { url: link, title: text }
  switch (id) {
    case 'facebook': return link ? shareLink('facebook', page) : null
    case 'linkedin': return link ? shareLink('linkedin', page) : null
    case 'line': return link ? shareLink('line', page) : null
    case 'x': return link ? shareLink('x', page) : `https://x.com/intent/post?text=${encodeURIComponent(text)}`
    case 'whatsapp': return shareLink('whatsapp', page)?.replace(/%20$/, '') ?? null
    case 'naver_blog':
    case 'naver_cafe': return link ? shareLink('naver', { url: link, title: firstLine(text) }) : null
    case 'naver_band': return `https://band.us/plugin/share?body=${encodeURIComponent(post.text)}`
    case 'telegram': return link
      ? `https://t.me/share/url?url=${encodeURIComponent(link)}&text=${encodeURIComponent(text)}`
      : `https://t.me/share/url?text=${encodeURIComponent(text)}`
    case 'threads': return `https://www.threads.com/intent/post?text=${encodeURIComponent(post.text)}`
    case 'pinterest': return link && post.image
      ? `https://www.pinterest.com/pin/create/button/?url=${encodeURIComponent(link)}&media=${encodeURIComponent(post.image)}&description=${encodeURIComponent(text)}`
      : null
    default: return null
  }
}

// ---------- Telegram ----------

/**
 * A Telegram channel as the bot is told it, from whatever was typed: "@mychannel", "mychannel", "t.me/mychannel" or
 * the whole https address give "@mychannel"; a private channel's number ("-1001234567890") stays a number.
 * Returns '' when it is neither. An invite link (t.me/+abc) names no channel, so it is refused.
 */
export function cleanTelegramChannel(input: string): string {
  const text = input.trim()
  if (/^-100\d{5,20}$/.test(text)) return text
  const name = text.replace(/^https?:\/\//i, '').replace(/^(t\.me|telegram\.me)\//i, '').replace(/^@/, '').replace(/[/?#].*$/, '')
  return /^[a-zA-Z][a-zA-Z0-9_]{3,31}$/.test(name) ? `@${name}` : ''
}

/** Where a post in a Telegram channel is: by the channel's name when it has one, by its number otherwise. */
export const telegramPostUrl = (chatId: string, username: string | null | undefined, messageId: number): string =>
  username ? `https://t.me/${username.replace(/^@/, '')}/${messageId}` : `https://t.me/c/${chatId.replace(/^-100/, '')}/${messageId}`

// ---------- LinkedIn ----------

/**
 * A post as LinkedIn's API wants it written: the signs it reads as commands are written with a backslash in front,
 * or LinkedIn cuts the post off at the first bracket. "#" is left alone, so hashtags still work.
 */
export const linkedinText = (text: string): string => text.replace(/[\\|{}@[\]()<>*_~]/g, ch => `\\${ch}`)

// ---------- Scheduling ----------

/** A post can be scheduled from this many minutes ahead (the job that sends them runs every 5 minutes)... */
export const SCHEDULE_MIN_MINUTES = 5
/** ...to this many days ahead. */
export const SCHEDULE_MAX_DAYS = 60

/** Why a time cannot be scheduled, in words for the person. Empty when it is fine. `at` and `now` are in milliseconds. */
export function scheduleProblem(at: number, now: number, say: Say = fillPhrase): string {
  if (!Number.isFinite(at)) return say(phrase('Choose a day and a time.'))
  if (at < now + SCHEDULE_MIN_MINUTES * 60_000) return say(phrase('Choose a time at least {minutes} minutes from now.'), { minutes: SCHEDULE_MIN_MINUTES })
  if (at > now + SCHEDULE_MAX_DAYS * 86400_000) return say(phrase('Choose a time within the next {days} days.'), { days: SCHEDULE_MAX_DAYS })
  return ''
}

/**
 * When Autopilot's posts for one article go out: the first an hour after the article is published, the next ones
 * 45 minutes apart, so a follower of several accounts does not get them all in the same minute.
 */
export const autopilotPostTime = (publishedAt: number, index: number): number => publishedAt + 60 * 60_000 + index * 45 * 60_000
