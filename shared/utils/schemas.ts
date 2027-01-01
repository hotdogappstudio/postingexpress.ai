import { z } from 'zod'
import { isDay } from './adminRange'
import { ARTICLE_INTERVAL } from './articleShare'
import { cleanCafe24Mall, cleanShopifyStore } from './blogPlatforms'
import { MAX_SUGGESTIONS_AT_ONCE } from './brandAi'
import { BRAND_EMOJI_IDS, BRAND_FACT_KINDS, BRAND_RULE_KINDS, BRAND_TONE_IDS, MAX_BRAND_SAMPLES, MAX_BRAND_TONES } from './brandBrain'
import { MARKET_FORMALITY_IDS, MARKET_LANGUAGES, marketFits, type MarketCountry, type MarketLanguage } from './brandMarkets'
import { CAMPAIGN_TYPE_IDS, MAX_CAMPAIGN_BRIEF, MAX_CONFIRMED, MAX_OFFER, MAX_REPORT_LINES, PICTURE_SHAPE_IDS, POST_NETWORK_IDS, POST_TWEAK_IDS } from './campaigns'
import { cleanCountry, isCountry } from './countries'
import { normalizeCode } from './discounts'
import { cleanDomain } from './domain'
import { GUIDE_PLATFORM_IDS } from './fixPack'
import { localReplyFits } from './localProfile'
import { ALL_PERMISSIONS, MEMBER_ROLES, type MemberRoleId, type Permission } from './permissions'
import { filledPhrase } from './phrases'
import { MAX_CALENDAR_DAYS, MAX_POSTS_PLANNED } from './postPlan'
import { ACTION_LIMITS, CREDIT_KINDS, creditPackSizes, MAX_PLAN_ARTICLES, PLANS, type PlanId } from './plans'
import { SCAN_ROUTINE_IDS } from './scanRoutine'
import { cleanCompetitors, MAX_COMPETITORS, SCAN_ENGINE_IDS } from './scanSurvey'
import { MAX_OWN_HASHTAGS, MAX_POST_NETWORKS, PUBLISH_NETWORK_IDS, SOCIAL_NETWORK_IDS } from './socialNetworks'
import { supportTopicIds } from './supportTopics'
import { TRAFFIC_HISTORY_DAYS } from './trafficPeriod'

const email = z.string().trim().toLowerCase().pipe(z.email({ error: 'Please enter a valid email address.' }))

/** Rule for choosing a new password (sign up, join, reset, change). Logging in only checks the length, so older passwords still work. */
const newPassword = z.string()
  .min(8, { error: 'Please use at least 8 characters for your password.' })
  .max(128)
  .regex(/[A-Za-z]/, { error: 'Your password needs at least one letter.' })
  .regex(/\d/, { error: 'Your password needs at least one number.' })

export const loginSchema = z.object({
  email,
  password: z.string().min(8, { error: 'Your password is at least 8 characters long.' }).max(128),
  remember: z.boolean().default(true)
})

/** `next` is the page to open once the email is confirmed. The server only accepts our own /app and /scan pages. */
export const signupSchema = z.object({
  email,
  password: newPassword,
  next: z.string().max(1000).optional()
})
/** What the link in the "confirm your email" message carries, plus the password chosen by the person who opened it. */
export const verifyEmailSchema = z.object({
  tokenHash: z.string().trim().min(10, { error: 'This confirmation link is not valid. Please log in to get a new one.' }).max(200),
  password: newPassword,
  next: z.string().max(1000).optional()
})
/** The login refusal for a right password on an account whose email was never confirmed. The page then offers a new link. */
export const EMAIL_NOT_CONFIRMED = 'EMAIL_NOT_CONFIRMED'

const domain = z.string().transform(cleanDomain).pipe(z.string().min(1, { error: 'Please enter a website address like yourshop.com' }).max(253))

/** A brand: only its name is needed. The website is kept as its bare name, or null when the brand has none. */
export const brandSchema = z.object({
  name: z.string().trim().min(1, { error: 'Please enter a name for the brand.' }).max(80, { error: 'Please keep the brand name under 80 characters.' }),
  website: z.string().trim().max(300).default('')
    .refine(v => !v || !!cleanDomain(v), { error: 'Please enter a website address like yourshop.com' })
    .transform(v => cleanDomain(v) || null),
  description: z.string().trim().max(600, { error: 'Please keep the description under 600 characters.' }).default('')
})

// ---------- The Brand Brain (see brandBrain.ts) ----------
/** The address a fact comes from: a web page, with http(s) in front when it was typed without. Blank: none. */
const linkUrl = z.string().trim().max(500, { error: 'Please keep the link under 500 characters.' })
  .transform(v => (!v || /^[a-z][a-z0-9+.-]*:/i.test(v) ? v : `https://${v}`))
  .refine((v) => {
    if (!v) return true
    try {
      const url = new URL(v)
      return /^https?:$/.test(url.protocol) && !url.username && url.hostname.includes('.')
    } catch { return false }
  }, { error: 'Please enter a link like yourshop.com/product' })
  .transform(v => v || null)
const sourceUrl = linkUrl.default(null)

