// Checks how posts are written and checked, without any AI: what the AI is told, what happens to its answer, and which
// mistakes in a post are noticed.
//   npm run test:campaigns
import { build } from 'esbuild'
import { pathToFileURL } from 'node:url'
import { mkdtempSync, readdirSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import assert from 'node:assert/strict'

const dir = mkdtempSync(join(tmpdir(), 'campaigns-'))
async function load(contents, name) {
  const outfile = join(dir, `${name}.mjs`)
  await build({ stdin: { contents, resolveDir: process.cwd(), loader: 'ts' }, bundle: true, format: 'esm', platform: 'node', outfile, logLevel: 'error' })
  return import(pathToFileURL(outfile).href)
}
Object.assign(globalThis, { phrase: s => s })
const c = await load("export * from './shared/utils/campaigns.ts'; export { socialLength, replaceHashtags } from './shared/utils/socialNetworks.ts'; export * from './shared/utils/schemas.ts'", 'rules')
const w = await load("export * from './server/services/ai/postWriter.ts'; export { picturePrompt, makePicture } from './server/services/ai/picture.ts'; export * from './server/services/ai/productReader.ts'", 'writer')

// ---------- Finding a word ----------
for (const [text, word, there] of [
  ['A cheap candle', 'cheap', true], ['A CHEAP candle', 'cheap', true], ['Cheaper than before', 'cheap', false], ['The start', 'art', false], ['start of art', 'art', true],
  ['最便宜的蠟燭', '便宜', true], ['100% natural', '100%', true], ['ＣＨＥＡＰ', 'cheap', true], ['買cheap蠟燭', 'cheap', true], ['anything', ' ', false]
]) assert.equal(c.hasWord(text, word), there, `${word} in "${text}"`)

// ---------- Numbers ----------
assert.deepEqual(c.numbersIn('HK$1,280 or 1 280, 2.50 and ２０ on https://a.example/999'), ['1280', '2.5', '20'])
assert.deepEqual(c.numbersIn('1,2 and 3'), ['1', '2', '3'])

// ---------- Checking a post ----------
const rules = { neverWords: ['cheap'], keep: ['LUMI Home'], noEmoji: true, known: 'Cedar candle: 180 g, HK$ 1,280' }
const check = (text, network = 'x', r = rules) => c.checkPost(network, text, r).map(p => [p.stop, p.text])
assert.deepEqual(check('Our cedar candle, 180 g for $1280. Get 3.'), [], 'what is known and small counts are fine')
assert.deepEqual(check('So cheap!'), [[true, '"cheap" is on your list of words you never use.']])
assert.deepEqual(check('From lumi home'), [[false, 'Write "LUMI Home" exactly like this, as in your rules.']])
assert.deepEqual(check('Now $99, 50% off'), [[false, 'Not in your facts or your brief: 99, 50. Is it right?']])
assert.deepEqual(check('Hello 🕯️'), [[false, 'Your brand uses no emoji, and this post has one.']])
assert.deepEqual(check('Hello 🕯️', 'x', { ...rules, noEmoji: false }), [])
assert.equal(check('蠟'.repeat(141))[0][0], true, 'on X a Chinese character counts double')
assert.deepEqual(check('蠟'.repeat(141), 'threads'), [])
assert.equal(c.campaignTitle('Our new gift set. It costs $280.\nMore'), 'Our new gift set.')
assert.equal(c.campaignTitle('新禮盒上市。只要 $280'), '新禮盒上市。')
assert.ok([...c.campaignTitle('a'.repeat(300))].length <= 60)
console.log('✓ forbidden words, wrong names, unknown numbers, emoji and length are noticed, in every script')

// ---------- What a form may send ----------
const id = '11111111-1111-4111-8111-111111111111'
assert.equal(c.campaignSchema.parse({ brandId: id, brief: 'x' }).link, null)
assert.equal(c.campaignSchema.parse({ brandId: id, brief: 'x', link: 'shop.example/a' }).link, 'https://shop.example/a')
assert.equal(c.campaignSchema.safeParse({ brandId: id, brief: ' ' }).success, false, 'words or photos')
assert.equal(c.campaignSchema.parse({ brandId: id, photos: true }).brief, '')
const typedReport = { what: 'A candle', packaging: '', label: '', features: ['Round', ' ', 'Round'], style: '', points: ['Neat'], audience: '' }
assert.deepEqual(c.campaignChangeSchema.parse({ product: typedReport }).product.features, ['Round'], 'empty and double lines are left out')
assert.equal(c.campaignChangeSchema.safeParse({ product: { ...typedReport, points: Array.from({ length: 7 }, (_, i) => `Point ${i}`) } }).success, false)
assert.equal(c.campaignChangeSchema.parse({ product: { ...typedReport, known: [{ text: 'Made up', source: null }] } }).product.known, undefined, 'nobody can send a "known" line')
assert.equal(c.campaignSchema.safeParse({ brandId: id, brief: 'x', link: 'javascript:alert(1)' }).success, false)
assert.deepEqual(c.campaignChangeSchema.parse({ idea: null }), { idea: null }, 'what is not sent does not change')
assert.deepEqual(c.campaignChangeSchema.parse({ link: '' }), { link: null })
assert.equal(c.campaignChangeSchema.safeParse({}).success, false)
assert.deepEqual(c.writePostsSchema.parse({ markets: [id, id], networks: ['x', 'instagram', 'x'] }), { markets: [id], networks: ['instagram', 'x'] })
assert.equal(c.writePostsSchema.safeParse({ markets: [id], networks: ['tiktok'] }).success, false)

// ---------- What the AI is told ----------
const market = { id: 'm', country: 'HK', language: 'zh-TW', cantonese: false, formality: 'polite', audience: '', words: '', callToAction: '私訊我們', hashtags: '', avoid: 'No snow' }
const brain = {
  brand: { name: 'LUMI', description: 'Candles', parts: [] }, audience: 'Couples', difference: '', howToBuy: 'By message', tones: ['calm'], emoji: 'none', voiceNotes: '', samples: ['A post we like'],
  facts: [{ kind: 'product', title: 'Cedar candle', details: '180 g\nHK$ 280' }, { kind: 'fact', title: 'Poured in Hong Kong', details: '' }],
  rules: [{ kind: 'never_word', text: 'cheap' }, { kind: 'never_claim', text: 'helps you sleep' }, { kind: 'keep', text: 'LUMI Home' }, { kind: 'always', text: 'Say delivery is free' }], markets: [market]
}
const campaign = { brief: 'The new gift set', confirmed: '', product: null, link: 'https://lumi.example/gift', idea: { title: 'At home', angle: 'Show the table', why: '', facts: [] } }
const prompt = w.postsPrompt(brain, market, campaign, ['instagram', 'x'])
for (const part of ['1. Cedar candle: 180 g; HK$ 280', 'cheap', 'helps you sleep', 'LUMI Home', 'Say delivery is free', 'A post we like', '私訊我們', 'No snow', 'The new gift set', 'At home. Show the table', '- instagram: ', '- x: ', 'no spoken Cantonese', 'none at all']) assert.ok(prompt.includes(part), part)
assert.ok(!prompt.includes('- facebook: ') && !prompt.includes('POST_NOW'))
assert.match(w.postsPrompt(brain, { ...market, cantonese: true }, campaign, ['x']), /spoken Cantonese, 廣東話口語/)
assert.match(w.postsPrompt(brain, market, campaign, ['x']), /About 100 characters, never more than 110/, 'half as many on X in Chinese')
assert.match(w.postsPrompt(brain, { ...market, language: 'en' }, campaign, ['x']), /About 200 characters/)
assert.match(w.postsPrompt(brain, { ...market, country: 'CN', language: 'zh-CN' }, campaign, ['x']), /Simplified Chinese/)
const redo = w.postsPrompt(brain, market, campaign, ['x'], { now: 'Old text', wish: 'shorter' })
assert.ok(redo.includes('<POST_NOW>\nOld text') && redo.includes('<OWNER_ASKS>\nshorter'))
assert.equal(w.factLines({ facts: Array.from({ length: 200 }, () => ({ title: 'a'.repeat(100), details: 'b'.repeat(1000) })) }).length, 21, 'a very long list is cut')
assert.match(w.picturePrompt('On a table', brain.brand, true), /exactly as it is/)
assert.match(w.picturePrompt('On a table', brain.brand, false), /Do not show a packaged product/)
console.log('✓ the AI gets the facts, the rules, the market and each network\'s own length')

// ---------- What is done with its answer. The AI is a list of prepared answers here ----------
const asked = [], recorded = []
let answers = []
Object.assign(globalThis, {
  useRuntimeConfig: () => ({ openrouterApiKey: 'none' }), recordUsage: async (u) => { recorded.push(u) },
  loggedFetch: async (_, __, init) => {
    const body = JSON.parse(init.body)
    asked.push(body)
    const next = answers.shift()
    return Response.json(next.images ? { choices: [{ message: next }], usage: { cost: 0.04 } } : { choices: [{ message: { content: JSON.stringify(next) } }], usage: { cost: 0.01 } })
  }
})
const post = (network, text, extra = {}) => ({ network, text, hashtags: [], doubt: '', ...extra })
answers = [{ posts: [post('X', 'Our gift set https://bad.example #one', { hashtags: ['#Lumi', 'gift set'] }), post('instagram', 'Hello', { doubt: 'Is it open?' }), post('tiktok', 'Not asked for')] }]
let posts = await w.writePosts(brain, market, campaign, ['instagram', 'x'])
assert.deepEqual(posts.map(p => p.network), ['instagram', 'x'], 'only what was asked for, in our order')
assert.ok(posts[1].text.includes('https://lumi.example/gift') && !posts[1].text.includes('bad.example') && posts[1].text.includes('#Lumi'), posts[1].text)
assert.ok(!posts[0].text.includes('http'), 'no link on Instagram')
assert.equal(posts[0].doubt, 'Is it open?')
assert.equal(asked.length, 1)

answers = [{ posts: [post('x', 'So cheap'), post('threads', 'Fine')] }, { posts: [post('x', 'So nice')] }]
posts = await w.writePosts(brain, market, campaign, ['threads', 'x'])
assert.deepEqual(posts.map(p => p.text.split('\n')[0]), ['Fine', 'So nice'], 'a post that breaks a rule is asked for once more, the other stays')
const second = asked.at(-1).messages.at(-1).content
assert.ok(second.includes('"cheap" is on your list') && !second.includes('- threads: '))
answers = [{ posts: [post('x', 'So cheap')] }, { posts: [post('x', 'Still cheap')] }]
posts = await w.writePosts(brain, market, campaign, ['x'])
assert.equal(asked.length, 5, 'not a third time')
assert.equal(c.checkPost('x', posts[0].text, w.postRules(brain, campaign.brief))[0].stop, true, 'and then the owner is told')

answers = [{ picture_shows: 'A candle', ideas: [{ type: 'promotional', title: 'Half price', angle: 'a', why: 'w', facts: [] }, { type: 'Lifestyle', title: 'Two', angle: 'b', why: '', facts: [] }, { type: 'introduction', title: 'One', angle: 'a', why: 'w', facts: [2, 2, 99, 0] }, { type: 'introduction', title: 'Again', angle: 'a', why: '', facts: [] }, { type: 'educational', title: '', angle: 'a', why: '', facts: [] }] }]
const made = await w.writeIdeas(brain, { brief: 'New set', confirmed: '', product: null, offer: '', offer_ends: null }, 'Japanese', null, ['introduction', 'educational', 'lifestyle'])
assert.deepEqual(made, { ideas: [{ type: 'introduction', title: 'One', angle: 'a', why: 'w', facts: ['Poured in Hong Kong'] }, { type: 'lifestyle', title: 'Two', angle: 'b', why: '', facts: [] }], shows: '' }, 'one of each kind in our order; a fact that does not exist, and a promotion nobody asked for, are dropped')
assert.ok(!asked.at(-1).messages.at(-1).content.includes('- promotional: '))
assert.match(asked.at(-1).messages.at(-1).content, /Write in Japanese/)
assert.ok(recorded.every(u => u.ok && u.section === 'content') && recorded.length === asked.length, 'every request is recorded with its cost')
console.log('✓ links, hashtags and rules are put right by us, and a made-up fact is dropped')

// ---------- The report on the photos of a product ----------
const said = { title: ' Cedar candle ', what: 'Looks like a candle.', packaging: 'A glass jar', label: 'LUMI 250 ml', features: ['White lid', 'Burns 40 hours', '3 wicks'], style: 'Warm', facts: [1, 99, 1, 0], points: [{ text: 'Weighs 180 g', facts: [1] }, { text: 'Fits 250 ml', facts: [99] }, { text: 'Only $99', facts: [1] }], audience: 'People at home', check: ['What is it made of?', ''] }
const shots = [{ id: 'p1', url: 'https://files.example/1.jpg' }, { id: 'p2', url: 'https://files.example/2.jpg' }]
answers = [said]
const { report, title } = await w.readProduct({ ...brain, facts: brain.facts.map((f, i) => ({ ...f, sourceUrl: i ? null : 'https://lumi.example/cedar' })) }, { brief: '', confirmed: '', product: null }, 'English', shots)
assert.equal(title, 'Cedar candle')
assert.deepEqual(report.known, [{ text: 'Cedar candle: 180 g; HK$ 280', source: 'https://lumi.example/cedar' }], 'known: only real lines of the brand, word for word, with their page')
assert.deepEqual(report.features, ['White lid', '3 wicks'], 'a number that is nowhere is left out')
assert.deepEqual(report.points, [{ text: 'Weighs 180 g', known: true }, { text: 'Fits 250 ml', known: false }], 'a point is only "known" with a real fact, and an invented price is dropped')
assert.deepEqual([report.check, report.photos], [['What is it made of?'], ['p1', 'p2']])
const shown = asked.at(-1).messages.at(-1).content
assert.deepEqual(shown.filter(p => p.type === 'image_url').map(p => p.image_url.url), shots.map(p => p.url), 'every photo is sent')
answers = [{ ...said, what: '', features: [] }]
await assert.rejects(w.readProduct(brain, { brief: '', confirmed: '', product: null }, 'English', shots), /nothing we could use/)
const fixed = c.correctReport(report, { ...typedReport, points: ['Weighs 180 g', 'Weighs nothing'] })
assert.deepEqual([fixed.points, fixed.known, fixed.what], [[{ text: 'Weighs 180 g', known: true }, { text: 'Weighs nothing', known: false }], report.known, 'A candle'], 'a changed point loses its proof')

const about = { ...campaign, brief: '', confirmed: 'It holds 250 ml', product: report }
const withPhotos = w.postsPrompt(brain, market, about, ['x'])
const [briefPart, photoPart] = [withPhotos.match(/<BRIEF>([\s\S]*?)<\/BRIEF>/)[1], withPhotos.match(/<PRODUCT_PHOTOS>([\s\S]*?)<\/PRODUCT_PHOTOS>/)[1]]
assert.ok(briefPart.includes('It holds 250 ml') && !briefPart.includes('White lid') && photoPart.includes('White lid') && !photoPart.includes('It holds'), 'what is seen never stands with what is true')
const loud = text => c.checkPost('x', text, w.postRules(brain, w.ownerWords(about))).map(p => p.text)
assert.deepEqual(loud('250 ml'), [], 'what the owner confirms is known')
assert.match(c.checkPost('x', '250 ml', w.postRules(brain, w.ownerWords({ ...about, confirmed: '' })))[0].text, /250/, 'what is only read on the photo is not')
console.log('✓ what is seen and what is known are never mixed, and made-up numbers are dropped')

// ---------- The four kinds, and the offer ----------
const deal = { ...campaign, offer: 'Buy two, get one free', offer_ends: '2027-01-15' }
const kindOf = (type, more = {}) => w.postsPrompt(brain, market, { ...deal, ...more, idea: { type, title: 'T', angle: 'A', why: '', facts: [] } }, ['x'])
assert.match(kindOf('promotional'), /<BRIEF>[\s\S]*OFFER, confirmed by the owner: Buy two, get one free Last day: 2027-01-15\.[\s\S]*<\/BRIEF>/)
for (const type of ['introduction', 'educational', 'lifestyle']) assert.ok(!kindOf(type).includes('Buy two') && kindOf(type).includes('name no offer'), `${type}: no word of the offer`)
assert.ok(!w.postsPrompt(brain, market, deal, ['x']).includes('Buy two'), 'nor without an idea')
assert.ok(!kindOf('lifestyle').includes('common knowledge about') && kindOf('educational').includes('common knowledge about'), 'common knowledge only where it is allowed')
assert.match(w.ideasPrompt(brain, deal, 'English', false, c.CAMPAIGN_TYPE_IDS), /- promotional: [\s\S]*/)
assert.ok(w.ideasPrompt(brain, deal, 'English', false, c.CAMPAIGN_TYPE_IDS).includes('Buy two') && !w.ideasPrompt(brain, deal, 'English', false, ['lifestyle']).includes('Buy two'))
answers = [{ posts: [post('x', 'Cedar smells of wood.'), post('threads', 'Trim the wick.', { doubt: 'How long?' })] }]
posts = await w.writePosts(brain, market, { ...campaign, idea: { type: 'educational', title: 'T', angle: 'A', why: '', facts: [] } }, ['threads', 'x'])
assert.deepEqual(posts.map(p => p.doubt), ['How long?', 'Is what this post explains right?'], 'an educational post always asks for a look, so "Approve all" leaves it out')

assert.equal(c.offerOver(null, 'HK', Date.parse('2099-01-01T00:00:00Z')), false)
assert.deepEqual([c.offerOver('2027-01-15', 'HK', Date.parse('2027-01-15T15:59:59Z')), c.offerOver('2027-01-15', 'HK', Date.parse('2027-01-15T16:00:00Z'))], [false, true], 'the last day ends at midnight in Hong Kong')
assert.deepEqual(['JP', 'HK', 'TH'].map(x => c.offerOver('2027-01-15', x, Date.parse('2027-01-15T15:30:00Z'))), [true, false, false], 'and an hour earlier in Japan')
const promo = { promotes: true, country: 'HK', plannedAt: null }, at = Date.parse('2027-01-10T00:00:00Z')
const stops = (p, offer, now = at) => c.offerChecks(p, offer, now).map(x => x.stop)
assert.deepEqual([stops(promo, { ends: '2027-01-15' }), stops(promo, { ends: null }), stops({ ...promo, promotes: false }, null)], [[], [], []])
for (const [what, got] of [['no offer', stops(promo, null)], ['an offer that is over', stops(promo, { ends: '2027-01-15' }, Date.parse('2027-01-16T00:00:00Z'))], ['planned too late', stops({ ...promo, plannedAt: '2027-01-16T02:00:00Z' }, { ends: '2027-01-15' })]]) assert.deepEqual(got, [true], what)
assert.equal(c.campaignOfferSchema.safeParse({ text: '20% off', ends: '' }).success, false, 'no offer without the tick')
assert.equal(c.campaignOfferSchema.safeParse({ text: '20% off', ends: '2027-02-30', confirmed: true }).success, false)
assert.deepEqual(c.campaignOfferSchema.parse({ text: ' 20% off ', confirmed: true }), { text: '20% off', ends: null, confirmed: true })
assert.deepEqual([c.campaignIdeasSchema.parse({}).type, c.campaignIdeasSchema.safeParse({ type: 'viral' }).success], [null, false])
assert.equal(c.campaignChangeSchema.parse({ title: 'x', offer: '90% off' }).offer, undefined, 'an offer cannot come in by the side door')
console.log('✓ a promotion needs a confirmed offer that is still running, and no other kind names it')

// ---------- Another tone, other hashtags, a picture of its own ----------
assert.equal(c.replaceHashtags('threads', 'Our #cedar set.\n\nhttps://a.example/b\n\n#One #Two', ['#New', 'Second']), 'Our #cedar set.\n\nhttps://a.example/b\n\n#New', 'only the hashtags at the end, and as many as the network takes')
assert.equal(c.replaceHashtags('x', '新禮盒上市。\n\n#蠟燭 ＃香港', ['禮物', '家居', 'third']), '新禮盒上市。\n\n#禮物 #家居')
assert.equal(c.replaceHashtags('x', 'a'.repeat(275), ['abc', 'def']), 'a'.repeat(275), 'hashtags that do not fit are left out, the text is never cut')
assert.equal(c.replaceHashtags('x', 'a'.repeat(272), ['abc', 'def']), `${'a'.repeat(272)}\n\n#abc`)
answers = [{ hashtags: ['CheapCandles', 'cheap', '#LumiHome', 'Gift set'] }]
assert.equal(await w.writeHashtags(brain, market, 'instagram', 'So nice.\n\n#Old'), 'So nice.\n\n#LumiHome #Giftset', 'no forbidden word in a hashtag either')
assert.ok(asked.at(-1).messages.at(-1).content.includes('So nice.\n\n#Old'))
answers = [{ hashtags: ['cheap'] }]
await assert.rejects(w.writeHashtags(brain, market, 'x', 'So nice.'), /no hashtag/)
assert.deepEqual(c.postWishSchema.parse({}), { wish: '', tweak: null })
assert.equal(c.postWishSchema.safeParse({ tweak: 'louder' }).success, false)
assert.equal(c.networkPictureSchema.safeParse({ network: 'tiktok', pictureId: null }).success, false)
assert.equal(c.networkPictureSchema.safeParse({ network: 'x' }).success, false, 'no picture is said, not forgotten')
const own = { picture: 'campaign', networkPictures: { x: 'wide' } }
assert.deepEqual([c.pictureFor(own, 'x'), c.pictureFor(own, 'instagram'), c.pictureFor({ picture: null, networkPictures: {} }, 'x')], ['wide', 'campaign', null])
console.log('✓ other hashtags never touch the text, and a network without its own picture has the campaign\'s')

// ---------- LinkedIn and Pinterest ----------
assert.deepEqual(c.pinParts('Cedar candle gift\n\nPoured by hand.\n\n#Candle'), { title: 'Cedar candle gift', body: 'Poured by hand.\n\n#Candle' })
assert.deepEqual(c.pinParts(' Only one line '), { title: '', body: 'Only one line' }, 'one line is the text, not the title')
assert.equal(check(`${'a'.repeat(101)}\n\nText`, 'pinterest')[0][0], true, 'a title the network does not take stops the post')
assert.deepEqual([check(`${'a'.repeat(100)}\n\nText`, 'pinterest'), check('a'.repeat(101), 'pinterest'), check(`${'a'.repeat(101)}\n\nText`, 'linkedin')], [[], [], []])
answers = [{ posts: [post('linkedin', 'For your team'), post('pinterest', 'Cedar candle gift\n\nPoured by hand.', { hashtags: ['candle'] })] }]
posts = await w.writePosts(brain, market, campaign, ['linkedin', 'pinterest'])
assert.ok(posts[0].text.endsWith('https://lumi.example/gift'), 'the link stands in a LinkedIn post')
assert.equal(posts[1].text, 'Cedar candle gift\n\nPoured by hand.\n\n#candle', 'a pin has its own box for the link')
assert.ok(c.FIRST_POST_NETWORKS.every(n => c.POST_NETWORK_IDS.includes(n)) && !c.FIRST_POST_NETWORKS.includes('pinterest'), 'a person adds the new ones')
const sqlList = readFileSync('supabase/migrations/20270301000100_linkedin_pinterest.sql', 'utf8').match(/network in \(([^)]*)\)/g)
assert.deepEqual(sqlList.map(l => [...l.matchAll(/'(\w+)'/g)].map(m => m[1])), [[...c.POST_NETWORK_IDS], [...c.POST_NETWORK_IDS]], 'the database takes the same networks')
console.log('✓ a pin has a title that fits and no link in its text, and LinkedIn has the link')

