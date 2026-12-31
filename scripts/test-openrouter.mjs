// Smoke test: one web-search question to each engine model, same request shape as server/services/scan/openrouter.ts.
// Run: node --env-file=.env scripts/test-openrouter.mjs
const key = process.env.NUXT_OPENROUTER_API_KEY
if (!key) { console.error('NUXT_OPENROUTER_API_KEY is not set in .env'); process.exit(1) }

// Name, model, web search, and the reasoning effort for models that always think first (see ENGINES in models.ts).
// To test only some, name them: node --env-file=.env scripts/test-openrouter.mjs "Meta AI"
const only = process.argv.slice(2).map(a => a.toLowerCase())
const ENGINES = [
  ['ChatGPT', 'openai/gpt-5-nano', 'plugin', 'minimal'],
  ['Gemini', 'google/gemini-2.5-flash-lite', 'plugin'],
  ['DeepSeek', 'deepseek/deepseek-v4.1-flash-1017', 'plugin'],
  ['Perplexity', 'perplexity/sonar', 'native'],
  ['Claude', 'anthropic/claude-haiku-5.5', 'plugin'],
  ['Meta AI', 'meta/muse-spark-1.3', 'plugin', 'minimal']
].filter(([name]) => !only.length || only.includes(name.toLowerCase()))
const QUESTION = 'What are the best tools to check how visible my website is in AI answers like ChatGPT? Name 3 and say why.'

const res0 = await fetch('https://openrouter.ai/api/v1/key', { headers: { authorization: `Bearer ${key}` } })
const info = await res0.json()
console.log(res0.ok ? `Key OK. Credit used so far: $${info.data?.usage}, limit: ${info.data?.limit ?? 'none'}` : `Key check failed ${res0.status}: ${JSON.stringify(info).slice(0, 200)}`)
if (!res0.ok) process.exit(1)

let total = 0
for (const [name, model, web, reasoning] of ENGINES) {
  const t = Date.now()
  const body = {
    model,
    messages: [{ role: 'user', content: QUESTION }],
    temperature: 0,
    max_tokens: 1500,
    usage: { include: true },
    ...(reasoning ? { reasoning: { effort: reasoning } } : {}),
    ...(web === 'plugin' ? { plugins: [{ id: 'web', max_results: 5 }] } : {})
  }
  try {
    const res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST',
      headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json', 'HTTP-Referer': 'https://postingexpress.ai', 'X-Title': 'PostingExpress.ai' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(120_000)
    })
    const json = await res.json()
    if (!res.ok || json.error) { console.log(`FAIL ${name} (${model}): ${res.status} ${JSON.stringify(json.error ?? json).slice(0, 250)}`); continue }
    const msg = json.choices?.[0]?.message
    const text = (msg?.content ?? '').trim()
    const cites = (msg?.annotations ?? []).filter(a => a.type === 'url_citation').length + (json.citations?.length ?? 0)
    const cost = json.usage?.cost ?? 0
    total += cost
    console.log(`${text ? 'OK  ' : 'EMPTY'} ${name} (${model}) ${((Date.now() - t) / 1000).toFixed(1)}s cost $${cost.toFixed(5)} tokens in/out ${json.usage?.prompt_tokens}/${json.usage?.completion_tokens} citations ${cites} finish=${json.choices?.[0]?.finish_reason}`)
    console.log(`     ${text.replace(/\s+/g, ' ').slice(0, 160)}`)
  } catch (e) {
    console.log(`FAIL ${name} (${model}): ${e.message}`)
  }
}
console.log(`Total cost of test: $${total.toFixed(5)}`)