export const brandBasicsSchema = brandSchema.extend({
  audience: z.string().trim().max(600, { error: 'Please keep who buys from you under 600 characters.' }).default(''),
  difference: z.string().trim().max(600, { error: 'Please keep what makes you different under 600 characters.' }).default(''),
  howToBuy: z.string().trim().max(300, { error: 'Please keep how customers buy under 300 characters.' }).default('')
})
export const brandVoiceSchema = z.object({
  tones: z.array(z.enum(BRAND_TONE_IDS)).max(MAX_BRAND_TONES, { error: 'Please choose up to 3 words for the voice.' }).default([]).transform(v => [...new Set(v)]),
  emoji: z.enum(BRAND_EMOJI_IDS).default('few'),
  voiceNotes: z.string().trim().max(600, { error: 'Please keep the notes about the voice under 600 characters.' }).default(''),
  // An empty box is not a post.
  samples: z.array(z.string().trim().max(2000, { error: 'Please keep each sample post under 2,000 characters.' })).default([])
    .transform(v => v.filter(Boolean)).refine(v => v.length <= MAX_BRAND_SAMPLES, { error: 'Please keep it to 10 sample posts.' })
})
export const brandFactSchema = z.object({
  kind: z.enum(BRAND_FACT_KINDS),
  title: z.string().trim().min(1, { error: 'Please enter a name for the product or fact.' }).max(120, { error: 'Please keep the name under 120 characters.' }),
  details: z.string().trim().max(1000, { error: 'Please keep the details under 1,000 characters.' }).default(''),
  sourceUrl
})
export const brandRuleSchema = z.object({
  kind: z.enum(BRAND_RULE_KINDS),
  text: z.string().trim().min(1, { error: 'Please write the rule first.' }).max(200, { error: 'Please keep the rule under 200 characters.' })
})
/** A market of a brand: a country with one of its languages (see brandMarkets.ts). */
export const brandMarketSchema = z.object({
  country: z.custom<MarketCountry>(v => typeof v === 'string' && Object.hasOwn(MARKET_LANGUAGES, v), { error: 'Please choose a country and a language.' }),
  language: z.custom<MarketLanguage>(v => typeof v === 'string' && !!v, { error: 'Please choose a country and a language.' })
}).refine(m => marketFits(m.country, m.language), { error: 'Please choose a country and a language.' })
export const brandMarketStyleSchema = z.object({
  formality: z.enum(MARKET_FORMALITY_IDS).default('polite'),
  cantonese: z.boolean().default(false),
  audience: z.string().trim().max(600, { error: 'Please keep who buys from you under 600 characters.' }).default(''),
  words: z.string().trim().max(600, { error: 'Please keep the local words under 600 characters.' }).default(''),
  callToAction: z.string().trim().max(200, { error: 'Please keep the end of a post under 200 characters.' }).default(''),
  hashtags: z.string().trim().max(300, { error: 'Please keep the hashtags under 300 characters.' }).default(''),
  avoid: z.string().trim().max(600, { error: 'Please keep what we never say here under 600 characters.' }).default('')
})

/** The suggestions of the website reader the owner says yes or no to. */
export const brandSuggestionsSchema = z.object({ ids: z.array(z.uuid()).min(1, { error: 'Please choose at least one suggestion.' }).max(MAX_SUGGESTIONS_AT_ONCE) })

// ---------- Campaigns (see campaigns.ts) ----------
const campaignBrief = z.string().trim().max(MAX_CAMPAIGN_BRIEF, { error: 'Please keep what you want to say under 1,500 characters.' })
/** `photos`: photos of the product follow, so the words can be left out. */
export const campaignSchema = z.object({ brandId: z.uuid({ error: 'Please choose a brand.' }), brief: campaignBrief.default(''), link: sourceUrl, photos: z.boolean().default(false) })
  .refine(v => v.brief || v.photos, { error: 'Please add a photo, or say what you want to post about.' })
const reportText = z.string().trim().max(400, { error: 'Please keep each part of the report under 400 characters.' })
const reportLines = z.array(z.string().trim().max(200, { error: 'Please keep each line under 200 characters.' })).transform(v => [...new Set(v.filter(Boolean))])
  .refine(v => v.length <= MAX_REPORT_LINES, { error: 'Please keep it to 6 lines.' })
