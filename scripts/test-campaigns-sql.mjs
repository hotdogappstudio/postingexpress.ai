// Tries the campaign tables against the real database, inside one transaction that is ALWAYS rolled back, so nothing
// is kept. If the migration is already applied it is skipped and the tables are tested as they are.
// What it is for: a campaign, its picture and its posts never cross from one brand or account to another, and a
// draft a person changed is never written over.
//   npm run test:campaigns-sql
import { readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
import postgres from 'postgres'

const url = process.env.SUPABASE_DB_URL
if (!url || url.includes('YOUR-')) {
  console.error('Set SUPABASE_DB_URL in .env (see npm run db:migrate).')
  process.exit(1)
}
const file = name => readFile(new URL(`../supabase/migrations/${name}.sql`, import.meta.url), 'utf8')
const [body, photosBody, offerBody] = [await file('20270223000100_campaigns'), await file('20270225000100_campaign_product'), await file('20270226000100_campaign_offer')]
const staysBody = await file('20270226000200_campaign_idea_stays')
const networkBody = await file('20270227000100_network_pictures')
const templateBody = await file('20270228000100_campaign_templates')
const rightsBody = await file('20270228000200_account_delete_with_pictures')
const moreBody = await file('20270301000100_linkedin_pinterest')
const sql = postgres(url, { ssl: 'require', max: 1, onnotice: () => {} })
class Rollback extends Error {}
const TABLES = ['brand_pictures', 'campaigns', 'campaign_photos', 'campaign_network_pictures', 'campaign_templates', 'brand_posts']

try {
  await sql.begin(async (tx) => {
    if ((await tx`select to_regclass('public.campaigns') is not null as applied`)[0].applied) console.log('· migration already applied, testing the tables as they are')
    else {
      await tx.unsafe(body)
      console.log('✓ migration runs')
    }
    if (!(await tx`select to_regclass('public.campaign_photos') is not null as applied`)[0].applied) {
      await tx.unsafe(photosBody)
      console.log('✓ the migration with the photos runs')
    }
    if (!(await tx`select 1 from information_schema.columns where table_schema = 'public' and table_name = 'campaigns' and column_name = 'offer'`).length) {
      await tx.unsafe(offerBody)
      console.log('✓ the migration with the offer runs')
    }
    await tx.unsafe(staysBody)
    if (!(await tx`select to_regclass('public.campaign_network_pictures') is not null as applied`)[0].applied) {
      await tx.unsafe(networkBody)
      console.log('✓ the migration with the pictures of a network runs')
    }
    if (!(await tx`select to_regclass('public.campaign_templates') is not null as applied`)[0].applied) {
      await tx.unsafe(templateBody)
      console.log('✓ the migration with the templates runs')
    }
    await tx.unsafe(rightsBody)
    await tx.unsafe(moreBody)
    const fails = async (fn) => {
      try { await tx.savepoint(fn) } catch (err) { return err }
      return assert.fail('this should have been refused')
    }
    const become = async (db, role, userId) => {
      await db`select set_config('request.jwt.claims', ${JSON.stringify(userId ? { sub: userId, role } : { role })}, true)`
      await db.unsafe(`set local role ${role}`)
    }
    const user = async name => (await tx`insert into auth.users (id, email, raw_user_meta_data) values (gen_random_uuid(), ${`campaign-test-${name}@example.invalid`}, '{}') returning id`)[0].id
    const [ana, ben] = [await user('ana'), await user('ben')]
    const spaces = await tx`select id, account_id from public.workspaces where account_id in (${ana}, ${ben})`
    const [anas, bens] = [ana, ben].map(id => spaces.find(s => s.account_id === id).id)
    const brandOf = async (space, name, by) => (await tx`select id from public.add_brand(${space}, ${name}, null, '', ${by}, 9)`)[0].id
    const [lumi, tea, bensBrand] = [await brandOf(anas, 'Lumi', ana), await brandOf(anas, 'Tea', ana), await brandOf(bens, 'Lumi', ben)]
    const market = async (space, brand, country, language) => (await tx`select id from public.add_brand_market(${space}, ${brand}, ${country}, ${language}, 9)`)[0].id
    const [hk] = [await market(anas, lumi, 'HK', 'zh-TW'), await market(anas, lumi, 'JP', 'ja')]
    const bensHk = await market(bens, bensBrand, 'HK', 'zh-TW')

    const picture = async (space, brand, name, db = tx) => (await db`insert into public.brand_pictures (brand_id, workspace_id, path, width, height, source) values (${brand}, ${space}, ${name}, 900, 900, 'upload') returning id`)[0].id
    const campaign = async (space, brand, { pic = null, db = tx } = {}) => (await db`insert into public.campaigns (brand_id, workspace_id, title, brief, picture_id) values (${brand}, ${space}, 'Gift set', 'Our new gift set', ${pic}) returning id`)[0].id
    const lumiPic = await picture(anas, lumi, 'a/1.jpg')
    const gift = await campaign(anas, lumi, { pic: lumiPic })
    const bensPic = await picture(bens, bensBrand, 'b/1.jpg')
    const bensGift = await campaign(bens, bensBrand, { pic: bensPic })
    const post = (space, brand, camp, { mk = null, country = 'HK', language = 'zh-TW', network = 'x', db = tx } = {}) => db`insert into public.brand_posts (brand_id, workspace_id, campaign_id, market_id, country, language, network, text) values (${brand}, ${space}, ${camp}, ${mk}, ${country}, ${language}, ${network}, 'Hello') returning id`

    // ---------- Everything of a post belongs to one brand ----------
    for (const [what, fn] of [
      ['a picture on another account\'s brand', s => picture(anas, bensBrand, 'c/1.jpg', s)],
      ['a campaign on another account\'s brand', s => campaign(anas, bensBrand, { db: s })],
      ['a campaign with the picture of another account', s => campaign(anas, lumi, { pic: bensPic, db: s })],
      ['a campaign with the picture of another brand', s => campaign(anas, tea, { pic: lumiPic, db: s })],
      ['a post in another account\'s campaign', s => post(anas, lumi, bensGift, { db: s })],
      ['a post in another brand\'s campaign', s => post(anas, tea, gift, { db: s })],
      ['a post for another account\'s market', s => post(anas, lumi, gift, { mk: bensHk, db: s })]
    ]) assert.equal((await fails(fn)).code, '23503', what)
    console.log('✓ a campaign, its picture, its market and its posts are always of one brand')

    // ---------- Ideas ----------
    const start = (brand, kind, { units = 1, space = anas } = {}) => tx`select * from public.start_brand_ai_job(${space}, ${brand}, ${kind}, ${units}, 50, ${tx.json({ campaign: gift })})`
    const job = async id => (await tx`select status, units, result from public.brand_ai_jobs where id = ${id}`)[0]
    const [ideasJob] = await start(lumi, 'ideas')
    const ideas = n => Array.from({ length: n }, (_, i) => ({ title: `Idea ${i}`, angle: 'a', why: 'w', facts: [] }))
    const finishIdeas = (id, camp, list) => tx`select public.finish_campaign_ideas(${id}, ${camp}, ${tx.json(list)}, 'A candle') as saved`
    assert.equal((await finishIdeas(ideasJob.id, gift, ideas(3)))[0].saved, true)
    assert.equal((await finishIdeas(ideasJob.id, gift, ideas(1)))[0].saved, false, 'a job that is closed saves nothing')
    await tx`update public.campaigns set idea = 2 where id = ${gift}`
    assert.equal((await fails(s => s`update public.campaigns set idea = 3 where id = ${gift}`)).code, '23514', 'only an idea of the list')
    const [again] = await start(lumi, 'ideas')
    await finishIdeas(again.id, gift, ideas(1))
    assert.deepEqual((await tx`select idea, jsonb_array_length(ideas) as n from public.campaigns where id = ${gift}`)[0], { idea: null, n: 1 }, 'new ideas: nothing is chosen')
    const [crossed] = await start(bensBrand, 'ideas', { space: bens })
    assert.equal((await finishIdeas(crossed.id, gift, ideas(2)))[0].saved, false, 'the job of one brand cannot fill the campaign of another')
    console.log('✓ ideas are saved once, and only one of them can be chosen')

    // ---------- Posts ----------
    const [own] = await post(anas, lumi, gift, { mk: hk, network: 'instagram' })
    await tx`update public.brand_posts set text = 'Changed by Ana' where id = ${own.id}`
    const [postsJob] = await start(lumi, 'posts', { units: 5 })
    const written = [['HK', 'zh-TW', 'instagram'], ['HK', 'zh-TW', 'x'], ['JP', 'ja', 'x']].map(([country, language, network]) => ({ country, language, network, text: `AI ${network}`, doubt: network === 'x' ? 'Sure?' : '' }))
    const finishPosts = (id, camp) => tx`select public.finish_campaign_posts(${id}, ${camp}, ${tx.json(written)}, ${tx.json([{ country: 'MY', language: 'ms' }])}) as saved`
    assert.equal((await finishPosts(postsJob.id, gift))[0].saved, true)
    const rows = await tx`select network, country, text, doubt, market_id from public.brand_posts where campaign_id = ${gift} order by country, network`
    assert.deepEqual(rows.map(r => [r.country, r.network, r.text, r.doubt]), [['HK', 'instagram', 'Changed by Ana', ''], ['HK', 'x', 'AI x', 'Sure?'], ['JP', 'x', 'AI x', 'Sure?']], 'the text of a person is never written over')
    assert.equal(rows[1].market_id, hk)
    assert.deepEqual(await job(postsJob.id), { status: 'done', units: 3, result: { campaign: gift, missed: [{ country: 'MY', language: 'ms' }] } }, 'only what was written counts')
    assert.equal((await finishPosts(postsJob.id, gift))[0].saved, false)

    const rewrite = async (was, id = own.id) => {
      const [j] = await start(lumi, 'posts')
      return (await tx`select public.finish_post_rewrite(${j.id}, ${id}, ${was}, 'New text', '') as saved`)[0].saved
    }
    assert.equal(await rewrite('Hello'), false, 'someone changed it meanwhile: theirs stays')
    assert.equal(await rewrite('Changed by Ana'), true)
    const [bensPost] = await post(bens, bensBrand, bensGift)
    assert.equal(await rewrite('Hello', bensPost.id), false, 'not the post of another account')
    await tx`delete from public.brand_markets where id = ${hk}`
    assert.deepEqual((await tx`select market_id, country, text from public.brand_posts where id = ${own.id}`)[0], { market_id: null, country: 'HK', text: 'New text' }, 'the post stays when its market goes')
    console.log('✓ posts are written once, never over the words of a person, and count for what was written')

    // ---------- Pictures ----------
    const [pictureJob] = await start(lumi, 'picture')
    const finishPicture = id => tx`select public.finish_brand_picture(${id}, 'a/ai.jpg', 900, 1125) as id`
    const [{ id: made }] = await finishPicture(pictureJob.id)
    assert.equal((await tx`select source from public.brand_pictures where id = ${made}`)[0].source, 'ai')
    assert.equal((await job(pictureJob.id)).result.picture, made)
    assert.equal((await tx`select picture_id from public.campaigns where id = ${gift}`)[0].picture_id, lumiPic, 'a picture of the AI is not used by itself')
    assert.equal((await finishPicture(pictureJob.id))[0].id, null)
    await tx`delete from public.brand_pictures where id = ${lumiPic}`
    assert.equal((await tx`select picture_id from public.campaigns where id = ${gift}`)[0].picture_id, null)
    assert.equal((await tx`select public from storage.buckets where id = 'brand-pictures'`)[0].public, false, 'the files are private')
    console.log('✓ a picture made by the AI waits until a person chooses it, and the files are private')

    // ---------- The photos of the product, and the report ----------
    const addPhoto = (space, camp, pic, db = tx) => db`select public.add_campaign_photo(${space}, ${camp}, ${pic})`
    const [bare] = await tx`insert into public.campaigns (brand_id, workspace_id, title, title_waits, brief) values (${lumi}, ${anas}, 'New campaign', true, '') returning id`
    const shots = []
    for (let i = 0; i < 6; i++) shots.push(await picture(anas, lumi, `a/shot${i}.jpg`))
    for (const pic of shots.slice(0, 5)) await addPhoto(anas, bare.id, pic)
    assert.match((await fails(s => addPhoto(anas, bare.id, shots[5], s))).message, /photos_full/, 'five and no more')
    const places = async () => (await tx`select picture_id, position from public.campaign_photos where campaign_id = ${bare.id} order by position`).map(r => r.picture_id)
    assert.deepEqual(await places(), shots.slice(0, 5))
    assert.equal((await tx`select picture_id from public.campaigns where id = ${bare.id}`)[0].picture_id, shots[0], 'the first photo is the picture of the posts')
    await tx`delete from public.campaign_photos where campaign_id = ${bare.id} and picture_id = ${shots[2]}`
    await addPhoto(anas, bare.id, shots[5])
    assert.deepEqual(await places(), [shots[0], shots[1], shots[5], shots[3], shots[4]], 'a free place is used again')
    assert.match((await fails(s => addPhoto(bens, bare.id, bensPic, s))).message, /no_campaign/, 'not in the campaign of another account')
    assert.equal((await fails(s => addPhoto(anas, gift, bensPic, s))).code, '23503', 'not the picture of another account')

    const finishProduct = async (brand, title, space = anas) => {
      const [j] = await start(brand, 'product', { space })
      return (await tx`select public.finish_campaign_product(${j.id}, ${bare.id}, ${tx.json({ what: title })}, ${title}) as saved`)[0].saved
    }
    const named = async () => (await tx`select title, product->>'what' as what from public.campaigns where id = ${bare.id}`)[0]
    assert.equal(await finishProduct(bensBrand, 'Wrong', bens), false, 'not by the job of another account')
    assert.equal(await finishProduct(lumi, 'Cedar candle'), true)
    assert.deepEqual({ ...await named() }, { title: 'Cedar candle', what: 'Cedar candle' }, 'the report names a campaign that has no name yet')
    await finishProduct(lumi, 'Another name')
    assert.deepEqual({ ...await named() }, { title: 'Cedar candle', what: 'Another name' }, 'and only once')
    await addPhoto(bens, bensGift, bensPic)
    console.log('✓ five photos at most, always of the same brand, and the report is saved once')

    // ---------- The offer ----------
    assert.equal((await fails(s => s`update public.campaigns set offer = '20% off' where id = ${gift}`)).code, '23514', 'no offer without its confirmation')
    assert.equal((await fails(s => s`update public.campaigns set offer_ends = '2027-01-15' where id = ${gift}`)).code, '23514', 'no last day without an offer')
    await tx`update public.campaigns set offer = '20% off', offer_confirmed_at = now(), offer_confirmed_by = ${ana} where id = ${gift}`
    await tx`delete from public.brand_posts where campaign_id = ${gift}`
    const [promoJob] = await tx`select * from public.start_brand_ai_job(${anas}, ${lumi}, 'posts', 1, 50, ${tx.json({ campaign: gift, promotes: true })})`
    await tx`select public.finish_campaign_posts(${promoJob.id}, ${gift}, ${tx.json([{ country: 'JP', language: 'ja', network: 'x', text: '20% off' }])}, '[]')`
    const [plainJob] = await start(lumi, 'posts')
    await tx`select public.finish_campaign_posts(${plainJob.id}, ${gift}, ${tx.json([{ country: 'JP', language: 'ja', network: 'threads', text: 'Hello' }])}, '[]')`
    const approveAll = () => tx`update public.brand_posts set approved_at = now(), approved_by = ${ana} where campaign_id = ${gift}`
    const oks = async () => (await tx`select network, promotes, approved_at is not null as ok from public.brand_posts where campaign_id = ${gift} order by network`).map(r => [r.network, r.promotes, r.ok])
    await approveAll()
    assert.deepEqual(await oks(), [['threads', false, true], ['x', true, true]], 'a post knows that it came from a promotional idea')
    await tx`update public.campaigns set offer_confirmed_at = now() where id = ${gift}`
    assert.deepEqual((await oks())[1], ['x', true, true], 'the same offer confirmed again changes nothing')
    await tx`update public.campaigns set offer_ends = '2027-01-15' where id = ${gift}`
    assert.deepEqual(await oks(), [['threads', false, true], ['x', true, false]], 'another last day: only the promotional post needs a new OK')
    await approveAll()
    await tx`update public.brand_posts set posted_at = now() where campaign_id = ${gift} and network = 'x'`
    await tx`update public.campaigns set offer = '', offer_ends = null, offer_confirmed_at = null, offer_confirmed_by = null where id = ${gift}`
    assert.deepEqual(await oks(), [['threads', false, true], ['x', true, true]], 'what is out stays as it was')
    await tx`update public.brand_posts set posted_at = null where campaign_id = ${gift}`
    const [againJob] = await start(lumi, 'posts')
    const [{ id: promoPost }] = await tx`select id from public.brand_posts where campaign_id = ${gift} and network = 'x'`
    await tx`select public.finish_post_rewrite(${againJob.id}, ${promoPost}, '20% off', 'No offer', '')`
    assert.deepEqual((await oks())[1], ['x', false, false], 'written again from another idea: it needs the offer no more')
    console.log('✓ an OK for a promotional post goes when the offer changes, and only that one')

    // ---------- A chosen idea that stays in the list stays chosen ----------
    const idea = (type, title) => ({ type, title, angle: 'a', why: '', facts: [] })
    const chosen = async () => (await tx`select idea from public.campaigns where id = ${gift}`)[0].idea
    await tx`update public.campaigns set ideas = ${tx.json([idea('introduction', 'One'), idea('promotional', 'Deal')])}, idea = 1 where id = ${gift}`
    for (const [list, want] of [[[idea('introduction', 'One'), idea('lifestyle', 'Home'), idea('promotional', 'Deal')], 2], [[idea('promotional', 'Deal two')], null]]) {
      const [j] = await start(lumi, 'ideas')
      await finishIdeas(j.id, gift, list)
      assert.equal(await chosen(), want)
    }
    console.log('✓ another idea of one kind leaves the chosen one alone')

    // ---------- A picture of its own for one network ----------
    const [wide, tall, other] = [await picture(anas, lumi, 'a/wide.jpg'), await picture(anas, lumi, 'a/tall.jpg'), await picture(anas, lumi, 'a/other.jpg')]
    const ofNetwork = (pic, network = 'x', db = tx) => db`insert into public.campaign_network_pictures (campaign_id, network, picture_id, brand_id, workspace_id) values (${gift}, ${network}, ${pic}, ${lumi}, ${anas}) on conflict (campaign_id, network) do update set picture_id = excluded.picture_id`
    const okOf = async () => (await oks()).map(r => r[2])
    for (const [what, change, want] of [
      ['a picture for X', () => ofNetwork(wide), [true, false]],
      ['the same one again', () => ofNetwork(wide), [true, true]],
      ['another one for X', () => ofNetwork(tall), [true, false]],
      ['another picture of the campaign', () => tx`update public.campaigns set picture_id = ${other} where id = ${gift}`, [false, true]],
      ['its file is deleted', () => tx`delete from public.brand_pictures where id = ${tall}`, [true, false]]
    ]) {
      await approveAll()
      await change()
      assert.deepEqual(await okOf(), want, `${what}: threads, x`)
    }
    assert.equal((await fails(s => ofNetwork(wide, 'tiktok', s))).code, '23514')
    await ofNetwork(wide)
    await tx`insert into public.campaign_network_pictures (campaign_id, network, picture_id, brand_id, workspace_id) select ${bensGift}, 'x', id, brand_id, workspace_id from public.brand_pictures where brand_id = ${bensBrand} limit 1`
    console.log('✓ another picture for one network takes away the OK of that network only')

    // ---------- Templates ----------
    await tx`insert into public.brand_markets (brand_id, workspace_id, country, language) values (${lumi}, ${anas}, 'JP', 'ja') on conflict do nothing`
    await tx`delete from public.campaign_photos where campaign_id = ${gift}`
    const keptPhotos = [await picture(anas, lumi, 'a/t1.jpg'), await picture(anas, lumi, 'a/t2.jpg'), await picture(anas, lumi, 'a/t3.jpg')]
    for (const pic of keptPhotos) await addPhoto(anas, gift, pic)
    await tx`update public.campaigns set brief = 'Weekly', link = 'https://lumi.example/a', confirmed = '180 g', picture_id = ${keptPhotos[0]}, offer = '20% off', offer_ends = '2027-01-15', offer_confirmed_at = now(), offer_confirmed_by = ${ana},
      ideas = ${tx.json([idea('introduction', 'One'), idea('lifestyle', 'Home')])}, idea = 1 where id = ${gift}`
    await approveAll()
    await tx`update public.brand_posts set planned_at = now() + interval '1 day' where campaign_id = ${gift}`
    const keep = (space, camp, limit = 50, db = tx) => db`select public.save_campaign_template(${space}, ${camp}, 'Weekly special', ${limit}, ${ana}) as id`
    const useIt = (space, template, posts = true, db = tx) => db`select public.use_campaign_template(${space}, ${template}, 'This week', 'This week', null, ${posts}, 'Look again', ${ana}) as id`
    const [{ id: weekly }] = await keep(anas, gift)
    assert.match((await fails(s => keep(anas, gift, 1, s))).message, /templates_full/)
    assert.match((await fails(s => keep(bens, gift, 50, s))).message, /no_campaign/, 'not the campaign of another account')
    assert.match((await fails(s => useIt(bens, weekly, true, s))).message, /no_template/, 'nor its template')
    // The campaign changes, and a photo is deleted: the template stays as it was, without that photo.
    await tx`update public.campaigns set brief = 'Changed', picture_id = null where id = ${gift}`
    await tx`delete from public.brand_pictures where id = ${keptPhotos[1]}`
    const [{ id: fresh }] = await useIt(anas, weekly)
    const [f] = await tx`select title, brief, link, confirmed, picture_id, ideas, idea, offer, offer_ends, offer_confirmed_at, write_for, created_by from public.campaigns where id = ${fresh}`
    assert.deepEqual([f.title, f.brief, f.link, f.confirmed, f.picture_id, f.ideas.map(i => i.title), f.idea], ['This week', 'This week', null, '180 g', keptPhotos[0], ['Home'], 0])
    assert.deepEqual([f.offer, f.offer_ends, f.offer_confirmed_at, f.created_by], ['', null, null, ana], 'an offer is never carried over')
    assert.deepEqual([f.write_for.markets, [...f.write_for.networks].sort()], [[{ country: 'JP', language: 'ja' }], ['threads', 'x']])
    assert.deepEqual((await tx`select picture_id from public.campaign_photos where campaign_id = ${fresh} order by position`).map(r => r.picture_id), [keptPhotos[0], keptPhotos[2]])
    assert.deepEqual((await tx`select network, picture_id from public.campaign_network_pictures where campaign_id = ${fresh}`).map(r => [r.network, r.picture_id]), [['x', wide]])
    assert.deepEqual((await tx`select network, doubt, approved_at, planned_at, posted_at from public.brand_posts where campaign_id = ${fresh} order by network`).map(r => [r.network, r.doubt, r.approved_at, r.planned_at, r.posted_at]), [['threads', 'Look again', null, null, null], ['x', 'Look again', null, null, null]], 'copied posts have no OK and no day')
    assert.equal((await tx`select 1 from public.brand_posts where campaign_id = ${(await useIt(anas, weekly, false))[0].id}`).length, 0)
    await tx`update public.campaigns set ideas = ${tx.json([idea('promotional', 'Deal')])}, idea = 0 where id = ${gift}`
    const [{ id: promoTemplate }] = await keep(anas, gift)
    assert.equal((await tx`select idea from public.campaigns where id = ${(await useIt(anas, promoTemplate))[0].id}`)[0].idea, null, 'a promotional idea waits for a new offer')
    await tx`delete from public.brand_markets where brand_id = ${lumi} and country = 'JP'`
    assert.equal((await tx`select 1 from public.brand_posts where campaign_id = ${(await useIt(anas, weekly))[0].id}`).length, 0, 'no post for a market the brand no longer has')
    await keep(bens, bensGift)
    console.log('✓ a template is a copy, and never carries an offer, an OK or a day')

    // ---------- What a customer's own session can reach ----------
    const seen = async (role, id, table) => {
      let brands
      await tx.savepoint(async (s) => {
        await become(s, role, id)
        brands = [...new Set((await s.unsafe(`select brand_id from public.${table}`)).map(r => r.brand_id))]
        await s.unsafe('reset role')
      })
      return brands
    }
    for (const table of TABLES) {
      assert.deepEqual(await seen('authenticated', ana, table), [lumi], `${table}: Ana sees her own`)
      assert.deepEqual(await seen('authenticated', ben, table), [bensBrand], `${table}: Ben sees his own`)
      for (const [what, role, id, text] of [
        ['a visitor reads', 'anon', null, `select brand_id from public.${table}`],
        ['a customer changes', 'authenticated', ben, `update public.${table} set workspace_id = workspace_id`],
        ['a customer deletes', 'authenticated', ben, `delete from public.${table}`]
      ]) assert.equal((await fails(async (s) => { await become(s, role, id); await s.unsafe(text) })).code, '42501', `${what} ${table}`)
    }
    for (const call of [`add_campaign_photo('${ana}', '${ana}', '${ana}')`, `finish_campaign_product('${ana}', '${ana}', '{}', '')`, `finish_campaign_ideas('${ana}', '${ana}', '[]', '')`, `finish_campaign_posts('${ana}', '${ana}', '[]', '[]')`, `finish_post_rewrite('${ana}', '${ana}', '', '', '')`, `finish_brand_picture('${ana}', '', 1, 1)`, `close_brand_ai_job('${ana}', 'posts', 1, '{}')`]) {
      assert.equal((await fails(async (s) => { await become(s, 'authenticated', ben); await s.unsafe(`select public.${call}`) })).code, '42501', call)
    }
    // The login service deletes accounts with few rights of its own, and a test may not take its role. So: what runs
    // along with the delete must bring its own rights, with a fixed search path.
    const withRights = await tx`select proname from pg_proc where pronamespace = 'public'::regnamespace
      and proname in ('network_picture_changed', 'campaign_picture_changed')
      and prosecdef and array_to_string(proconfig, ',') like '%search_path=%'`
    if (withRights.length !== 2) throw new Error('an account with pictures cannot be deleted by the login service')
    await tx`update public.campaigns set picture_id = (select id from public.brand_pictures where brand_id = ${bensBrand} limit 1) where id = ${bensGift}`
    await tx`delete from auth.users where id = ${ben}`
    for (const table of TABLES) assert.equal((await tx.unsafe(`select 1 from public.${table} where brand_id = '${bensBrand}'`)).length, 0, table)
    console.log('✓ each account reaches only its own campaigns, only the server can change one, and they go with the account')

    throw new Rollback()
  })
} catch (err) {
  if (!(err instanceof Rollback)) {
    console.error(`FAILED: ${err.message}`)
    process.exitCode = 1
  } else console.log('Rolled back: nothing was changed in the database.')
} finally {
  await sql.end()
}
