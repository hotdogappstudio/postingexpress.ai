import { z } from 'zod'
import { chat } from '../scan/openrouter'
import { MODELS } from '../scan/models'

/**
 * The AI side of Editor articles: our own guides on the Learn hub (/learn).
 * It plans new subjects, judges whether a subject is already covered, and writes a guide in the same Markdown the
 * guides in content/learn use. What it writes is always a draft: a person reads it and publishes it.
 */

/** What the AI is told about a guide that already exists (live, drafted or only planned). */
export interface KnownGuide {
  slug: string
  title: string
  description: string
  keyword: string | null
  outline: string[]
  level: string
  topic: string
  /** Live on the website, so it can be linked to. */
  live: boolean
}

const SYSTEM = `You are the editor of the Learn hub of PostingExpress.ai, a tool that helps small businesses in Asia get found on Google (SEO) and recommended by AI assistants such as ChatGPT, Gemini and Perplexity (GEO).
Readers are small business owners and marketers, many of whom read English as a second language. Write in plain, direct English: short sentences, everyday words, and every technical term explained the first time it appears.
Editorial rules, which are never broken:
- Never invent a number, percentage, study, survey, quote or date. If you are not certain a figure is real AND you can name who published it, leave it out and describe the point in words instead.
- When you state what Google, OpenAI or another company says or does, say so as their statement ("Google's documentation says...") and only if you are confident it is true. If things change often, say that the reader should check the current documentation.
- Rankings and scores are our own judgement: always label them "editorial assessment" and say they are not measured data.
- Never promise results. No "guaranteed", no "rank #1".
- No filler, no hype, no slogans. Do not use the long dash character; use commas, colons or full stops.`

const listGuides = (guides: readonly KnownGuide[], withOutline: boolean) => guides.map((g) => {
  const outline = withOutline && g.outline.length ? `\n  Sections: ${g.outline.slice(0, 14).join(' | ')}` : ''
  return `- [${g.slug}] ${g.title}${g.live ? '' : ' (planned, not live yet)'}${g.keyword ? ` (search phrase: ${g.keyword})` : ''}\n  ${g.description || 'No summary.'}${outline}`
}).join('\n')

// ---------- Planning ----------

const ideaSchema = z.object({
  ideas: z.array(z.object({
    title: z.string().describe('The guide\'s title, in the style of the existing ones. Under 80 characters.'),
    slug: z.string().describe('Short address in lowercase English words joined by hyphens, 2 to 5 words, e.g. "local-seo-checklist".'),
    keyword: z.string().describe('The search phrase people type or ask an AI assistant that this guide answers.'),
    description: z.string().describe('One or two sentences on what the guide covers and for whom. Under 200 characters.'),
    level: z.enum(EDITOR_LEVELS),
    topic: z.enum(EDITOR_TOPICS),
    angle: z.string().describe('What this guide covers that NONE of the existing guides cover. One sentence.')
  }))
})
export type PlannedIdea = z.output<typeof ideaSchema>['ideas'][number]

/** New subjects for the Learn hub that none of the existing guides cover. */
export async function planGuideIdeas(guides: readonly KnownGuide[], count: number, focus: string): Promise<{ ideas: PlannedIdea[]; cost: number }> {
  const res = await chat({
    usage: { section: 'internal', step: 'ideas' },
    model: MODELS.articlePlanner, schema: ideaSchema, schemaName: 'guide_ideas', system: SYSTEM, temperature: 0.7, maxTokens: 3000,
    prompt: `Propose ${count} new guides for the Learn hub.

These guides ALREADY exist or are already planned. A new guide must not cover the same subject as any of them, not even under a different title or from a slightly different angle. If a subject is a section of an existing guide, it only qualifies when it deserves a full guide of its own that goes much deeper.
${listGuides(guides, true)}

Rules:
- Every idea must be clearly different from every guide above AND from the other ideas in your list.
- Pick subjects a small business owner in Asia would really search for or ask an AI assistant about: practical, specific, answerable in one guide.
- Spread the ideas across levels (beginner, intermediate, advanced) and topics (${EDITOR_TOPICS.join(', ')}), favouring the ones with the fewest guides so far.
- Do not propose news, predictions, or anything that depends on figures we cannot source.
${focus ? `\nThe team asked for this focus, follow it: ${focus}` : ''}`
  })
  return { ideas: res.data.ideas, cost: res.cost }
}