/** The report on the product, corrected by a person. What is known from the Brand Brain is changed there. */
const productReportSchema = z.object({ what: reportText, packaging: reportText, label: reportText, features: reportLines, style: reportText, points: reportLines, audience: reportText })
/** A change to a campaign: only what is sent is changed. */
export const campaignChangeSchema = z.object({
  title: z.string().trim().min(1, { error: 'Please enter a name for the campaign.' }).max(120, { error: 'Please keep the name under 120 characters.' }).optional(),
  brief: campaignBrief.optional(),
  link: linkUrl.optional(),
  confirmed: z.string().trim().max(MAX_CONFIRMED, { error: 'Please keep what you confirm under 1,000 characters.' }).optional(),
  product: productReportSchema.optional(),
  /** The chosen idea by its place in the list, or null for none. */
  idea: z.number().int().min(0).nullable().optional(),
  pictureId: z.uuid().nullable().optional()
}).refine(v => Object.values(v).some(x => x !== undefined), { error: 'Nothing to change.' })
/** Which idea the AI is asked for. Null: one of each kind. */
export const campaignIdeasSchema = z.object({ type: z.enum(CAMPAIGN_TYPE_IDS).nullable().default(null) })
export const saveTemplateSchema = z.object({ title: z.string().trim().min(1, { error: 'Please enter a name for the template.' }).max(120, { error: 'Please keep the name under 120 characters.' }) })
/** `posts`: the posts of the template are copied too. */
export const useTemplateSchema = z.object({ brief: campaignBrief.default(''), link: sourceUrl, posts: z.boolean().default(false) })
/** An offer counts only with the tick of the person who confirms it. */
export const campaignOfferSchema = z.object({
  text: z.string().trim().min(1, { error: 'Please write what the offer is.' }).max(MAX_OFFER, { error: 'Please keep the offer under 300 characters.' }),
  ends: z.string().trim().default('').refine(v => !v || isDay(v), { error: 'Please pick a valid date.' }).transform(v => v || null),
  confirmed: z.literal(true, { error: 'Please tick that this offer is real.' })
})
export const postText = z.string().trim().min(1, { error: 'Please write the post first.' }).max(5000, { error: 'Please keep the post under 5,000 characters.' })
export const writePostsSchema = z.object({
  markets: z.array(z.uuid()).min(1, { error: 'Please choose at least one market.' }).max(20).transform(v => [...new Set(v)]),
  networks: z.array(z.enum(POST_NETWORK_IDS)).min(1, { error: 'Please choose at least one network.' }).transform(v => POST_NETWORK_IDS.filter(n => v.includes(n)))
})
/** A post written by a person instead of the AI. */
export const ownPostSchema = z.object({ market: z.uuid({ error: 'Please choose at least one market.' }), network: z.enum(POST_NETWORK_IDS), text: postText })
export const postTextSchema = z.object({ text: postText })
export const postWishSchema = z.object({
  wish: z.string().trim().max(300, { error: 'Please keep your wish under 300 characters.' }).default(''),
  /** One of the quick buttons, or null. */
  tweak: z.enum(POST_TWEAK_IDS).nullable().default(null)
})
/** Null: the network uses the campaign's picture again. */
export const networkPictureSchema = z.object({ network: z.enum(POST_NETWORK_IDS), pictureId: z.uuid().nullable() })
export const uploadPictureSchema = z.object({ network: z.enum(POST_NETWORK_IDS).optional() })
/** An OK is for the version of a post the person has read. */
export const approvePostsSchema = z.object({ posts: z.array(z.object({ id: z.uuid(), version: z.iso.datetime({ offset: true }) })).min(1).max(MAX_POSTS_PLANNED) })
  .refine(v => new Set(v.posts.map(p => p.id)).size === v.posts.length)
export const planPostsSchema = z.object({
  posts: z.array(z.uuid()).min(1).max(MAX_POSTS_PLANNED).transform(v => [...new Set(v)]),
  at: z.iso.datetime({ offset: true, error: 'Choose a day and a time.' }).nullable()
})
export const postedSchema = z.object({ link: sourceUrl })
export const calendarSchema = z.object({ from: z.iso.datetime(), to: z.iso.datetime() })
  .refine(v => v.from < v.to && Date.parse(v.to) - Date.parse(v.from) <= MAX_CALENDAR_DAYS * 86400_000)
export const makePictureSchema = z.object({
  wish: z.string().trim().min(1, { error: 'Please say what the picture should show.' }).max(600, { error: 'Please keep what the picture shows under 600 characters.' }),
  shape: z.enum(PICTURE_SHAPE_IDS).default('square'),
  /** Keep the product of the picture and make a new place around it: the campaign's, or the one of `network`. */
  fromPicture: z.boolean().default(false),
  network: z.enum(POST_NETWORK_IDS).optional()
})

/** A country from our list, as its ISO code. */
const countryCode = z.string().transform(cleanCountry).refine(isCountry, { error: 'Please choose a country from the list.' })
const cityText = z.string().trim().max(120, { error: 'Please keep the city or area under 120 characters.' })
const serviceAreaText = z.string().trim().max(300, { error: 'Please keep where you serve customers under 300 characters.' })

/**
 * Adding a website also says where the business is and where it serves customers (see WebsiteForm.vue), so no scan
 * has to ask. The place is optional here only for websites added another way; a scan then asks for it once.
 */
export const addSiteSchema = z.object({ domain, country: countryCode.optional(), city: cityText.optional(), serviceArea: serviceAreaText.optional() })
/** Where a website's business is and where it serves customers. A blank service area means "the same place". */
export const siteLocationSchema = z.object({ country: countryCode, city: cityText.default(''), serviceArea: serviceAreaText.default('') })
export const trafficQuerySchema = z.object({ domain })
/**
 * The same with the period the Traffic & Rivals page shows (see trafficPeriod.ts): a ready-made one (`days`) or two
 * dates picked on the calendar. Without either it is the usual 28 days, which is what the other pages ask for.
 */