// ---------- Templates ----------
assert.equal(c.doubtText(c.COPIED_POST), c.COPIED_POST, 'not as if the AI had asked')
assert.equal(c.doubtText('Is it open?'), 'The AI asks you to check: Is it open?')
assert.deepEqual(c.useTemplateSchema.parse({}), { brief: '', link: null, posts: false })
assert.equal(c.useTemplateSchema.safeParse({ link: 'javascript:alert(1)' }).success, false)
assert.equal(c.saveTemplateSchema.safeParse({ title: ' ' }).success, false)

// ---------- Pictures ----------
answers = [{ images: [{ image_url: { url: `data:image/png;base64,${Buffer.from('picture').toString('base64')}` } }] }, { images: [] }]
assert.equal((await w.makePicture('Prompt', 'portrait', Buffer.from('photo'))).toString(), 'picture')
assert.equal(asked.at(-1).image_config.aspect_ratio, '4:5')
assert.equal(asked.at(-1).messages[0].content[1].image_url.url, `data:image/jpeg;base64,${Buffer.from('photo').toString('base64')}`)
assert.deepEqual([recorded.at(-1).step, recorded.at(-1).costUsd, recorded.at(-1).ok], ['post_picture', 0.04, true])
await assert.rejects(w.makePicture('Prompt', 'square', null), /no picture/)
assert.deepEqual([recorded.at(-1).costUsd, recorded.at(-1).ok], [0.04, false], 'what a failure cost is recorded too')
console.log('✓ a picture keeps its shape, and its cost is recorded, also when it fails')

