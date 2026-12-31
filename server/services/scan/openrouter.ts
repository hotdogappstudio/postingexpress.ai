import { z } from 'zod'

export class AiUnavailableError extends Error {}

export interface ChatResult<T> {
  text: string
  data: T
  cost: number
  citations: string[]
}

interface ChatOptions<T extends z.ZodType> {
  model: string
  system?: string
  prompt: string
  /**
   * Pictures for the model to look at, by their public address (http or https). The model must be one that reads
   * pictures, and the picture is fetched on the model's side, not by us: one that cannot be fetched fails the call.
   */
  images?: string[]
  schema?: T
  schemaName?: string
  temperature?: number
  maxTokens?: number
  /** 'plugin' adds OpenRouter's web search; 'native' for models that search on their own. */
  web?: 'plugin' | 'native'
  /**
   * For reasoning models: 'minimal' and 'low' limit thinking so it does not use up maxTokens before the answer starts.
   * 'high' is the other way round: the model thinks before every answer (leave room for it in maxTokens).
   */
  reasoning?: 'minimal' | 'low' | 'high'
  /** The longest one try may wait for an answer, in milliseconds. Left out: 3 minutes. */
  timeoutMs?: number
  /** How many times it is tried before giving up. Left out: 3. */
  tries?: number
  /**
   * A moment (as Date.now()) after which the caller has no use for the answer. No try waits past it, and none starts
   * when too little time is left. Left out: no such limit.
   */
  deadline?: number
  /** What this call is for. Every attempt is recorded with its cost, including the ones that fail. */
  usage: UsageTag
}

const DEFAULT_TIMEOUT_MS = 180_000
const DEFAULT_TRIES = 3
/** With less than this left before the caller's deadline, a try is not worth starting: an answer takes longer. */
const MIN_WAIT_MS = 5_000

/** OpenAI-style strict JSON schema: every object closed and every key required (nullable instead of optional). */
function strictSchema(schema: z.ZodType) {
  const json = z.toJSONSchema(schema, { target: 'draft-7' }) as Record<string, unknown>
  const visit = (node: unknown) => {
    if (!node || typeof node !== 'object') return
    if (Array.isArray(node)) return node.forEach(visit)
    const o = node as Record<string, unknown>
    if (o.type === 'object' && o.properties) {
      o.additionalProperties = false
      o.required = Object.keys(o.properties as object)
    }
    delete o.$schema
    Object.values(o).forEach(visit)
  }
  visit(json)
  return json
}

const schemaCache = new WeakMap<z.ZodType, Record<string, unknown>>()
/** Schemas a provider has already refused as too big for strict mode, so later calls go straight to prompt mode. */
const promptModeSchemas = new WeakSet<z.ZodType>()

/** However often an answer is cut off, a call never asks for more than this. */
const MAX_OUTPUT_TOKENS = 16_000

/** An answer that was cut off although it already had all the room a call may ask for: asking again would cost the same and be cut off the same. */
class NoRoomError extends Error {}