const periodDay = z.string().refine(isDay, { error: 'Please pick a valid date.' })
const periodFields = {
  domain,
  days: z.coerce.number().int().min(1).max(TRAFFIC_HISTORY_DAYS).optional(),
  start: periodDay.optional(),
  end: periodDay.optional()
}
const wholePeriod = (q: { start?: string; end?: string }) => !q.start === !q.end && (!q.start || q.start <= q.end!)
export const trafficPeriodQuerySchema = z.object(periodFields).refine(wholePeriod, { error: 'Please pick a start date and an end date.' })
/** The long list behind a tile of that page: search words, pages, or pages in Google's AI answers. */
export const trafficRowsQuerySchema = z.object({ ...periodFields, by: z.enum(['query', 'page', 'ai']) }).refine(wholePeriod, { error: 'Please pick a start date and an end date.' })
/** Local tab: link one of the Google account's businesses ("locations/123") to a website. */
export const businessLocationSchema = z.object({ domain, location: z.string().regex(/^locations\/[\w-]{1,100}$/, { error: 'Please choose a business from the list.' }) })
/** A Google review's id. The server only uses it after it matched one of the business's own latest reviews. */
const reviewId = z.string().min(1, { error: 'That review could not be found.' }).max(300)
export const reviewDraftSchema = z.object({ domain, reviewId })
/** The reply the owner approved. Google's limit is counted in bytes, so it is checked that way. */
export const reviewReplySchema = z.object({
  domain,
  reviewId,
  comment: z.string().trim().min(1, { error: 'Please write the reply first.' }).refine(localReplyFits, { error: 'This reply is too long for Google. Please shorten it.' })
})
/**
 * `mode: 'lite'` asks for a quick refresh; otherwise the server picks the main scan for the account's plan.
 * `engines` and `competitors` are the answers to the survey before a full scan. Left out, every assistant is asked
 * and the AI picks the rivals itself. The place (`country`, `city`, `serviceArea`) is normally saved when the website
 * is added, so it is only sent for a website that was never asked, or when the owner changes it before a scan.
 */
export const createScanSchema = z.object({
  domain,
  mode: z.enum(['main', 'lite']).default('main'),
  engines: z.array(z.enum(SCAN_ENGINE_IDS)).min(1, { error: 'Pick at least one AI assistant to check.' })
    .transform(ids => SCAN_ENGINE_IDS.filter(id => ids.includes(id))).optional(),
  competitors: z.array(z.string().max(80, { error: 'Keep each business name under 80 characters.' })).max(MAX_COMPETITORS + 4).transform(cleanCompetitors).optional(),
  /** Where the business is based. */
  location: z.string().trim().max(200).optional(),
  /** Where the business serves customers. Left out, the location is used. */
  serviceArea: z.string().trim().max(300).optional(),
  /** The country the business serves, picked from the list. Asked once per website; the server refuses a scan without one. */
  country: countryCode.optional(),
  city: cityText.optional()
})
export const updateSiteSchema = z.object({ autopilot: z.boolean().optional(), autoPublish: z.boolean().optional() })
  .refine(v => v.autopilot !== undefined || v.autoPublish !== undefined, { error: 'Nothing to change.' })
/** The tool a website is built with, chosen by a person. `null` takes the choice away, so the scan's finding is followed again. */
export const sitePlatformSchema = z.object({ platform: z.enum(GUIDE_PLATFORM_IDS).nullable() })
/** How often Autopilot starts a quick refresh for a website by itself (see scanRoutine.ts). */
export const siteRoutineSchema = z.object({ routine: z.enum(SCAN_ROUTINE_IDS, { error: 'Please choose a scan routine from the list.' }) })
/** A tick box on Plan & billing: whether a plan works on one website (see planCover.ts). Social Publish follows AI Content. */
export const siteCoverSchema = z.object({ plan: z.enum(['scan', 'content']), covered: z.boolean() })

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, { error: 'Please pick a date.' })
export const ARTICLE_TONES = ['Friendly', 'Professional', 'Playful', 'Luxury'] as const
export const articleMonthQuerySchema = z.object({ domain, month: z.string().regex(/^\d{4}-\d{2}$/, { error: 'Please pick a month.' }) })
export const createArticleSchema = z.object({
  domain,
  topic: z.string().trim().min(3, { error: 'Tell us what the article should be about.' }).max(300),
  plannedFor: day,
  language: z.string().trim().min(2).max(40),
  tone: z.enum(ARTICLE_TONES),
  writeNow: z.boolean().default(true),
  // Carried over from a suggested topic idea.
  keyword: z.string().trim().max(120).optional(),
  keywords: z.array(z.string().trim().min(1).max(120)).max(8).optional(),
  reason: z.string().trim().max(500).optional()
})
/**
 * `keywords` are the ones the owner picked in the keyword picker; the planner uses them first.
 * `from` is only read by "Plan my month": today in the person's own time zone, the first day a schedule may use.
 * ("Add to calendar" in the keyword picker has its own: keywordArticlesSchema.)
 */
export const planArticlesSchema = z.object({ domain, keywords: z.array(z.string().trim().min(1).max(120)).max(20).default([]), from: day.optional() })
const intervalError = { error: filledPhrase('Choose a number of days from {min} to {max}.', { min: ARTICLE_INTERVAL.min, max: ARTICLE_INTERVAL.max }) }
/** The days a website's planned articles go on (see ArticleSchedule). */
const articleScheduleSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('weekdays'),
    days: z.array(z.int().min(1).max(7)).min(1, { error: 'Pick at least one day of the week.' }).max(7).transform(d => [...new Set(d)].sort((a, b) => a - b))
  }),
  z.object({ type: z.literal('interval'), every: z.int(intervalError).min(ARTICLE_INTERVAL.min, intervalError).max(ARTICLE_INTERVAL.max, intervalError) }),
  z.object({ type: z.literal('daily') })
], { error: 'Please choose a schedule.' })
/**
 * How many of the plan's monthly articles one website gets, and its schedule. The server also checks that the number
 * fits next to what the account's other websites chose (see saveArticleShare).
 */
export const articleShareSchema = z.object({
  domain,
  articles: z.int({ error: 'Please enter a whole number of articles.' }).min(0, { error: 'Please enter a whole number of articles.' })
    .max(MAX_PLAN_ARTICLES, { error: filledPhrase('No plan includes more than {max} articles a month.', { max: MAX_PLAN_ARTICLES }) }),
  schedule: articleScheduleSchema
})
/**
 * "Add to calendar" in the keyword picker: one topic per keyword, on the days of `schedule`.
 * `from`: today in the person's own time zone, the first day the schedule may use.
 * `remember`: also keep `schedule` as the website's own, for "Plan my month" and Autopilot.
 */