// ---------- The routes ----------
const routes = readdirSync('server/api/campaigns', { recursive: true, withFileTypes: true }).filter(f => f.isFile()).map(f => join(f.parentPath, f.name))
assert.equal(routes.length, 24)
for (const file of routes) {
  const text = readFileSync(file, 'utf8')
  if (/\.get\.ts$/.test(file)) assert.match(text, /await requireMember\(event\)/, file)
  else {
    // Confirming an offer is an approval: it needs that power.
    assert.match(text, /[\\/]offer[\\/]/.test(file) ? /=> \{\r?\n {2}const ws = await requirePostApprover\(event\)/ : /=> \{\r?\n {2}const ws = await requirePostEditor\(event\)/, `${file}: the permission comes first`)
    assert.match(text, /rateLimit\(event/, file)
  }
}
for (const file of ['server/services/campaigns.service.ts', 'server/services/brandPictures.service.ts', 'server/services/campaignTemplates.service.ts']) {
  for (const query of readFileSync(file, 'utf8').replace(/\r\n/g, '\n').split(/(?=\.from\('(?:campaigns|campaign_photos|campaign_network_pictures|campaign_templates|brand_posts|brand_pictures|brand_markets)'\))/).slice(1)) assert.match(query.split(/\n {2,4}(?:if|return|const) /)[0], /workspace_id/, `${file}: ${query.slice(0, 120)}`)
}
// A job must be read before what it makes, or it can be "done" in an answer that does not have its result yet.
for (const [file, name, job, result] of [['campaigns', 'getCampaign', "lastJob('product')", ".from('campaigns')"], ['campaigns', 'getCampaign', "lastJob('posts')", ".from('brand_posts')"], ['brandReading', 'getReading', ".from('brand_ai_jobs')", ".from('brand_suggestions')"]]) {
  const body = readFileSync(`server/services/${file}.service.ts`, 'utf8').split(`export async function ${name}(`)[1].split(/\r?\n}\r?\n/)[0]
  assert.ok(body.includes(job) && body.indexOf(job) < body.lastIndexOf('await', body.indexOf(result)), `${name}: ${job} before ${result}`)
}
console.log('✓ every change asks for the permission first, and every query names the workspace')
