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
  },
  product() {
    return {
      title: 'Stand-in product', what: 'Looks like a product in a photo, seen by the stand-in AI.', packaging: 'A plain box.', label: 'STAND-IN 180 g', style: 'Soft purple and white.',
      // "Lasts 77 hours" is made up on purpose and must never be shown, and fact 99 does not exist.
      features: ['Round shape', 'White lid', 'Lasts 77 hours'], facts: [1, 99],
      points: [{ text: 'Backed by the first fact of the brand.', facts: [1] }, { text: 'Looks neat on a shelf.', facts: [] }, { text: 'Saves you 88% every day.', facts: [99] }],
      audience: 'People who like simple things at home.', check: ['What is it made of?', 'What does it cost?']
    }
  },
  ideas(prompt) {
    const brief = prompt.match(/<BRIEF>\n([\s\S]*?)\n<\/BRIEF>/)[1].slice(0, 60)
    return {
      picture_shows: 'A picture, seen by the stand-in AI.',
      // Fact 99 does not exist on purpose: it must be left out. So must a promotion when none was asked for.
      ideas: [['introduction', 'Meet the product'], ['educational', 'How to choose one'], ['lifestyle', 'Show it at home'], ['promotional', prompt.includes('OFFER, confirmed') ? 'Tell them about the offer' : 'INVENTED OFFER']].map(([type, title], i) => ({ type, title: prompt.includes('which the owner has seen') ? `${title}, another way` : title, angle: `Stand-in idea ${i + 1} about: ${brief}`, why: 'It says something true about the shop.', facts: [i + 1, 99] }))
    }
  },
  hashtags(prompt) {
    // A forbidden word on purpose: it must be left out.
    return { hashtags: [`never${prompt.match(/Words that are never used:\n- (.+)/)?.[1] ?? ''}`, 'OtherOne', 'OtherTwo'] }
  },
  posts(prompt) {
    const networks = [...prompt.matchAll(/^- (instagram|facebook|threads|x|linkedin|pinterest): /gm)].map(m => m[1])
    const country = prompt.match(/^Country: (.*)$/m)[1]
    const never = prompt.match(/Words that are never used:\n- (.+)/)?.[1]
    const again = prompt.includes('Your last version broke a rule')
    const offer = prompt.match(/^OFFER, confirmed by the owner: (.*)$/m)?.[1]
    const wish = prompt.match(/<OWNER_ASKS>\n(.*)\n/)?.[1]
    if (country === 'Vietnam') throw new Error('The stand-in AI fails for Vietnam on purpose.')
    return {
      posts: networks.map(network => ({
        network, hashtags: ['StandIn', country.replace(/\s/g, '')],
        // The first try on Facebook uses a forbidden word, and X names a price nobody gave: both must be noticed.
        text: `${network === 'pinterest' ? `Stand-in title for ${country}\n\n` : ''}Stand-in post for ${network} in ${country}.${wish ? ` Asked for: ${wish}.` : ''}${network === 'facebook' && never && !again && never !== '(none)' ? ` So ${never}!` : ''}${network === 'x' ? ' Only $999.' : ''}${offer ? ` ${offer}` : ''}`,
        doubt: network === 'threads' ? 'Is the shop open on Friday?' : ''
      }))
    }
  }
}

/** A picture request has no answer form: it gets a plain picture back, in the shape it asked for. */
async function picture(body) {
  const { default: sharp } = await import('sharp')
  const [w, h] = body.image_config.aspect_ratio.split(':').map(Number)
  const width = 900, height = Math.round(900 * h / w)
  const given = Array.isArray(body.messages.at(-1).content)
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><rect width="100%" height="100%" fill="${given ? '#c4b5fd' : '#fde68a'}"/><text x="50%" y="50%" font-size="60" text-anchor="middle" font-family="sans-serif">Stand-in picture</text></svg>`
  return `data:image/png;base64,${(await sharp(Buffer.from(svg)).png().toBuffer()).toString('base64')}`
}

globalThis.fetch = async (input, init) => {
  const url = new URL(typeof input === 'string' || input instanceof URL ? input : input.url)
  if (url.hostname !== 'openrouter.ai') return real(input, init)
  const body = JSON.parse(init?.body ?? '{}')
  const name = body.response_format?.json_schema?.name
  const content = body.messages?.at(-1)?.content
  const prompt = typeof content === 'string' ? content : (content ?? []).map(p => p.text ?? '').join('\n')
  await new Promise(done => setTimeout(done, 1500))
  if (body.modalities?.includes('image')) {
    console.log('[fake-ai] made a picture')
    return Response.json({ choices: [{ message: { images: [{ image_url: { url: await picture(body) } }] } }], usage: { cost: 0, prompt_tokens: 0, completion_tokens: 0 } })
  }
  if (!answers[name]) return Response.json({ error: { message: `The stand-in AI has no answer for "${name}".` } }, { status: 400 })
  let answer
  try { answer = answers[name](prompt) } catch (err) { return Response.json({ error: { message: err.message } }, { status: 500 }) }
  console.log(`[fake-ai] answered "${name}"`)
  return Response.json({ choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(answer) } }], usage: { cost: 0, prompt_tokens: 0, completion_tokens: 0 } })
}