export const keywordArticlesSchema = z.object({
  domain,
  keywords: z.array(z.string().trim().min(1).max(120)).min(1, { error: 'Pick at least one keyword.' }).max(10, { error: 'Add up to 10 keywords at a time.' }),
  schedule: articleScheduleSchema,
  from: day.optional(),
  remember: z.boolean().default(false)
})
/** What the "Add to calendar" step needs to show its dates: the website, and today in the person's own time zone. */
export const articleRoomQuerySchema = z.object({ domain, from: day.optional() })
export const updateArticleSchema = z.object({
  title: z.string().trim().min(1, { error: 'Please give the article a title.' }).max(200),
  metaDescription: z.string().trim().max(300),
  html: z.string().max(200_000),
  plannedFor: day,
  slug: z.string().trim().toLowerCase().max(80).optional(),
  imageAlt: z.string().trim().max(200).optional(),
  keywords: z.array(z.string().trim().min(1).max(120)).max(8).optional()
})
/** Change what a planned article is about, straight from the calendar. */
export const updateTopicSchema = z.object({
  topic: z.string().trim().min(3, { error: 'Tell us what the article should be about.' }).max(300),
  keyword: z.string().trim().max(120).default(''),
  plannedFor: day.optional()
})
export const embedPublishSchema = z.object({ enabled: z.boolean() })
export const postedByHandSchema = z.object({ posted: z.boolean() })
export const allArticlesQuerySchema = z.object({ domain })
export const keywordsQuerySchema = z.object({ domain })
export const dismissKeywordSchema = z.object({ domain, keyword: z.string().trim().min(1).max(120), dismissed: z.boolean().default(true) })
/** A keyword the owner types into the keyword picker, or (`remove`) takes out of it again. */
export const customKeywordSchema = z.object({
  domain,
  keyword: z.string().trim().min(2, { error: 'Please type a keyword of at least 2 characters.' }).max(120, { error: 'Please keep the keyword under 120 characters.' }),
  remove: z.boolean().default(false)
})
export const moveArticleSchema = z.object({ plannedFor: day })
/** Pictures that can be made for one article: the first, plus two more tries. */
export const ARTICLE_IMAGE_LIMIT = 3
/**
 * Times one article can be written: once. There is no "Write again": the owner changes the text in the editor. A
 * second writing would cost as much as a new article. Only a writing that worked is counted, so one that failed can
 * be tried again.
 */
export const ARTICLE_WRITE_LIMIT = 1
/** The free trial's taste of the writer: three articles, one picture for each, and a few topic-idea requests. Paying lifts all three. */
export const TRIAL_ARTICLES = 3
export const TRIAL_IMAGE_LIMIT = 1
export const TRIAL_IDEA_REQUESTS = ACTION_LIMITS.topic_ideas.trial
export const chooseCoverSchema = z.object({ index: z.int().min(0).max(ARTICLE_IMAGE_LIMIT - 1) })
export const connectionQuerySchema = z.object({ domain })
export const contentBriefSchema = z.object({
  domain,
  coreProduct: z.string().trim().min(3, { error: 'Tell us your core product or service.' }).max(300),
  focus: z.string().trim().max(600).default(''),
  audience: z.string().trim().max(1200).default(''),
  avoid: z.string().trim().max(600).default(''),
  language: z.string().trim().min(2).max(40).default('English'),
  voice: z.string().trim().max(1200).default(''),
  serviceArea: z.string().trim().max(300).default(''),
  themes: z.array(z.string().trim().min(1).max(80)).max(30).default([]),
  createImages: z.boolean().default(true)
})
export const wordpressConnectSchema = z.object({
  domain,
  siteUrl: z.string().trim().pipe(z.url({ protocol: /^https$/, error: 'Use your blog\'s https:// address.' })),
  username: z.string().trim().min(1, { error: 'Enter your WordPress username.' }).max(100),
  // WordPress shows application passwords in groups of four with spaces.
  appPassword: z.string().transform(s => s.replace(/\s+/g, '')).pipe(z.string().min(16, { error: 'Paste the application password WordPress gave you.' }).max(64))
})
/** `blogId` is only sent on the second try, when the store has several blogs and the person picked one. */
export const shopifyConnectSchema = z.object({
  domain,
  store: z.string().trim().max(200).transform(cleanShopifyStore).pipe(z.string().min(1, { error: 'Enter your store\'s Shopify address, like yourshop.myshopify.com.' })),
  clientId: z.string().trim().min(8, { error: 'Paste the client ID of your Shopify app.' }).max(200),
  clientSecret: z.string().trim().min(8, { error: 'Paste the client secret of your Shopify app.' }).max(300),
  blogId: z.string().regex(/^gid:\/\/shopify\/Blog\/\d+$/, { error: 'Please choose a blog from the list.' }).optional()
})
export const shoplineConnectSchema = z.object({
  domain,
  token: z.string().transform(s => s.replace(/\s+/g, '')).pipe(z.string().min(20, { error: 'Paste the access token SHOPLINE gave you.' }).max(4000))
})
/**
 * Cafe24. Connecting starts as a trip to Cafe24's own approval screen, so the shop's ID arrives in the address.
 * `mall` is left out when a shop that is connected already is approved again: the ID we have is used.
 * Once connected, the board the articles go in is chosen: without `boardNo` the shop's boards come back to choose from.
 */
