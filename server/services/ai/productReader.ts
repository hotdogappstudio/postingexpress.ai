import { z } from 'zod'
import { MAX_REPORT_LINES, numbersIn, type ProductReport } from '../../../shared/utils/campaigns'
import { BRAND_MODELS } from './models'
import { chat } from './openrouter'
import { brandText, factLines, knownText, ownerWords, RULES, subjectText, type CampaignSubject } from './postWriter'

/**
 * Looks at the photos of a product and writes the report of a campaign. Two things are never mixed: what can be seen,
 * and what the brand's facts say. For the second the AI only names the numbers of the facts, and our own code puts the
 * real lines there, so it cannot word a fact of its own.
 */

const answer = z.object({
  title: z.string(), what: z.string(), packaging: z.string(), label: z.string(), features: z.array(z.string()), style: z.string(),
  facts: z.array(z.number()), points: z.array(z.object({ text: z.string(), facts: z.array(z.number()) })), audience: z.string(), check: z.array(z.string())
})

export function productPrompt(brain: BrandBrain, subject: CampaignSubject, language: string, photos: number) {
  return `${brandText(brain)}
${subjectText({ ...subject, product: null })}

You see ${photos === 1 ? 'a photo' : `${photos} photos`} of a product of this business. Write a short report for its owner in ${language}, in plain sentences.

What can be seen, and nothing else. Do not guess what it is made of, what it contains, where it comes from, how big it is or what it does:
- title: a short name for it, at most 50 letters.
- what: what kind of product it is, in one sentence. Say "looks like" when you are not sure.
- packaging: the packaging. Empty when there is none.
- label: the words and numbers printed on it, exactly as they are and in their own language. Empty when there are none or you cannot read them.
- features: up to 6 things anyone can see, a few words each.
- style: its colours and visual style, in one sentence.

What is known:
- facts: the numbers of the FACTS that are about this very product. Leave a number out when you are not sure it is the same product. Empty when there are none.

Suggestions:
- points: up to 5 possible selling points, one short sentence each, with the numbers of the FACTS that prove it. When only the photo shows it, leave the numbers empty.
- audience: who it may suit, in one sentence, without what people of a country are like.
- check: up to 4 short questions to the owner about what a buyer wants to know and nobody has written down.`
}

const tidy = (text: string, most: number) => text.trim().replace(/\s*\n\s*/g, ' ').slice(0, most).trim()

export async function readProduct(brain: BrandBrain, subject: CampaignSubject, language: string, photos: readonly { id: string; url: string }[]): Promise<{ report: ProductReport; title: string }> {
  const { data } = await chat({
    model: BRAND_MODELS.writer, system: RULES, prompt: productPrompt(brain, subject, language, photos.length), images: photos.map(p => p.url),
    schema: answer, schemaName: 'product', temperature: 0.3, maxTokens: 3000, reasoning: 'low', tries: 2, usage: { section: 'content', step: 'post_product' }
  })
  const lines = factLines(brain)
  const real = (numbers: readonly number[]) => [...new Set(numbers)].filter(n => lines[n - 1] !== undefined)
  const label = tidy(data.label, 400)
  // A size, a price or a percentage that is neither printed on the product nor written down by anybody was made up.
  const given = new Set(numbersIn(`${knownText(brain, ownerWords(subject))}\n${label}`))
  const honest = (text: string) => numbersIn(text).every(n => given.has(n) || (Number(n) <= 10 && !n.includes('.')))
  const said = (text: string, most: number) => { const t = tidy(text, most); return honest(t) ? t : '' }
  const report: ProductReport = {
    what: said(data.what, 300), packaging: said(data.packaging, 300), label, style: said(data.style, 300), audience: said(data.audience, 300),
    features: data.features.map(f => said(f, 160)).filter(Boolean).slice(0, MAX_REPORT_LINES),
    known: real(data.facts).slice(0, 12).map(n => ({ text: lines[n - 1]!.slice(0, 400), source: brain.facts[n - 1]!.sourceUrl })),
    points: data.points.map(p => ({ text: said(p.text, 200), known: real(p.facts).length > 0 })).filter(p => p.text).slice(0, MAX_REPORT_LINES),
    check: data.check.map(q => tidy(q, 200)).filter(Boolean).slice(0, 4), photos: photos.map(p => p.id)
  }
  if (!report.what && !report.features.length) throw new Error('The AI said nothing we could use about the photos.')
  return { report, title: said(data.title, 60) }
}
