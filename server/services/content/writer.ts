import { z } from 'zod'
import type { WritingAnalysis } from '../../../shared/types/content'
import { articleLanguageName, defaultArticleLanguage, traditionalArticleStyle } from '../../../shared/utils/articleLanguage'
import { articleText, isCjkText, lengthTargets, wordCount } from '../../../shared/utils/articleText'
import { ARTICLE_TOPIC_RULE } from '../../../shared/utils/articleTopic'
import { COVER_WRITER_RULE, coverVarietyRule } from '../../../shared/utils/coverPrompt'
import { socialPrompt, type SocialBrief } from '../../../shared/utils/socialNetworks'
import { MODELS } from '../scan/models'
import { chat } from '../scan/openrouter'

/**
 * What we know about a website, which every topic and article is based on: from its latest full scan, or from its
 * content reading when AI Content works on it without a scan (see content/reading.ts). `analysis` names only the
 * parts of the written analysis that are read here; a scan report's has them all.
 */
export interface WritingContext {
  host: string
  brand: string
  market: { country: string; language: string }
  businessName: string
  industry: string
  accountLanguage: string
  brandVoice: string
  homepageSummary: string | null
  pages: { url: string; title: string | null }[]
  analysis: WritingAnalysis
  /** What the website sells, read by AI. */
  profile: BusinessProfile | null
  /** What the owner wants written. */
  brief: ContentBrief | null
}

function aboutBusiness(ctx: WritingContext) {
  const p = ctx.profile
  const b = ctx.brief
  return [
    ctx.industry ? `Industry specified by the owner: ${ctx.industry}. Use terminology and examples appropriate to this industry and its customers.` : '',
    p ? `What the business sells (read from its website): ${p.summary}
Business type: ${p.businessType}.${p.audience ? ` Customers: ${p.audience}` : ''}
Products and services: ${JSON.stringify(p.offerings.map(o => `${o.name}: ${o.detail}`))}
Selling points the website states: ${JSON.stringify(p.sellingPoints)}` : ctx.homepageSummary ? `What the business says about itself: ${ctx.homepageSummary}` : '',
    b ? `The owner's brief (their Brand DNA), which comes first:
- Core product or service: ${b.coreProduct}${b.voice ? `\n- Brand voice: ${b.voice}` : ''}${b.focus ? `\n- Main focus for the next 30 days: ${b.focus}` : ''}${b.audience ? `\n- Customers to write for: ${b.audience}` : ''}${b.serviceArea ? `\n- Service area: ${b.serviceArea}` : ''}${b.themes.length ? `\n- Key themes to come back to: ${b.themes.join('; ')}` : ''}${b.avoid ? `\n- Never write about or mention: ${b.avoid}` : ''}` : ''
  ].filter(Boolean).join('\n\n')
}

const SYSTEM = `You are an experienced content writer for small businesses in Asia. You write articles that rank on Google
and that AI assistants such as ChatGPT and Perplexity like to quote: a direct answer first, clear headings, short paragraphs,
lists and tables where they help, and an FAQ. Write for real customers in plain words.
Never invent facts about the business: no prices, addresses, opening hours, awards, years in business, staff names or
customer numbers unless they are in the data you are given. When a fact would help but is missing, write around it.`

/** A manual choice (including an old article waiting to be written) wins over the site's default. */
export function writingLanguage(ctx: WritingContext, requested?: string): string {
  return articleLanguageName(requested, ctx.market.country) || defaultArticleLanguage({
    brief: ctx.brief?.language, setting: ctx.accountLanguage, country: ctx.market.country,
    profile: ctx.profile?.language, market: ctx.market.language
  })
}

function writingSystem(ctx: WritingContext, language: string): string {
  if (language !== 'Traditional Chinese') return SYSTEM
  return `${SYSTEM}\n${traditionalArticleStyle(ctx.market.country)}
Apply this to topics, titles, headings, body, FAQs, descriptions and image alt text. Treat customer keywords as search data: keep the original keyword field but use its written equivalent in prose when necessary.`
}