export const cafe24StartQuerySchema = z.object({
  domain,
  mall: z.string().trim().max(200).transform(cleanCafe24Mall).pipe(z.string().min(1, { error: 'Enter your Cafe24 shop ID, like yourshop (from yourshop.cafe24.com).' })).optional()
})
export const cafe24BoardSchema = z.object({
  domain,
  boardNo: z.int({ error: 'Please choose a board from the list.' }).min(1, { error: 'Please choose a board from the list.' }).max(2147483647).optional()
})
// ---------- The Social tab ----------
export const socialDomainSchema = z.object({ domain })
/** "Turn into social posts": which article, and which networks to write for. */
export const socialGenerateSchema = z.object({
  articleId: z.uuid({ error: 'Please choose an article.' }),
  networks: z.array(z.enum(SOCIAL_NETWORK_IDS as [string, ...string[]]), { error: 'Please choose at least one network.' })
    .min(1, { error: 'Please choose at least one network.' }).max(MAX_POST_NETWORKS),
  /** The person's own hashtags, put before the AI's in every post. Cleaned again on the server. */
  hashtags: z.array(z.string().max(60)).max(MAX_OWN_HASHTAGS).optional()
})
/** A post's new words, or when it goes out by itself (null takes it off the schedule). Each network's own length is checked on the server. */
export const socialPostPatchSchema = z.object({
  text: z.string().max(6000, { error: 'This post is too long. Please shorten it.' }).optional(),
  scheduledFor: z.iso.datetime({ offset: true, error: 'Choose a day and a time.' }).nullable().optional()
})
export const socialPostedSchema = z.object({ posted: z.boolean() })
export const socialAutopilotSchema = z.object({ domain, on: z.boolean() })
export const socialNetworkSchema = z.object({ domain, network: z.enum(PUBLISH_NETWORK_IDS as [string, ...string[]]) })
export const socialTelegramSchema = z.object({
  domain,
  channel: z.string().trim().min(1, { error: 'Enter the name of your Telegram channel, like @mychannel.' }).max(200, { error: 'Enter the name of your Telegram channel, like @mychannel.' })
})
export const socialMetaPageSchema = z.object({
  domain,
  pageId: z.string().trim().regex(/^\d{1,40}$/, { error: 'Please choose a Page from the list.' })
})

export const wixConnectSchema = z.object({
  domain,
  apiKey: z.string().transform(s => s.replace(/\s+/g, '')).pipe(z.string().min(20, { error: 'Paste the API key Wix gave you.' }).max(6000)),
  siteId: z.string().trim().toLowerCase().regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/, { error: 'The site ID looks like 1a2b3c4d-1234-1234-1234-1a2b3c4d5e6f. Copy it from your site\'s dashboard address.' })
})

export const scanListQuerySchema = z.object({ domain })

export const fixStatusQuerySchema = z.object({ domain })
export const fixStatusSchema = z.object({ domain, key: z.string().trim().min(1).max(300), done: z.boolean() })

export const updateAccountSchema = z.object({
  name: z.string().trim().min(1, { error: 'Please enter your name.' }).max(80)
})

export function luhn(num: string) {
  let sum = 0
  for (let i = 0; i < num.length; i++) {
    let d = Number(num[num.length - 1 - i])
    if (i % 2) d = d * 2 > 9 ? d * 2 - 9 : d * 2
    sum += d
  }
  return sum % 10 === 0
}

export function cardBrand(number: string) {
  if (/^4/.test(number)) return 'Visa'
  if (/^(5[1-5]|2[2-7])/.test(number)) return 'Mastercard'
  if (/^3[47]/.test(number)) return 'American Express'
  if (/^62/.test(number)) return 'UnionPay'
  if (/^35/.test(number)) return 'JCB'
  return 'Card'
}

export const cardSchema = z.object({
  number: z.string().transform(v => v.replace(/\s/g, ''))
    .refine(v => /^\d{13,19}$/.test(v) && luhn(v), { error: 'Please check your card number.' }),
  expiry: z.string().refine((v) => {
    const [mm, yy] = v.split('/').map(s => Number(s.trim()))
    if (!mm || yy === undefined || Number.isNaN(yy) || mm > 12) return false
    const now = new Date()
    const year = 2000 + yy
    return year > now.getFullYear() || (year === now.getFullYear() && mm >= now.getMonth() + 1)
  }, { error: 'Please check the expiry date (MM / YY).' }),
  cvc: z.string().regex(/^\d{3,4}$/, { error: 'Please enter the 3 or 4 digit code on your card.' }),
  zip: z.string().trim().min(1, { error: 'Please enter your ZIP or postal code.' }).max(16)
})

/**
 * A discount code as the customer typed it: spaces and small letters are fine. A plan takes one code, never a list,
 * so two discounts cannot be added up. Whether the code exists and may be used is checked on the server
 * (see findUsableCode). Nothing typed is the same as no code.
 */
const promoCode = z.string().max(60, { error: 'That code is too long. Please check it and try again.' }).transform(v => normalizeCode(v) || undefined)

const planSize = z.enum(Object.keys(PLANS) as [PlanId, ...PlanId[]])
/**
 * The modules a customer picks, each with its size (see shared/utils/modules.ts): SEO & GEO Scan, AI Content, and
 * whether Social Publish comes with AI Content. Whether the pick can be bought is checked on the server (pickProblem).
 */
