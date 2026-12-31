// A stand-in for the AI on your own computer: it answers in place of OpenRouter, so the buttons can be tried without
// spending anything. It proves that a button works, never that the AI writes well. Nothing of it runs on the website.
//   npm run dev:fake-ai
// It replaces fetch() for openrouter.ai only, and never lets a request for that address leave this computer.
import { spawn } from 'node:child_process'

if (process.argv[1]?.endsWith('fake-ai.mjs')) {
  // Started by hand: start the website with this file in front of it, and a key that is no key.
  const env = { ...process.env, NODE_OPTIONS: `--import ${import.meta.url}`, NUXT_OPENROUTER_API_KEY: 'stand-in' }
  spawn(process.execPath, ['node_modules/@nuxt/cli/bin/nuxi.mjs', 'dev', '--port', '3127'], { env, stdio: 'inherit' }).on('exit', code => process.exit(code ?? 0))
}

const real = globalThis.fetch

/** One answer for each kind of question, by the name of its answer form (`schemaName` in server/services/ai). */
const answers = {
  website(prompt) {
    const pages = [...prompt.matchAll(/<page number="(\d+)" address="[^"]*">\n([\s\S]*?)\n<\/page>/g)].map(m => ({ page: Number(m[1]), lines: m[2].split('\n').map(l => l.trim()).filter(l => l.length > 9 && l.length < 110) }))
    const lines = pages.flatMap(p => p.lines.slice(1, 4).map(quote => ({ page: p.page, quote })))
    return {
      description: 'What this shop sells, written by the stand-in AI.', audience: 'People who visit this website.', difference: '', how_to_buy: 'On the website.', voice_notes: 'Short and plain sentences.',
      products: [
        ...lines.slice(0, 4).map(l => ({ name: l.quote.slice(0, 80), details: '', ...l })),
        // Made up on purpose: it is on no page, so it must never be shown.
        { name: 'Invented by the AI', details: 'Cures everything for $1', page: 1, quote: 'words that are on no page at all' }
      ],
      facts: lines.slice(4, 8).map(l => ({ fact: l.quote.slice(0, 80), details: '', ...l }))
    }
  }
}

globalThis.fetch = async (input, init) => {
  const url = new URL(typeof input === 'string' || input instanceof URL ? input : input.url)
  if (url.hostname !== 'openrouter.ai') return real(input, init)
  const body = JSON.parse(init?.body ?? '{}')
  const name = body.response_format?.json_schema?.name
  const content = body.messages?.at(-1)?.content
  const prompt = typeof content === 'string' ? content : (content ?? []).map(p => p.text ?? '').join('\n')
  await new Promise(done => setTimeout(done, 1500))
  if (!answers[name]) return Response.json({ error: { message: `The stand-in AI has no answer for "${name}".` } }, { status: 400 })
  console.log(`[fake-ai] answered "${name}"`)
  return Response.json({ choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(answers[name](prompt)) } }], usage: { cost: 0, prompt_tokens: 0, completion_tokens: 0 } })
}
