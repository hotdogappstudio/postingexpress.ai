import type { PictureShape } from '../../../shared/utils/campaigns'
import { PICTURE_SHAPES } from '../../../shared/utils/campaigns'
import { BRAND_MODELS } from './models'
import { AiUnavailableError } from './openrouter'

/** One picture for a post, made by the AI: around the product in the owner's own photo, or from words alone. */

export function picturePrompt(wish: string, brand: { name: string; description: string }, fromPhoto: boolean): string {
  return [
    `Make one photo-like picture for a social media post of a small business${brand.description ? ` that sells: ${brand.description}` : ''}.`,
    fromPhoto
      ? 'The attached photo shows the real product. Keep the product exactly as it is: its shape, colours, size, label and the writing on it. Change only what is around it: the place, the background and the light.'
      : 'Do not show a packaged product, a label or a brand: the real product is not known to you.',
    `What the owner wants to see: ${wish}`,
    'No added text, letters, prices, logos, frames or watermarks. No well-known people and no well-known characters. Nothing that suggests a certificate, an award or a before-and-after result.'
  ].join('\n')
}

/** Asks for the picture. Recorded with its cost, also when it fails. */
export async function makePicture(prompt: string, shape: PictureShape, photo: Buffer | null): Promise<Buffer> {
  const key = useRuntimeConfig().openrouterApiKey
  if (!key) throw new AiUnavailableError('OpenRouter is not connected yet.')
  const started = Date.now()
  let spent = { cost: 0, tokensIn: 0, tokensOut: 0 }
  const record = (ok: boolean, error?: unknown) => recordUsage({
    section: 'content', step: 'post_picture', provider: 'openrouter', model: BRAND_MODELS.picture, costUsd: spent.cost, tokensIn: spent.tokensIn, tokensOut: spent.tokensOut,
    ok, error: error ? String((error as Error)?.message ?? error) : null, ms: Date.now() - started
  })
  try {
    const content = photo ? [{ type: 'text', text: prompt }, { type: 'image_url', image_url: { url: `data:image/jpeg;base64,${photo.toString('base64')}` } }] : prompt
    const res = await loggedFetch('openrouter', 'https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST',
      headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json', 'HTTP-Referer': 'https://postingexpress.ai', 'X-Title': 'PostingExpress.ai' },
      body: JSON.stringify({
        model: BRAND_MODELS.picture, messages: [{ role: 'user', content }], modalities: ['image', 'text'],
        image_config: { aspect_ratio: PICTURE_SHAPES.find(s => s.id === shape)!.ratio, image_size: '1K' }, usage: { include: true }
      }),
      signal: AbortSignal.timeout(150_000)
    })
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
    const match = json.choices?.[0]?.message?.images?.[0]?.image_url?.url?.match(/^data:image\/[a-z+.-]+;base64,(.+)$/i)
    if (!match) throw new Error('The image model sent back no picture we could read.')
    await record(true)
    return Buffer.from(match[1]!, 'base64')
  } catch (err) {
    await record(false, err)
    throw err
  }
}