export const modulePickSchema = z.object({
  scan: planSize.nullable().default(null),
  content: planSize.nullable().default(null),
  social: z.boolean().default(false)
})
/** A request that starts a plan names the modules picked, or (until the modules are on sale) one of the old plans. */
const PLAN_OR_MODULES = { error: 'Please pick a plan.' }
/**
 * The plan survey the visitor finished before starting a plan ("Help me choose my plan", shared/utils/planSurvey.ts), so
 * what it suggested can be compared with what is taken. Anything that is not an id is read as "no survey": a survey
 * never stops a plan from starting.
 */
const surveyId = z.string().uuid().optional().catch(undefined)

export const startTrialSchema = z.object({
  plan: planSize.optional(),
  modules: modulePickSchema.optional(),
  cycle: z.enum(['monthly', 'yearly']).default('monthly'),
  card: cardSchema.optional(),
  wallet: z.enum(['apple', 'google']).optional(),
  /** Skip the free trial and start the paid plan right away. */
  subscribeNow: z.boolean().default(false),
  /** The website the visitor entered before signing up. Saved to their account so the dashboard opens on it. */
  domain: domain.optional(),
  promoCode: promoCode.optional(),
  surveyId
}).refine(v => v.card || v.wallet, { error: 'Please enter your card details.' }).refine(v => v.plan || v.modules, PLAN_OR_MODULES)

/** Opens Stripe's secure payment page for a plan. No card details are ever sent to us. */
export const checkoutSchema = z.object({
  plan: planSize.optional(),
  modules: modulePickSchema.optional(),
  cycle: z.enum(['monthly', 'yearly']).default('monthly'),
  /** Skip the free trial and pay for the plan right away. */
  subscribeNow: z.boolean().default(false),
  /** The website the visitor entered before signing up. Saved to their account once they have paid. */
  domain: domain.optional(),
  promoCode: promoCode.optional(),
  /** The visitor's time zone (`Asia/Seoul`), so the first payment day in our note on Stripe's page is their day. */
  timeZone: z.string().max(64).optional(),
  surveyId
}).refine(v => v.plan || v.modules, PLAN_OR_MODULES)

/**
 * "Pay now" during a free trial. The amount is the one the customer read in the confirmation box, in cents: a request
 * without it (a button pressed on a page loaded before the box existed) is refused, so no press can charge by itself.
 */
export const subscribeNowSchema = z.object({
  amountCents: z.number({ error: 'Please reload this page and confirm the payment again.' }).int().min(0)
  // The same words when the request is empty, which is what such an old page sends.
}, { error: 'Please reload this page and confirm the payment again.' })

/** "Apply" next to the promo code box: checks one code before the plan is started. */
export const promoCheckSchema = z.object({
  code: z.string().max(60, { error: 'That code is too long. Please check it and try again.' }).transform(normalizeCode)
    .pipe(z.string().min(1, { error: 'Please enter your code.' }))
})

// ---------- Team, plan and settings ----------
const permissionList = z.array(z.enum(ALL_PERMISSIONS as [Permission, ...Permission[]])).max(ALL_PERMISSIONS.length)
const memberRole = z.enum(MEMBER_ROLES as [MemberRoleId, ...MemberRoleId[]])
const password = newPassword

export const inviteSchema = z.object({ email, role: memberRole, permissions: permissionList })
export const updateMemberSchema = z.object({
  role: memberRole.optional(),
  permissions: permissionList.optional(),
  status: z.enum(['active', 'disabled']).optional(),
  /** The tick boxes of the team page: which plans the person has a seat in (see planCover.ts). Only the ones named change. */
  use: z.object({ scan: z.boolean().optional(), content: z.boolean().optional(), social: z.boolean().optional() }).optional()
})
export const joinSchema = z.object({
  name: z.string().trim().min(1, { error: 'Please enter your name.' }).max(80),
  password
})
export const changePlanSchema = z.object({
  plan: z.enum(Object.keys(PLANS) as [PlanId, ...PlanId[]]),
  cycle: z.enum(['monthly', 'yearly'])
})
/** "Change my plans" for an account that is sold in modules: what it wants to hold, and the billing cycle. */
export const changeModulesSchema = z.object({
  modules: modulePickSchema,
  cycle: z.enum(['monthly', 'yearly'])
})
/**
 * The switch from one of the plans sold before the modules to the modules (shared/utils/planSwitch.ts). The request
 * carries what the customer agreed to on the switch page: the tick box, the wording of the terms, and the two
 * amounts they read, in cents. Without every one of them nothing is charged.
 */
const SWITCH_AGAIN = { error: 'Please reload this page, read the terms and confirm again.' }
export const planSwitchSchema = z.object({
  modules: modulePickSchema,
  cycle: z.enum(['monthly', 'yearly']),
  agreed: z.literal(true, { error: 'Please tick the box to say you have read and agree to the terms.' }),
  termsVersion: z.string(SWITCH_AGAIN).min(1).max(20),
  chargeCents: z.number(SWITCH_AGAIN).int().min(0),
  refundCents: z.number(SWITCH_AGAIN).int().min(0)
}, SWITCH_AGAIN)
/**
 * Buy a pack of extra credits. The size must be one that is offered (see creditPacks). The price is not sent: the
 * server works it out from the account's plan.
 */