const plannerSchema = z.object({
  topics: z.array(z.object({ topic: z.string(), keyword: z.string(), language: z.string(), reason: z.string() }))
})

/**
 * Picks `count` new article topics. The owner's brief (core product, 30-day focus) and what the website really sells
 * decide what to write about; the scan's keyword plan and AI questions decide how to phrase it so it gets found.
 * `picked` are keywords the owner chose in the keyword picker (from the scan, or typed in): each one gets a topic, always.
 */
export async function planTopics(ctx: WritingContext, wanted: number, existing: string[], window?: { from: string; to: string }, picked: string[] = []) {
  // Whatever the caller asks for, one request is never for more topics than the largest plan's month.
  const count = Math.max(1, Math.min(Math.floor(wanted) || 1, MAX_PLAN_ARTICLES))
  const seo = ctx.analysis.seo
  const geo = ctx.analysis.geo
  const language = writingLanguage(ctx)
  // Keep multilingual planning available when no one chose a language and the market has no written-Chinese rule.
  const setting = articleLanguageName(ctx.accountLanguage)
  const fixed = !!ctx.brief?.language || (!!setting && setting !== 'English') || language === 'Traditional Chinese'
  const res = await chat({
    usage: { section: 'content', step: 'topics' },
    model: MODELS.articlePlanner, schema: plannerSchema, schemaName: 'article_topics', system: writingSystem(ctx, language), temperature: 0.5,
    // Room for every topic: a month on the Accelerate plan is 40 of them, and the model thinks before it answers.
    maxTokens: 2500 + count * 250,
    prompt: `Website: ${ctx.host} (${ctx.businessName || ctx.brand}). Market: ${ctx.market.country}. ${fixed ? `Write the topics in ${language}.` : `Customers mostly use ${language}. For any Traditional Chinese topics: ${traditionalArticleStyle(ctx.market.country)}`}
${window ? `These articles go out between ${window.from} and ${window.to}.\n` : ''}
${aboutBusiness(ctx)}

Keyword plan from our analysis:
${JSON.stringify(seo?.keywords.map(k => ({ keyword: k.keyword, volume: k.volume, intent: k.intent, language: articleLanguageName(k.language, ctx.market.country), action: k.action })) ?? [])}
${picked.length ? `Keywords the owner chose for the next articles, in the owner's order:\n${JSON.stringify(picked)}\nThe owner chose these on purpose, so each one must be the main keyword of its own topic, spelled exactly as given, before any keyword from our analysis is used${picked.length > count ? ` (there are more of them than topics, so use the first ${count})` : ''}. Never drop or swap one because it looks unrelated: find the angle that ties it to what this business sells or to its customers.\n` : ''}What searchers want:
${JSON.stringify(seo?.contentIntent ?? [])}
Questions customers ask AI assistants:
${JSON.stringify([...(geo?.faqs.map(f => f.question) ?? []), ...(geo?.localKeywords.map(k => k.keyword) ?? [])])}

Articles already planned or written (do not repeat these or come too close to them):
${JSON.stringify(existing.slice(0, 100))}

Pick exactly ${count} blog article topics for this business, most valuable first.
- Every topic must be about something this business really sells or a problem its customers have with it. Ignore keywords
  from our analysis that have nothing to do with its products (news, celebrities, unrelated brands, generic sites like Wikipedia).
  ${ARTICLE_TOPIC_RULE}
  Also ignore keywords from our analysis that people use to reach this website or its support (its name with "login", "account",
  "customer service", "order tracking", "contact"), however many searches they have: they cannot become an article that sells.${picked.length ? `
  The keywords the owner chose are the exception: use every one of them, and make its topic lead back to this business.` : ''}
${ctx.brief ? `- Roughly half the topics support the 30-day focus in the brief; the rest support the core product. Respect anything the owner said to avoid.` : '- Favour the core products and services listed above.'}
- Mix buying-intent topics (comparisons, "best ... for ...", buying guides) with helpful guides and questions people ask AI assistants.
Each one: a short, specific topic as it would appear in a content calendar (under 70 characters), the main keyword it targets,
the language to write it in (${fixed ? `set language to "${language}" for every topic` : 'the language customers search in, named in English'}), and a reason:
one short sentence, in English, on why this topic helps the business (which product or focus it supports, and why people search it).`
  })
  const topics = res.data.topics.slice(0, count).map(topic => ({
    ...topic, language: fixed ? language : articleLanguageName(topic.language) || language
  }))
  return { topics, cost: res.cost }
}

const articleSchema = z.object({
  title: z.string(),
  metaDescription: z.string(),
  slug: z.string(),
  html: z.string(),
  imagePrompt: z.string(),
  imageAlt: z.string()
})

const moreSchema = z.object({ html: z.string() })

const FAQ_HEADING = /<h2[^>]*>[^<]*(faq|frequently asked|common questions|\u5e38\u898b|\u5e38\u89c1|\u554f\u7b54|\u95ee\u7b54|\u3088\u304f\u3042\u308b|\uc790\uc8fc)[^<]*<\/h2>/ig

/** Puts extra sections before the FAQ, which stays last. */
function insertBeforeFaq(html: string, extra: string) {
  let at = -1
  for (const m of html.matchAll(FAQ_HEADING)) at = m.index
  return at < 0 ? `${html}\n${extra}` : `${html.slice(0, at)}${extra}\n${html.slice(at)}`
}

export interface ArticleInput { topic: string; keyword: string | null; keywords?: string[]; language: string; tone: string; earlierCovers?: string[] }

/**
 * Writes one article, long enough to rank: about 1,800-2,500 words, or the same reading length in Chinese or Japanese.
 * If the first answer comes back short, a second call writes extra sections that are slotted in before the FAQ.
 * `earlierCovers` are the picture descriptions of this website's recent articles, so the new cover does not repeat them.
 */
export async function writeArticleContent(ctx: WritingContext, a: ArticleInput) {
  const earlier = (a.earlierCovers ?? []).map(p => p.trim()).filter(Boolean).slice(0, 8)
  const g = ctx.analysis.seo?.contentGuidelines
  const main = a.keywords?.[0] || a.keyword || a.topic
  const others = (a.keywords?.length ? a.keywords.slice(1) : []).filter(k => k !== main)
  const voice = [ctx.brief?.voice, ctx.brandVoice].filter(Boolean).join(' ')
  const language = writingLanguage(ctx, a.language)
  const system = writingSystem(ctx, language)
  const res = await chat({
    usage: { section: 'content', step: 'write' },
    // Short thinking: left to itself the writer model thinks for 5,000 to 10,000 tokens before it writes, which
    // used up the room for the article and cut it off half-way (about half of all articles, Dec 2026).
    model: MODELS.articleWriter, schema: articleSchema, schemaName: 'article', system, temperature: 0.6, maxTokens: 10000, reasoning: 'low',
    prompt: `Write one in-depth blog article for ${ctx.businessName || ctx.brand} (${ctx.host}). Market: ${ctx.market.country}${ctx.brief?.serviceArea ? `; service area: ${ctx.brief.serviceArea}` : ''}.
Topic: ${a.topic}
Main keyword: ${main}${others.length ? `\nSecondary keywords to work in naturally: ${others.join('; ')}` : ''}
Language: ${language}. Tone: ${a.tone}.${voice ? `\nBrand voice, in the owner's words: ${voice}` : ''}
${aboutBusiness(ctx)}
Recommend this business's own products or services where they genuinely fit the topic, by the names above.
${g ? `House style from our analysis: tone ${g.tone}; structure ${g.structure.join('; ')}; always include ${g.mustInclude.join('; ')}.` : ''}
Pages on the website you may link to (use 3-5 that truly fit, with natural anchor text, as relative or full links exactly as given):
${JSON.stringify(ctx.pages.slice(0, 25))}

Rules:
- title: ${/chinese|japanese|korean/i.test(language) ? 'between 15 and 35 characters' : 'between 40 and 62 characters'}, starts with or clearly includes the main keyword.
- metaDescription: ${/chinese|japanese|korean/i.test(language) ? 'between 70 and 120 characters' : 'between 130 and 155 characters'}, contains the main keyword once, makes people want to click.
- slug: lowercase English words joined by hyphens (even when the article is not in English), containing the main keyword's meaning, 3-7 words.
- html: the article body only, long and complete: ${/chinese|japanese|korean/i.test(language) ? '2,200-3,200 characters' : '1,900-2,500 words'}. Do not stop early.
  Start with a 2-3 sentence paragraph that answers the topic directly and contains the main keyword. Then a short "key takeaways" list (ul, 3-5 items).
  Then 6-9 h2 sections, each with two to four short paragraphs, h3 sub-headings where useful, at least one numbered or bullet list, and a comparison table (table)
  where options are compared. Use the main keyword in at least one h2. Put 3-5 internal links to the pages above. Give concrete, true detail: how to choose, what to check, mistakes to avoid.
  Mention a statistic or figure only if it is in the data you were given. End with an h2 titled "FAQ" (translated into the article's language) holding 4-6 questions as h3 ending with a question mark, each with a short answer.
  Use only these tags: p, h2, h3, ul, ol, li, strong, em, a, blockquote, table, thead, tbody, tr, th, td. No h1, no images, no inline styles.
- imagePrompt: ${COVER_WRITER_RULE}${coverVarietyRule(earlier)}
- imageAlt: a short description of that picture in ${language} that includes the main keyword naturally.`
  })
  let cost = res.cost
  let html = res.data.html

  const cjk = isCjkText(articleText(html))
  const target = lengthTargets(cjk)
  const have = wordCount(articleText(html))
  if (have < target.min) {
    try {
      const more = await chat({
        usage: { section: 'content', step: 'extend' },
        model: MODELS.articleWriter, schema: moreSchema, schemaName: 'article_more', system, temperature: 0.6, maxTokens: 8000, reasoning: 'low',
        prompt: `Here is an article for ${ctx.businessName || ctx.brand} that is too short (${have} ${cjk ? 'characters' : 'words'}, it needs about ${target.ideal}). Language: ${language}. Main keyword: ${main}.
Write ${Math.max(2, Math.ceil((target.ideal - have) / (cjk ? 450 : 300)))} NEW h2 sections (each 2-4 paragraphs, h3 where useful) that add real, useful depth and do not repeat anything already there.
They will be inserted before the FAQ. Return only the new sections as html using only these tags: p, h2, h3, ul, ol, li, strong, em, a, table, thead, tbody, tr, th, td.
${aboutBusiness(ctx)}
Existing headings: ${JSON.stringify([...html.matchAll(/<h[23][^>]*>([^<]*)<\/h[23]>/g)].map(m => m[1]))}
Existing article (for context):
${html.slice(0, 12000)}`
      })
      cost += more.cost
      html = insertBeforeFaq(html, more.data.html)
    } catch (err) {
      console.warn('[writer] extra sections', (err as Error).message)
    }
  }
  return { ...res.data, language, html, cost }
}

// ---------- Social posts from an article ----------

const socialSchema = z.object({
  posts: z.array(z.object({ network: z.string(), text: z.string(), hashtags: z.array(z.string()) }))
})

/**
 * One set of social posts from a written article: one AI call writes a post for every network asked for, in the
 * article's language and the brand voice of the brief. What is asked is in shared/utils/socialNetworks.ts
 * (socialPrompt), so it can be read and tested without asking the AI. The answer is still raw: the link, the
 * hashtags and each network's length are put in place by socialPostsFrom.
 */
export async function writeSocialPosts(brief: SocialBrief, country?: string | null) {
  const { system, prompt } = socialPrompt(brief)
  const res = await chat({
    usage: { section: 'content', step: 'social' },
    model: MODELS.articleWriter, schema: socialSchema, schemaName: 'social_posts',
    system: brief.language === 'Traditional Chinese' ? `${system}\n${traditionalArticleStyle(country)}` : system,
    temperature: 0.7, maxTokens: 1200 + brief.networks.length * 500, prompt
  })
  return { posts: res.data.posts, cost: res.cost }
}
