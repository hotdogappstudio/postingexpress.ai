import { z } from 'zod'
import type { UsageFeature } from '../../../shared/utils/costs'
import { cleanCoverIdea, coverIdeaRequest, type CoverArticle } from '../../../shared/utils/coverPrompt'
import { MODELS } from '../scan/models'
import { AiUnavailableError, chat } from '../scan/openrouter'

export interface GeneratedImage { data: Buffer; contentType: string; cost: number }

/** One picture from OpenRouter's image models. They answer with the image as a data URL. The call is recorded, also when it fails. */
export async function generateImage(prompt: string, feature: UsageFeature = 'picture'): Promise<GeneratedImage> {
  const key = useRuntimeConfig().openrouterApiKey
  if (!key) throw new AiUnavailableError('OpenRouter is not connected yet.')

  const preview = feature === 'scan_preview'
  const started = Date.now()
  let spent = { cost: 0, tokensIn: 0, tokensOut: 0 }
  const record = (ok: boolean, error?: unknown) => recordUsage({
    feature, section: 'content', step: preview ? 'preview_picture' : 'picture', provider: 'openrouter', model: MODELS.articleImage,
    costUsd: spent.cost, tokensIn: spent.tokensIn, tokensOut: spent.tokensOut,
    ok, error: error ? String((error as Error)?.message ?? error) : null, ms: Date.now() - started
  })
  try {
    // The free check asks for a cover's shape in the smallest size Nano Banana 3 makes. It refuses anything under 1K
    // ("512" was refused on every request), so the picture is shrunk to 320 pixels afterwards.
    const ask = (sized: boolean) => loggedFetch('openrouter', 'https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST',
      headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json', 'HTTP-Referer': 'https://postingexpress.ai', 'X-Title': 'PostingExpress.ai' },
      body: JSON.stringify({
        model: MODELS.articleImage,
        messages: [{ role: 'user', content: prompt }],
        modalities: ['image', 'text'],
        ...(sized ? { image_config: { aspect_ratio: '16:9', image_size: '1K' } } : {}),
        usage: { include: true }
      }),
      signal: AbortSignal.timeout(preview ? 60_000 : 120_000)
    })
    let res = await ask(preview)
    // A refused request (400) makes no picture and costs nothing. Ask once more the way paid articles do, with the
    // model's own size and shape: the page cuts the cover to shape, and a real cover beats none.
    if (preview && res.status === 400) {
      console.warn('[scan-preview] picture size refused:', (await res.text()).slice(0, 300))
      res = await ask(false)
    }
    if (res.status === 401) throw new AiUnavailableError('The OpenRouter key was rejected.')
    if (res.status === 402) throw new AiUnavailableError('The OpenRouter account has no credit left.')
    if (!res.ok) throw new Error(`OpenRouter image ${res.status}: ${(await res.text()).slice(0, 200)}`)

    const json = await res.json() as {
      choices?: { message?: { images?: { image_url?: { url?: string } }[] } }[]
      usage?: { cost?: number; prompt_tokens?: number; completion_tokens?: number }
      error?: { message?: string }
    }
    spent = { cost: json.usage?.cost ?? 0, tokensIn: json.usage?.prompt_tokens ?? 0, tokensOut: json.usage?.completion_tokens ?? 0 }
    if (json.error) throw new Error(json.error.message ?? 'OpenRouter image error')
    const url = json.choices?.[0]?.message?.images?.[0]?.image_url?.url
    if (!url) throw new Error('The image model sent back no picture.')

    const match = url.match(/^data:(image\/[a-z+.-]+);base64,(.+)$/i)
    if (!match) throw new Error('The image model sent back a picture we could not read.')
    await record(true)
    return { data: Buffer.from(match[2]!, 'base64'), contentType: match[1]!.toLowerCase(), cost: spent.cost }
  } catch (err) {
    await record(false, err)
    throw err
  }
}

const ideaSchema = z.object({ description: z.string() })

/**
 * The description of another cover for an article that already has one ("Re-generate"): something else to look at
 * first, then a new place (the instructions are in shared/utils/coverPrompt.ts). Empty when the text model gave nothing
 * usable: the caller then draws from the title alone, so the picture is made either way. Never throws.
 */
export async function newCoverIdea(article: CoverArticle, first: string, earlier: string[]): Promise<string> {
  try {
    const res = await chat({
      usage: { section: 'content', step: 'picture_idea' },
      // Some freedom, so two presses do not come back with the same idea. The person is waiting: two short tries.
      // The helper model thinks before it answers: its thinking is kept short and it gets room to spare, or the
      // thinking uses up the room and no description comes back (unused room costs nothing).
      model: MODELS.helper, schema: ideaSchema, schemaName: 'cover_idea', temperature: 0.9, maxTokens: 1200, reasoning: 'low', timeoutMs: 30_000, tries: 2,
      prompt: coverIdeaRequest(article, first, earlier)
    })
    return cleanCoverIdea(res.data.description)
  } catch (err) {
    console.warn('[articles] cover idea', (err as Error).message)
    return ''
  }
}

/** Use the article image transport and parser, with the free check's own size, deadline and cost attribution. */
export const generatePreviewImage = (prompt: string) => generateImage(prompt, 'scan_preview')

export const imageExtension = (contentType: string) =>
  contentType.includes('jpeg') || contentType.includes('jpg') ? 'jpg' : contentType.includes('webp') ? 'webp' : 'png'