export const buyCreditsSchema = z.object({
  kind: z.enum(CREDIT_KINDS),
  qty: z.number().int()
}).refine(v => creditPackSizes(v.kind).includes(v.qty), { error: 'That pack is not available.' })
/** `current` is needed when the person already has a password of their own (see `hasOwnPassword`). */
export const changePasswordSchema = z.object({ password, current: z.string().max(128).optional() })
export const forgotPasswordSchema = z.object({ email })
export const resetPasswordSchema = z.object({
  tokenHash: z.string().trim().min(10, { error: 'This reset link is not valid. Please request a new one.' }).max(200),
  password
})

// ---------- Staff login (/admin-login). Staff accounts are apart from customer accounts. ----------
export const staffLoginSchema = z.object({
  email,
  password: z.string().min(1, { error: 'Please enter your password.' }).max(128)
})
export const staffForgotSchema = z.object({ email })
/** Staff passwords open other people's data, so they are longer than a customer's. Older ones still log in. */
export const STAFF_PASSWORD_MIN = 12
export const staffResetSchema = z.object({
  token: z.string().regex(/^[A-Za-z0-9_-]{43}$/, { error: 'This link is not valid. Please request a new one.' }),
  password: z.string()
    .min(STAFF_PASSWORD_MIN, { error: 'Please use at least 12 characters for your staff password.' })
    .max(128)
    .regex(/[A-Za-z]/, { error: 'Your password needs at least one letter.' })
    .regex(/\d/, { error: 'Your password needs at least one number.' })
})
/** The 6-digit code from the authenticator app. Spaces are allowed, as some apps show "123 456". */
export const staffCodeSchema = z.object({
  code: z.string().transform(v => v.replace(/\s+/g, '')).pipe(z.string().regex(/^\d{6}$/, { error: 'Please enter the 6-digit code from your app.' }))
})

/** A question sent from the help bubble. `company` is a hidden field only bots fill in. */
export const supportTicketSchema = z.object({
  name: z.string().trim().max(100, { error: 'Please keep your name under 100 characters.' }).optional(),
  email,
  // What the question is about. It decides which inbox gets it (see supportTopics.ts).
  topic: z.enum(supportTopicIds, { error: 'Please choose what your question is about.' }),
  message: z.string().trim()
    .min(5, { error: 'Please tell us a little more about your question.' })
    .max(3000, { error: 'Please keep your question under 3000 characters.' }),
  page: z.string().trim().max(300).optional(),
  company: z.string().max(200).optional()
})

const shortText = (max: number) => z.string().trim().max(max, { error: filledPhrase('Please keep this under {max} characters.', { max }) })
export const settingsSchema = z.object({
  businessName: shortText(120),
  industry: shortText(80),
  /** Blank, or a country from the list. Text typed before the list existed is dropped. */
  country: z.string().transform(cleanCountry),
  language: z.string().trim().min(2).max(10),
  timezone: z.string().trim().min(1).max(60),
  brandVoice: shortText(600),
  autopilotDefault: z.boolean(),
  reportRecipients: z.array(email).max(10),
  notifications: z.object({
    scanDone: z.boolean(),
    rankingDrops: z.boolean(),
    newReviews: z.boolean(),
    paymentAlerts: z.boolean()
  })
})

/** A person's own switches for the daily, weekly and monthly report by email (see progressReport.ts). */
export const reportSwitchesSchema = z.object({ daily: z.boolean(), weekly: z.boolean(), monthly: z.boolean() })
/** The time zone of the owner's browser, which the dashboard hands over once (see server/api/settings/timezone.post.ts). */
export const timezoneSchema = z.object({ timezone: z.string().trim().min(1).max(60) })

export type SupportTicketInput = z.input<typeof supportTicketSchema>
export type LoginInput = z.input<typeof loginSchema>
export type SignupInput = z.input<typeof signupSchema>
export type AddSiteInput = z.infer<typeof addSiteSchema>
export type BrandInput = z.infer<typeof brandSchema>
export type BrandBasicsInput = z.infer<typeof brandBasicsSchema>
export type BrandVoiceInput = z.infer<typeof brandVoiceSchema>
export type BrandFactInput = z.infer<typeof brandFactSchema>
export type BrandRuleInput = z.infer<typeof brandRuleSchema>
export type BrandMarketInput = z.infer<typeof brandMarketSchema>
export type BrandMarketStyleInput = z.infer<typeof brandMarketStyleSchema>
/** What the "where is your business" boxes send: a country code, and the optional city and service area. */
export type SitePlace = z.input<typeof siteLocationSchema>
export type UpdateAccountInput = z.infer<typeof updateAccountSchema>
export type CardInput = z.input<typeof cardSchema>
export type StartTrialInput = z.input<typeof startTrialSchema>

/** Newsletter signup on the Learn hub. `company` is a hidden field a real person never fills in. */
export const newsletterSchema = z.object({
  email,
  source: z.string().trim().max(40).optional(),
  company: z.string().max(200).optional()
})
export type NewsletterInput = z.input<typeof newsletterSchema>

/** Free-check abandon offer on /scan: email + the website they checked. `company` is a honeypot. */
export const scanLeadSchema = z.object({
  email,
  domain: z.string().max(300).transform(cleanDomain).pipe(z.string().min(1, { error: 'Please enter a website address like yourshop.com' }).max(253)),
  consent: z.boolean().refine(v => v === true, { error: 'Please agree so we can email you the offer.' }),
  company: z.string().max(200).optional()
})
export type ScanLeadInput = z.infer<typeof scanLeadSchema>