const overlapSchema = z.object({
  duplicateOf: z.string().nullable().describe('The slug in [brackets] of the existing guide that already covers this subject, or null when none does.'),
  reason: z.string().describe('One sentence a colleague can read: what the existing guide already covers, or why the new subject is different.')
})

/**
 * A closer reading than comparing words: does an existing guide already cover this subject?
 * Used for subjects typed in by staff. Returns the slug of the guide that covers it, or null.
 */
export async function judgeOverlap(guides: readonly KnownGuide[], idea: { title: string; keyword?: string | null; brief?: string | null }): Promise<{ duplicateOf: string | null; reason: string; cost: number }> {
  const res = await chat({
    usage: { section: 'internal', step: 'overlap' },
    model: MODELS.articlePlanner, schema: overlapSchema, schemaName: 'guide_overlap', temperature: 0, maxTokens: 400,
    system: 'You check a publication\'s plan for repeated subjects. You are strict about real repeats and fair about subjects that only share a word.',
    prompt: `We are about to plan a new guide. Decide whether one of our existing guides already covers the same subject.

New guide:
Title: ${idea.title}${idea.keyword ? `\nSearch phrase: ${idea.keyword}` : ''}${idea.brief ? `\nNotes: ${idea.brief}` : ''}

Existing guides:
${listGuides(guides, true)}

It IS a duplicate when a reader who has read the existing guide would learn little new from the new one: the same question answered again, the same subject under another title, or a subject the existing guide already covers in full.
It is NOT a duplicate when the new guide goes much deeper into something the existing guide only mentions, covers a different platform, industry, country or audience, or answers a different question.
Answer with the slug of the ONE closest duplicate, or null.`
  })
  const slug = res.data.duplicateOf?.replace(/[[\]]/g, '').trim() || null
  return { duplicateOf: slug && guides.some(g => g.slug === slug) ? slug : null, reason: res.data.reason.trim(), cost: res.cost }
}

// ---------- Writing ----------

const guideSchema = z.object({
  title: z.string().describe('Under 80 characters. Says exactly what the guide is, like the existing titles.'),
  description: z.string().describe('What the guide covers, for search results. 120 to 160 characters.'),
  takeaways: z.array(z.string()).describe('3 to 5 key takeaways, each one full sentence a reader could act on.'),
  faq: z.array(z.object({ q: z.string(), a: z.string() })).describe('3 to 5 questions people really ask about this subject, each answered in 1 to 3 sentences. Not repeated from the body.'),
  related: z.array(z.string()).describe('2 to 4 slugs of existing live guides a reader should read next. Only slugs from the list.'),
  ctaText: z.string().describe('One sentence inviting the reader to check their own site for free, tied to this guide\'s subject.'),
  body: z.string().describe('The guide in Markdown, following the format rules exactly. No title heading, no key takeaways, no FAQ: those are shown by the page.')
})
export type WrittenGuide = z.output<typeof guideSchema>