function extractJson(text: string) {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/)
  const raw = fenced ? fenced[1]! : text
  const start = raw.search(/[{[]/)
  return JSON.parse(start > 0 ? raw.slice(start) : raw)
}

export async function chat<T extends z.ZodType = z.ZodString>(opts: ChatOptions<T>): Promise<ChatResult<z.output<T>>> {
  const key = useRuntimeConfig().openrouterApiKey
  if (!key) throw new AiUnavailableError('OpenRouter is not connected yet.')

  let schemaJson: Record<string, unknown> | undefined
  if (opts.schema) {
    schemaJson = schemaCache.get(opts.schema) ?? strictSchema(opts.schema)
    schemaCache.set(opts.schema, schemaJson)
  }

  // Some providers refuse a big schema in strict mode. Then the schema goes into the prompt instead
  // (JSON mode) and the reply is still checked against it below.
  let promptMode = !!opts.schema && promptModeSchemas.has(opts.schema)
  // Raised when an answer is cut off (see below), so the next try is not a copy of the one that just failed.
  let maxTokens = opts.maxTokens ?? 4000
  // What the model is asked. With pictures the message is a list of parts: the words first, then each picture.
  const userContent = () => {
    const text = promptMode ? `${opts.prompt}\n\nReply with ONLY a JSON object that matches this JSON Schema, with no other text:\n${JSON.stringify(schemaJson)}` : opts.prompt
    return opts.images?.length ? [{ type: 'text', text }, ...opts.images.map(url => ({ type: 'image_url', image_url: { url } }))] : text
  }
  const makeBody = (): Record<string, unknown> => ({
    model: opts.model,
    messages: [
      ...(opts.system ? [{ role: 'system', content: opts.system }] : []),
      { role: 'user', content: userContent() }
    ],
    temperature: opts.temperature ?? 0,
    max_tokens: maxTokens,
    usage: { include: true },
    ...(opts.reasoning ? { reasoning: { effort: opts.reasoning } } : {}),
    ...(schemaJson
      ? { response_format: promptMode ? { type: 'json_object' } : { type: 'json_schema', json_schema: { name: opts.schemaName ?? 'result', strict: true, schema: schemaJson } } }
      : {}),
    ...(opts.web === 'plugin' ? { plugins: [{ id: 'web', max_results: 5 }] } : {})
  })
  let body = makeBody()
  const schemaTooBig = (text: string) => !!opts.schema && !promptMode && /grammar is too large|schema.*too (large|complex)/i.test(text)
  const switchToPromptMode = () => {
    promptMode = true
    promptModeSchemas.add(opts.schema!)
    body = makeBody()
  }

  const tries = Math.max(1, opts.tries ?? DEFAULT_TRIES)
  let lastError: unknown
  for (let attempt = 0; attempt < tries; attempt++) {
    // How long this try may wait: its own limit, or what is left before the caller's deadline if that is sooner.
    const left = opts.deadline ? opts.deadline - Date.now() : Infinity
    if (left < MIN_WAIT_MS) {
      lastError ??= new Error('There was no time left to ask.')
      break
    }
    const wait = Math.min(opts.timeoutMs ?? DEFAULT_TIMEOUT_MS, left)
    // What this attempt cost. OpenRouter charges for an answer even when we cannot use it.
    const started = Date.now()
    let spent = { cost: 0, tokensIn: 0, tokensOut: 0 }
    const record = (ok: boolean, error?: unknown) => recordUsage({
      ...opts.usage, provider: 'openrouter', model: opts.model, costUsd: spent.cost, tokensIn: spent.tokensIn, tokensOut: spent.tokensOut,
      ok, error: error ? String((error as Error)?.message ?? error) : null, ms: Date.now() - started
    })
    try {
      const res = await loggedFetch('openrouter', 'https://openrouter.ai/api/v1/chat/completions', {
        method: 'POST',
        headers: {
          authorization: `Bearer ${key}`,
          'content-type': 'application/json',
          'HTTP-Referer': 'https://postingexpress.ai',
          'X-Title': 'PostingExpress.ai'
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(wait)
      })
      if (res.status === 401) throw new AiUnavailableError('The OpenRouter key was rejected.')
      if (res.status === 402) throw new AiUnavailableError('The OpenRouter account has no credit left.')
      if (!res.ok) {
        const errText = await res.text()
        if (schemaTooBig(errText)) { await record(false, 'schema too big'); switchToPromptMode(); attempt--; continue }
        throw new Error(`OpenRouter ${res.status}: ${errText.slice(0, 200)}`)
      }

      const json = await res.json() as {
        choices?: { finish_reason?: string; message?: { content?: string; annotations?: { type: string; url_citation?: { url: string } }[] } }[]
        citations?: string[]
        usage?: { cost?: number; prompt_tokens?: number; completion_tokens?: number; completion_tokens_details?: { reasoning_tokens?: number } }
        error?: { message?: string; code?: number }
      }
      spent = { cost: json.usage?.cost ?? 0, tokensIn: json.usage?.prompt_tokens ?? 0, tokensOut: json.usage?.completion_tokens ?? 0 }
      if (json.error) {
        if (json.error.code === 402) throw new AiUnavailableError('The OpenRouter account has no credit left.')
        if (schemaTooBig(JSON.stringify(json.error))) { await record(false, 'schema too big'); switchToPromptMode(); attempt--; continue }
        throw new Error(json.error.message ?? 'OpenRouter error')
      }
      const message = json.choices?.[0]?.message
      const text = message?.content ?? ''
      const citations = [
        ...(json.citations ?? []),
        ...(message?.annotations ?? []).filter(a => a.type === 'url_citation' && a.url_citation).map(a => a.url_citation!.url)
      ]
      let data: z.output<T>
      try {
        data = (opts.schema ? opts.schema.parse(extractJson(text)) : text) as z.output<T>
      } catch (err) {
        if (json.choices?.[0]?.finish_reason !== 'length') throw err
        // The model ran out of room before it finished (its thinking counts too). The same request would be cut off
        // again and charged again, so the next try gets twice the room. With no more room to give, there is no next try.
        const thinking = json.usage?.completion_tokens_details?.reasoning_tokens
        const limit = maxTokens
        const cutOff = `The answer was cut off at ${limit} tokens${thinking ? ` (${thinking} of them thinking)` : ''}`
        if (limit >= MAX_OUTPUT_TOKENS) throw new NoRoomError(cutOff)
        maxTokens = Math.min(limit * 2, MAX_OUTPUT_TOKENS)
        body = makeBody()
        throw new Error(cutOff)
      }
      await record(true)
      return { text, data, cost: spent.cost, citations: [...new Set(citations)] }
    } catch (caught) {
      // Say in plain words that the model was too slow: the raw message ("The operation was aborted due to timeout")
      // does not say how long we waited, and staff read these in the admin area.
      const err = (caught as Error)?.name === 'TimeoutError' ? new Error(`No answer after ${Math.round(wait / 1000)} seconds`) : caught
      await record(false, err)
      if (err instanceof AiUnavailableError || err instanceof NoRoomError) throw err
      lastError = err
      // A short pause before the next try. After the last one there is nothing to wait for.
      if (attempt < tries - 1) await new Promise(r => setTimeout(r, 1500 * (attempt + 1)))
    }
  }
  throw lastError
}