const FORMAT = `FORMAT OF "body" (Markdown):
- Start with a 2 to 3 sentence opening paragraph that defines the subject (bold the main term once) and says who the guide is for. No heading before it.
- Then 6 to 9 sections, each starting with "## " and a plain heading. Use "### " inside a section only when it really helps.
- Use Markdown tables for comparisons (at least two in the guide), and numbered or bulleted lists where they are clearer than paragraphs.
- Links to our own pages are written as [words](/path). You may ONLY link to the guides and pages listed below. Link to 3 to 6 of them where they help the reader, in the sentence where the subject comes up.
- Outside links: at most 3, only to the official documentation of the company you are describing, and only if you are sure the address exists. When unsure, name the source in words without a link.
- End with a short section that tells the reader what to do first.

You may use these blocks. Copy the syntax exactly: the block name on its own line starting with "::", then "---", the settings, "---", and a closing line with only "::". Text values go in double quotes; never put a double quote inside a value.

A highlighted note (type is tip, warning, example or definition):
::callout{type="tip" title="Short title"}
One or two sentences of plain text. Links are allowed here.
::

A checklist:
::checklist
---
title: "Checklist title"
items:
  - "First thing to do."
  - "Second thing to do."
---
::

Numbered steps:
::process-steps
---
title: "Steps title"
items:
  - title: "Step name"
    body: "What to do in this step, in one or two sentences."
  - title: "Next step name"
    body: "What to do next."
---
::

A ranking by our own judgement (scores 0 to 100, highest first; "cells" has one value per header):
::ranking-table
---
title: "What is ranked (editorial assessment)"
scoreLabel: "Impact"
headers: ["Effort", "Cost"]
rows:
  - name: "First item"
    score: 90
    cells: ["Low", "Free"]
  - name: "Second item"
    score: 75
    cells: ["Medium", "Free"]
---
::

Use one callout or more, one checklist or process-steps or both, and one ranking-table where a ranking makes sense. Before a ranking-table, write a sentence saying it is our editorial assessment and not measured data.
Do NOT use any other block. In particular no statistics blocks and no charts: we only publish figures with a named source, and you cannot look sources up.`

/** Writes one guide. `guides` is everything that already exists, so the new guide links to it instead of repeating it. */
export async function writeGuide(
  idea: { title: string; keyword: string | null; description: string; brief: string | null; level: string; topic: string; slug: string },
  guides: readonly KnownGuide[]
): Promise<{ guide: WrittenGuide; cost: number }> {
  const others = guides.filter(g => g.slug !== idea.slug)
  const live = others.filter(g => g.live)
  const res = await chat({
    usage: { section: 'internal', step: 'guide' },
    // Short thinking, so the writer model spends its time and its room on the guide (see writeArticleContent).
    // A guide is the longest thing we ask for, and the usual 3-minute wait is too short for a full answer on a slow
    // day, so one try may take 5 minutes. Two tries at most: together they must end before the server function
    // does (maxDuration in nuxt.config.ts) and before the guide counts as stuck (EDITOR_WRITING_TIMEOUT_MS).
    model: MODELS.articleWriter, schema: guideSchema, schemaName: 'guide', system: SYSTEM, temperature: 0.5, maxTokens: 14000, reasoning: 'low',
    timeoutMs: 300_000, tries: 2,
    prompt: `Write one guide for the Learn hub.

Title (you may improve the wording, not the subject): ${idea.title}
${idea.keyword ? `Search phrase it should answer: ${idea.keyword}\n` : ''}${idea.description ? `What it covers: ${idea.description}\n` : ''}${idea.brief ? `Notes from the team, follow them: ${idea.brief}\n` : ''}Level: ${idea.level} (${idea.level === 'beginner' ? 'explain everything from the start' : idea.level === 'intermediate' ? 'the reader knows the basics of SEO' : 'the reader does SEO regularly and wants depth'}). This sets how much you explain. Never mention the level or what the reader is assumed to know in the text itself.
Topic group: ${idea.topic}
Length: 1,400 to 1,900 words in the body.

DO NOT REPEAT WHAT WE ALREADY PUBLISHED. These guides exist. Where your subject touches one of them, say it in one sentence and link to that guide instead of explaining it again. Your guide must be worth reading for someone who has read all of them.
${listGuides(others, true)}

Guides you may link to and list in "related" (use the path /learn/<slug>):
${live.map(g => `/learn/${g.slug}`).join(', ')}
Other pages you may link to: /free-check (free website and AI visibility check), /tools/robots-checker (AI crawler robots.txt checker), /tools/schema-generator (schema markup generator), /tools/llms-txt-generator (llms.txt generator), /tools/internal-link-tools (internal link tools), /pricing, /how-it-works, /learn/how-we-test (how we write and check our guides).

${FORMAT}`
  })
  return { guide: res.data, cost: res.cost }
}
