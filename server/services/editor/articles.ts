import { z } from 'zod'
import type { H3Event } from 'h3'
import type { SupabaseClient } from '@supabase/supabase-js'
import { queryCollection } from '@nuxt/content/server'
import type { Staff } from '../../utils/staff'
import { AiUnavailableError } from '../scan/openrouter'
import { judgeOverlap, planGuideIdeas, writeGuide, type KnownGuide } from './writer'

/**
 * Editor articles: PostingExpress.ai's own guides on the Learn hub (/learn), managed by staff in the admin area.
 * (Customers' "AI articles" live in articles.service.ts and have nothing to do with these.)
 *
 * A guide is either a file in the site's code (content/learn/<slug>.md), which is only recorded here so the history
 * is complete and the AI knows what was already covered, or a row made in the admin area, which the website shows
 * once it is published.
 */

/** Dates on guides are plain days, taken in the company's own time zone. */
const EDITOR_TZ = 'Asia/Hong_Kong'
const today = () => todayIn(EDITOR_TZ)

const LIST = 'id, slug, origin, status, title, description, level, topic, keyword, read_minutes, published_on, updated_on, error, cost_usd, writing_started_at, created_at, updated_at'
const FULL = `${LIST}, brief, takeaways, faq, cta, related, outline, body`

interface ListRow {
  id: string; slug: string; origin: 'file' | 'admin'; status: EditorStatus; title: string; description: string
  level: EditorLevel; topic: EditorTopic; keyword: string | null; read_minutes: number
  published_on: string | null; updated_on: string | null; error: string | null; cost_usd: number | string
  writing_started_at: string | null; created_at: string; updated_at: string
}
interface FullRow extends ListRow {
  brief: string | null; takeaways: string[]; faq: EditorFaq[]; cta: EditorCta | null; related: string[]; outline: string[]; body: string | null
}

const isStuck = (r: Pick<ListRow, 'status' | 'writing_started_at'>) =>
  r.status === 'writing' && (!r.writing_started_at || Date.now() - Date.parse(r.writing_started_at) > EDITOR_WRITING_TIMEOUT_MS)

const toRow = (r: ListRow): EditorArticleRow => ({
  id: r.id, slug: r.slug, origin: r.origin, status: r.status, title: r.title, description: r.description, level: r.level, topic: r.topic,
  keyword: r.keyword, readMinutes: r.read_minutes, publishedOn: r.published_on, updatedOn: r.updated_on, error: r.error,
  costUsd: Number(r.cost_usd), stuck: isStuck(r), createdAt: r.created_at, updatedAt: r.updated_at
})

// ---------- The guides in the site's code ----------

const slugOf = (path: string) => path.replace(/^\/learn\//, '')
const dayOrNull = (v: unknown) => (typeof v === 'string' && isDay(v.slice(0, 10)) ? v.slice(0, 10) : null)

/**
 * Keeps a record of every guide in content/learn, so the list shows the full history and new subjects are checked
 * against all of it. Only guides that are new or changed are written. Returns the slugs of the files, or null when
 * the files could not be read (then nothing is concluded from their absence).
 */
export async function syncFileGuides(event: H3Event, db: SupabaseClient): Promise<Set<string> | null> {
  let files
  try {
    files = await queryCollection(event, 'learn').select('path', 'title', 'description', 'level', 'topic', 'published', 'updated', 'readMinutes').all()
  } catch (err) {
    console.error('[editor] read the guides in content/learn:', (err as Error).message)
    return null
  }
  const slugs = files.map(f => slugOf(f.path))
  if (!slugs.length) return new Set()

  const { data, error } = await db.from('editor_articles').select('slug, origin, title, description, level, topic, read_minutes, published_on, updated_on, status').in('slug', slugs)
  if (error) dbError(error, 'load editor articles')
  const have = new Map((data as (Pick<ListRow, 'slug' | 'origin' | 'title' | 'description' | 'level' | 'topic' | 'read_minutes' | 'published_on' | 'updated_on' | 'status'>)[]).map(r => [r.slug, r]))

  const changed = files.filter((f) => {
    const r = have.get(slugOf(f.path))
    if (!r) return true
    // A guide made in the admin area that happens to share a file's address is left alone; the website shows the file.
    if (r.origin !== 'file') return false
    return r.title !== f.title || r.description !== (f.description ?? '') || r.level !== f.level || r.topic !== f.topic
      || r.read_minutes !== f.readMinutes || r.published_on !== dayOrNull(f.published) || r.updated_on !== dayOrNull(f.updated) || r.status !== 'published'
  })
  if (changed.length) {
    const full = await queryCollection(event, 'learn').where('path', 'IN', changed.map(f => f.path)).all()
    const now = new Date().toISOString()
    const rows = full.map((f) => {
      const toc = (f.body as { toc?: { links?: { text: string }[] } } | undefined)?.toc?.links ?? []
      return {
        slug: slugOf(f.path), origin: 'file', status: 'published', title: f.title, description: f.description ?? '', level: f.level, topic: f.topic,
        read_minutes: f.readMinutes, takeaways: f.takeaways ?? [], faq: f.faq ?? [], cta: f.cta ?? null, related: f.related ?? [],
        outline: toc.map(l => l.text), body: null, error: null, published_on: dayOrNull(f.published), updated_on: dayOrNull(f.updated), updated_at: now
      }
    })
    const { error: saveError } = await db.from('editor_articles').upsert(rows, { onConflict: 'slug' })
    if (saveError) dbError(saveError, 'record the guides in content/learn')
  }
  return new Set(slugs)
}

// ---------- Reading ----------

export async function listEditorArticles(event: H3Event): Promise<EditorList> {
  const db = useAdminSupabase(event)
  await syncFileGuides(event, db)
  const { data, error } = await db.from('editor_articles').select(LIST).order('updated_at', { ascending: false }).limit(1000)
  if (error) dbError(error, 'list editor articles')
  const rows = (data as ListRow[]).map(toRow)
  const counts = Object.fromEntries(EDITOR_STATUSES.map(s => [s, 0])) as Record<EditorStatus, number>
  for (const r of rows) counts[r.status]++
  return { rows, counts, fromFiles: rows.filter(r => r.origin === 'file').length, fromAdmin: rows.filter(r => r.origin === 'admin').length }
}

async function loadRow(db: SupabaseClient, id: string): Promise<FullRow> {
  const { data, error } = await db.from('editor_articles').select(FULL).eq('id', id).maybeSingle()
  if (error) dbError(error, 'load editor article')
  if (!data) throw createError({ statusCode: 404, message: 'This guide no longer exists.' })
  return data as FullRow
}

/** Addresses of the guides that are live on the website: the ones a guide may link to. */
async function liveSlugs(db: SupabaseClient): Promise<Set<string>> {
  const { data, error } = await db.from('editor_articles').select('slug').eq('status', 'published')
  if (error) dbError(error, 'load live guides')
  return new Set((data as { slug: string }[]).map(r => r.slug))
}

/** Everything that exists in any state, for checking and for telling the AI what is already covered. */
async function knownGuides(db: SupabaseClient): Promise<KnownGuide[]> {
  const { data, error } = await db.from('editor_articles').select('slug, title, description, keyword, outline, level, topic, status').order('created_at').limit(1000)
  if (error) dbError(error, 'load guides')
  return (data as (Omit<KnownGuide, 'live'> & { status: EditorStatus })[]).map(({ status, ...g }) => ({ ...g, live: status === 'published' }))
}

// ---------- Showing a guide the way the Learn page shows it ----------

interface Rendered { type: 'root'; children: unknown[]; toc: unknown }
const rendered = new Map<string, Rendered>()

/** Markdown to what <ContentRenderer> takes, the same shape the guides in content/learn have. */
export async function renderGuide(markdown: string, cacheKey?: string): Promise<Rendered> {
  const hit = cacheKey ? rendered.get(cacheKey) : undefined
  if (hit) return hit
  const parsed = await parseMarkdown(markdown, { highlight: false, contentHeading: false })
  const body: Rendered = { type: 'root', children: parsed.body.children, toc: parsed.toc }
  if (cacheKey) {
    if (rendered.size > 60) rendered.delete(rendered.keys().next().value!)
    rendered.set(cacheKey, body)
  }
  return body
}

export async function getEditorArticle(event: H3Event, id: string): Promise<EditorArticleDetail> {
  const db = useAdminSupabase(event)
  const row = await loadRow(db, id)
  let check: EditorCheck | null = null
  let preview: Rendered | null = null
  let fileExists = false
  if (row.origin === 'file') {
    fileExists = !!(await queryCollection(event, 'learn').path(`/learn/${row.slug}`).select('path').first().catch(() => null))
  } else if (row.body) {
    const live = await liveSlugs(db)
    const result = checkGuide(row.body, live)
    check = { problems: [...detailProblems(row), ...result.problems], notes: result.notes, words: guideWords(row.body) }
    try {
      preview = await renderGuide(row.body)
    } catch (err) {
      check.problems.push(`The text could not be shown: ${(err as Error).message}. This is usually a block with a mistake in its settings.`)
    }
  }
  return {
    ...toRow(row), brief: row.brief, takeaways: row.takeaways ?? [], faq: row.faq ?? [], cta: row.cta, related: row.related ?? [],
    outline: row.outline ?? [], body: row.body, check, preview: preview as Record<string, unknown> | null, fileExists
  }
}

/** What is missing around the text itself. */
function detailProblems(row: Pick<FullRow, 'description' | 'takeaways'>): string[] {
  const out: string[] = []
  if (row.description.trim().length < 50) out.push('The summary is too short. Write 1 to 2 sentences (it is shown on the Learn page and in search results).')
  if ((row.takeaways ?? []).length < 2) out.push('Add at least 2 key takeaways.')
  return out
}

// ---------- New subjects ----------

const text = (max: number) => z.string().trim().max(max)
export const editorIdeaSchema = z.object({
  title: z.string().trim().min(8, { error: 'Please write a full title for the guide.' }).max(150),
  keyword: text(100).default(''),
  brief: text(1500).default(''),
  level: z.enum(EDITOR_LEVELS),
  topic: z.enum(EDITOR_TOPICS)
})
export const editorSuggestSchema = z.object({
  count: z.number().int().min(1).max(10).default(5),
  focus: text(500).default('')
})

/** A short address from a title: whole words, at most about 60 letters. */
function slugFor(title: string): string {
  const full = editorSlug(title)
  if (full.length <= 60) return full
  const cut = full.slice(0, 60)
  return cut.slice(0, cut.lastIndexOf('-') > 20 ? cut.lastIndexOf('-') : 60)
}

const STATUS_WORDS: Record<EditorStatus, string> = { idea: 'is already planned', writing: 'is being written right now', draft: 'is already written as a draft', published: 'is already published', failed: 'is already planned' }

function refuseDuplicate(found: Pick<KnownGuide, 'title'> & { status?: EditorStatus }, why?: string): never {
  throw createError({
    statusCode: 409,
    message: `"${found.title}" ${found.status ? STATUS_WORDS[found.status] : 'already exists'} and covers this.${why ? ` ${why}` : ''} Pick a subject none of our guides cover, or a much narrower angle.`
  })
}

/** Our own guides are our own cost: recorded under "Internal", against no customer. */
const EDITOR_USAGE: UsageOwner = { feature: 'editor', trigger: 'staff', paidWith: 'internal' }

/** A subject typed in by staff. Refused when a guide already covers it. */
export async function createEditorIdea(event: H3Event, staff: Staff, input: z.output<typeof editorIdeaSchema>): Promise<EditorArticleRow> {
  const db = useAdminSupabase(event)
  await syncFileGuides(event, db)
  const slug = slugFor(input.title)
  if (slug.length < 3) throw createError({ statusCode: 422, message: 'Please write the title in English, so the guide gets a readable address.' })
  if (isReservedSlug(slug)) throw createError({ statusCode: 422, message: 'That address is taken by another page. Please change the title.' })

  const { data: all, error } = await db.from('editor_articles').select('slug, title, description, keyword, outline, level, topic, status').limit(1000)
  if (error) dbError(error, 'load guides')
  const existing = all as (Omit<KnownGuide, 'live'> & { status: EditorStatus })[]
  const same = findDuplicate({ title: input.title, keyword: input.keyword || null, slug }, existing)
  if (same) refuseDuplicate(same)

  // Words can differ while the subject is the same, so the AI reads the plan too. Without AI, the word check stands alone.
  let cost = 0
  try {
    const verdict = await withUsage(EDITOR_USAGE, async (usage) => {
      try {
        return await judgeOverlap(existing.map(g => ({ ...g, live: g.status === 'published' })), { title: input.title, keyword: input.keyword, brief: input.brief })
      } finally { cost = usage.spent }
    })
    const hit = verdict.duplicateOf ? existing.find(g => g.slug === verdict.duplicateOf) : undefined
    if (hit) refuseDuplicate(hit, verdict.reason)
  } catch (err) {
    if ((err as { statusCode?: number }).statusCode) throw err
    console.warn('[editor] overlap check skipped:', (err as Error).message)
  }

  const { data, error: saveError } = await db.from('editor_articles').insert({
    slug, origin: 'admin', status: 'idea', title: input.title, keyword: input.keyword || null, brief: input.brief || null,
    level: input.level, topic: input.topic, cost_usd: cost, created_by: staff.id
  }).select(LIST).single()
  if (saveError) {
    if ((saveError as { code?: string }).code === '23505') throw createError({ statusCode: 409, message: 'A guide with this title already exists.' })
    dbError(saveError, 'save idea')
  }
  await logAdmin(event, staff, 'editor.idea', null, { guide: input.title })
  return toRow(data as ListRow)
}

/** Asks the AI for subjects none of our guides cover, and keeps the ones that pass the check. */
export async function suggestEditorIdeas(event: H3Event, staff: Staff, input: z.output<typeof editorSuggestSchema>): Promise<EditorSuggestResult> {
  const db = useAdminSupabase(event)
  await syncFileGuides(event, db)
  const { data: all, error } = await db.from('editor_articles').select('slug, title, description, keyword, outline, level, topic, status').limit(1000)
  if (error) dbError(error, 'load guides')
  const existing = all as (Omit<KnownGuide, 'live'> & { status: EditorStatus })[]

  let planned
  let planCost = 0
  try {
    // A few spare ideas, because some are dropped by the check below.
    planned = await withUsage(EDITOR_USAGE, async (usage) => {
      try {
        return await planGuideIdeas(existing.map(g => ({ ...g, live: g.status === 'published' })), input.count + 2, input.focus)
      } finally { planCost = usage.spent }
    })
  } catch (err) {
    throw aiError(err, 'suggest subjects')
  }

  const skipped: EditorSuggestResult['skipped'] = []
  const accepted: { slug: string; title: string; keyword: string | null; row: Record<string, unknown> }[] = []
  const taken: { slug: string; title: string; keyword: string | null }[] = existing.map(g => ({ slug: g.slug, title: g.title, keyword: g.keyword }))
  for (const idea of planned.ideas) {
    if (accepted.length >= input.count) break
    const title = idea.title.trim().slice(0, 150)
    const slug = slugFor(editorSlug(idea.slug).length >= 3 ? idea.slug : title)
    if (title.length < 8 || slug.length < 3 || isReservedSlug(slug)) continue
    const same = findDuplicate({ title, keyword: idea.keyword, slug }, taken)
    if (same) { skipped.push({ title, because: `Too close to "${same.title}".` }); continue }
    const keyword = idea.keyword.trim().slice(0, 100) || null
    taken.push({ slug, title, keyword })
    accepted.push({
      slug, title, keyword,
      row: {
        slug, origin: 'admin', status: 'idea', title, keyword, description: idea.description.trim().slice(0, 300),
        // Every row carries the same columns: in one save, a column left out of some rows is stored as empty, not as its default.
        brief: idea.angle.trim().slice(0, 1500) || null, level: idea.level, topic: idea.topic, cost_usd: 0, created_by: staff.id
      }
    })
  }

  let added: EditorArticleRow[] = []
  if (accepted.length) {
    // The planning cost is kept on the first idea, so the total AI cost of the section adds up.
    accepted[0]!.row.cost_usd = planCost
    const { data, error: saveError } = await db.from('editor_articles').upsert(accepted.map(a => a.row), { onConflict: 'slug', ignoreDuplicates: true }).select(LIST)
    if (saveError) dbError(saveError, 'save ideas')
    added = (data as ListRow[]).map(toRow)
  }
  await logAdmin(event, staff, 'editor.suggest', null, { added: added.length, skipped: skipped.length, ...(input.focus ? { note: input.focus } : {}) })
  return { added, skipped }
}

function aiError(err: unknown, doing: string) {
  if (err instanceof AiUnavailableError) return createError({ statusCode: 503, message: `The AI is not available: ${err.message}` })
  console.error('[editor]', doing, (err as Error).message)
  return createError({ statusCode: 502, message: `The AI could not ${doing} this time. Please try again.` })
}

// ---------- Writing ----------

/** Starts the AI on a guide and returns at once; the page then waits for the draft. */
export async function startEditorWriting(event: H3Event, staff: Staff, id: string): Promise<void> {
  const db = useAdminSupabase(event)
  if (!useRuntimeConfig(event).openrouterApiKey) throw createError({ statusCode: 503, message: 'The AI is not connected yet (the OpenRouter key is missing).' })
  const row = await loadRow(db, id)
  if (row.origin === 'file') throw createError({ statusCode: 409, message: 'This guide lives in the site\'s code. It is changed there, not here.' })
  if (row.status === 'published') throw createError({ statusCode: 409, message: 'This guide is live. Take it off the website first if you want it written again.' })
  if (row.status === 'writing' && !isStuck(row)) throw createError({ statusCode: 409, message: 'This guide is already being written.' })

  // Claimed in one step, so two people pressing the button at once start one job, not two.
  const now = new Date().toISOString()
  let claim = db.from('editor_articles').update({ status: 'writing', error: null, writing_started_at: now, updated_at: now }).eq('id', id).eq('status', row.status)
  if (row.status === 'writing') claim = row.writing_started_at ? claim.eq('writing_started_at', row.writing_started_at) : claim.is('writing_started_at', null)
  const { data, error } = await claim.select('id')
  if (error) dbError(error, 'start writing')
  if (!data.length) throw createError({ statusCode: 409, message: 'This guide is already being written.' })

  await logAdmin(event, staff, row.body ? 'editor.rewrite' : 'editor.write', null, { guide: row.title })
  const job = writeEditorArticle(id, now).catch(err => console.error('[editor] write', err))
  event.waitUntil?.(job)
}

/** Writes the guide. Never throws: a problem is saved on the guide for staff to see. `claim` is this job's own start time. */
export function writeEditorArticle(id: string, claim: string): Promise<void> {
  return withUsage({ ...EDITOR_USAGE, refKind: 'editor', refId: id }, usage => writeEditorJob(usage, id, claim))
}

async function writeEditorJob(usage: UsageScope, id: string, claim: string): Promise<void> {
  const db = useAdminSupabase()
  /** Only this job may save: if someone started the guide again meanwhile, this result is dropped. */
  const save = (patch: Record<string, unknown>) =>
    db.from('editor_articles').update({ ...patch, updated_at: new Date().toISOString() }).eq('id', id).eq('status', 'writing').eq('writing_started_at', claim)
  try {
    const row = await loadRow(db, id)
    const guides = await knownGuides(db)
    const written = await writeGuide({ title: row.title, keyword: row.keyword, description: row.description, brief: row.brief, level: row.level, topic: row.topic, slug: row.slug }, guides)
    const g = written.guide
    const live = new Set(guides.filter(k => k.live && k.slug !== row.slug).map(k => k.slug))
    const checked = checkGuide(g.body, live)
    await renderGuide(checked.body) // A block with broken settings fails here, not on the live page.
    const title = g.title.trim().slice(0, 200) || row.title
    const { error } = await save({
      status: 'draft', title, description: g.description.trim().slice(0, 300),
      takeaways: g.takeaways.map(t => t.trim()).filter(Boolean).slice(0, 6),
      faq: g.faq.map(f => ({ q: f.q.trim(), a: f.a.trim() })).filter(f => f.q && f.a).slice(0, 8),
      related: [...new Set(g.related.map(s => s.replace(/^\/learn\//, '').trim()))].filter(s => live.has(s)).slice(0, 4),
      cta: g.ctaText.trim() ? { text: g.ctaText.trim().slice(0, 300), button: 'Check my site free' } : null,
      body: checked.body, outline: guideOutline(checked.body), read_minutes: readMinutesFor(checked.body),
      error: null, cost_usd: Number(row.cost_usd) + usage.spent
    })
    if (error) throw new Error(error.message)
  } catch (err) {
    console.error('[editor] write', id, (err as Error).message)
    const message = err instanceof AiUnavailableError ? `The AI is not available: ${err.message}` : 'The AI could not write this guide this time. Press "Write again" to retry.'
    const { data } = await db.from('editor_articles').select('cost_usd, body').eq('id', id).maybeSingle()
    // A guide that already had text keeps it, and goes back to being a draft.
    await save({ status: data?.body ? 'draft' : 'failed', error: message, cost_usd: Number(data?.cost_usd ?? 0) + usage.spent })
  }
}

// ---------- Editing and publishing ----------

const lines = (max: number, each: number) => z.array(z.string().trim().min(1).max(each, { error: `Each key takeaway can be at most ${each} characters.` })).max(max, { error: `Please keep it to ${max} key takeaways.` })
export const editorSaveSchema = z.object({
  title: z.string().trim().min(8, { error: 'Please write a full title.' }).max(150, { error: 'The title is too long.' }).optional(),
  slug: z.string().trim().min(3, { error: 'The address is too short.' }).max(80, { error: 'The address is too long.' })
    .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, { error: 'The address may only have lowercase English letters, numbers and hyphens.' }).optional(),
  description: text(300).optional(),
  level: z.enum(EDITOR_LEVELS).optional(),
  topic: z.enum(EDITOR_TOPICS).optional(),
  keyword: text(100).optional(),
  brief: text(1500).optional(),
  takeaways: lines(6, 400).optional(),
  faq: z.array(z.object({ q: z.string().trim().min(1).max(300), a: z.string().trim().min(1).max(1200) }), { error: 'Please check the questions and answers.' })
    .max(8, { error: 'Please keep it to 8 questions.' }).optional(),
  related: z.array(z.string().trim().max(80)).max(4, { error: 'Please point readers to 4 guides at most.' }).optional(),
  body: z.string().max(60_000, { error: 'The guide is too long to save.' }).optional()
})

/** Saves staff's changes. A live guide stays live, so what would make it unpublishable is refused. */
export async function saveEditorArticle(event: H3Event, staff: Staff, id: string, input: z.output<typeof editorSaveSchema>): Promise<EditorArticleDetail> {
  const db = useAdminSupabase(event)
  const row = await loadRow(db, id)
  if (row.origin === 'file') throw createError({ statusCode: 409, message: 'This guide lives in the site\'s code. It is changed there, not here.' })
  if (row.status === 'writing' && !isStuck(row)) throw createError({ statusCode: 409, message: 'The AI is writing this guide right now. Wait until it has finished.' })

  const patch: Record<string, unknown> = {}
  if (input.title !== undefined && input.title !== row.title) {
    // A new title can turn a guide into a repeat of another one, so it is checked like a new subject.
    const { data: others, error: otherError } = await db.from('editor_articles').select('slug, title, keyword, status').neq('id', id).limit(1000)
    if (otherError) dbError(otherError, 'load guides')
    const same = findDuplicate({ title: input.title, keyword: input.keyword ?? row.keyword, slug: input.slug ?? row.slug }, others as { slug: string; title: string; keyword: string | null; status: EditorStatus }[])
    if (same) refuseDuplicate(same)
    patch.title = input.title
  }
  if (input.description !== undefined) patch.description = input.description
  if (input.level !== undefined) patch.level = input.level
  if (input.topic !== undefined) patch.topic = input.topic
  if (input.keyword !== undefined) patch.keyword = input.keyword || null
  if (input.brief !== undefined) patch.brief = input.brief || null
  if (input.takeaways !== undefined) patch.takeaways = input.takeaways
  if (input.faq !== undefined) patch.faq = input.faq

  if (input.slug !== undefined && input.slug !== row.slug) {
    // The address of a live guide is in search engines and in other guides' links: it does not change.
    if (row.status === 'published') throw createError({ statusCode: 409, message: 'A live guide keeps its address. Take it off the website first to change it.' })
    if (isReservedSlug(input.slug)) throw createError({ statusCode: 422, message: 'That address is taken by another page.' })
    patch.slug = input.slug
  }

  const live = await liveSlugs(db)
  live.delete(row.slug)
  /** What was mended while saving, so the person is told and not left wondering where a link went. */
  let fixed: string[] = []
  if (input.related !== undefined) patch.related = [...new Set(input.related)].filter(s => live.has(s))
  if (input.body !== undefined) {
    const checked = checkGuide(input.body, live)
    const merged = { description: (patch.description as string | undefined) ?? row.description, takeaways: (patch.takeaways as string[] | undefined) ?? row.takeaways }
    try {
      await renderGuide(checked.body)
    } catch (err) {
      throw createError({ statusCode: 422, message: `The text could not be read: ${(err as Error).message}. This is usually a block with a mistake in its settings.` })
    }
    fixed = checked.notes.filter(n => n.startsWith('Removed '))
    const problems = [...detailProblems(merged), ...checked.problems]
    if (row.status === 'published' && problems.length) throw createError({ statusCode: 422, message: `This guide is live, so it cannot be saved like this: ${problems[0]}` })
    patch.body = checked.body
    patch.outline = guideOutline(checked.body)
    patch.read_minutes = readMinutesFor(checked.body)
    // Text typed in by hand turns an idea into a draft.
    if (checked.body && (row.status === 'idea' || row.status === 'failed')) { patch.status = 'draft'; patch.error = null }
  } else if (row.status === 'published') {
    const problems = detailProblems({ description: (patch.description as string | undefined) ?? row.description, takeaways: (patch.takeaways as string[] | undefined) ?? row.takeaways })
    if (problems.length) throw createError({ statusCode: 422, message: `This guide is live, so it cannot be saved like this: ${problems[0]}` })
  }
  if (!Object.keys(patch).length) return getEditorArticle(event, id)

  if (row.status === 'published') patch.updated_on = today()
  if (row.status === 'writing') { patch.status = row.body || patch.body ? 'draft' : 'idea' } // It was stuck; the edit takes over.
  patch.updated_at = new Date().toISOString()
  const { error } = await db.from('editor_articles').update(patch).eq('id', id)
  if (error) {
    if ((error as { code?: string }).code === '23505') throw createError({ statusCode: 409, message: 'Another guide already uses this address. Please choose a different one.' })
    dbError(error, 'save editor article')
  }
  if (row.status === 'published') await logAdmin(event, staff, 'editor.edit_live', null, { guide: (patch.title as string | undefined) ?? row.title })
  return { ...(await getEditorArticle(event, id)), fixed }
}

/** Puts a checked draft on the website. */
export async function publishEditorArticle(event: H3Event, staff: Staff, id: string): Promise<EditorArticleDetail> {
  const db = useAdminSupabase(event)
  const files = await syncFileGuides(event, db)
  const row = await loadRow(db, id)
  if (row.origin === 'file') throw createError({ statusCode: 409, message: 'This guide lives in the site\'s code and is already on the website.' })
  if (row.status === 'published') return getEditorArticle(event, id)
  if (row.status !== 'draft' || !row.body) throw createError({ statusCode: 409, message: 'Only a written draft can be published.' })
  if (files?.has(row.slug)) throw createError({ statusCode: 409, message: 'A guide in the site\'s code already uses this address. Change this guide\'s address first.' })

  const live = await liveSlugs(db)
  const checked = checkGuide(row.body, live)
  const problems = [...detailProblems(row), ...checked.problems]
  if (problems.length) throw createError({ statusCode: 422, message: `Not ready to publish: ${problems[0]}` })
  try {
    await renderGuide(checked.body)
  } catch (err) {
    throw createError({ statusCode: 422, message: `Not ready to publish: the text could not be read (${(err as Error).message}).` })
  }
  // One last look across everything else, in case a guide on the same subject went live since this one was planned.
  const { data: others, error: otherError } = await db.from('editor_articles').select('slug, title, keyword').eq('status', 'published').neq('id', id)
  if (otherError) dbError(otherError, 'load live guides')
  const same = findDuplicate({ title: row.title, keyword: row.keyword, slug: row.slug }, others as { slug: string; title: string; keyword: string | null }[])
  if (same) refuseDuplicate({ ...same, status: 'published' })

  const day = today()
  const { data, error } = await db.from('editor_articles').update({
    status: 'published', body: checked.body, outline: guideOutline(checked.body), read_minutes: readMinutesFor(checked.body),
    related: (row.related ?? []).filter(s => live.has(s)), published_on: row.published_on ?? day, updated_on: day, error: null, updated_at: new Date().toISOString()
  }).eq('id', id).eq('status', 'draft').select('id')
  if (error) dbError(error, 'publish editor article')
  if (!data.length) throw createError({ statusCode: 409, message: 'This guide changed while you were publishing it. Please look at it again.' })
  await logAdmin(event, staff, 'editor.publish', null, { guide: row.title, address: `/learn/${row.slug}` })
  return getEditorArticle(event, id)
}

/** Takes a guide made here off the website. It stays as a draft. */
export async function unpublishEditorArticle(event: H3Event, staff: Staff, id: string): Promise<EditorArticleDetail> {
  const db = useAdminSupabase(event)
  const row = await loadRow(db, id)
  if (row.origin === 'file') throw createError({ statusCode: 409, message: 'This guide lives in the site\'s code. It is removed there, not here.' })
  if (row.status !== 'published') return getEditorArticle(event, id)
  const { error } = await db.from('editor_articles').update({ status: 'draft', updated_at: new Date().toISOString() }).eq('id', id).eq('status', 'published')
  if (error) dbError(error, 'unpublish editor article')
  await logAdmin(event, staff, 'editor.unpublish', null, { guide: row.title, address: `/learn/${row.slug}` })
  return getEditorArticle(event, id)
}

export async function deleteEditorArticle(event: H3Event, staff: Staff, id: string): Promise<void> {
  const db = useAdminSupabase(event)
  const row = await loadRow(db, id)
  if (row.origin === 'file') {
    // The record of a guide in the site's code can only go once the file itself is gone.
    const files = await syncFileGuides(event, db)
    if (!files || files.has(row.slug)) throw createError({ statusCode: 409, message: 'This guide lives in the site\'s code and is on the website. It is removed there, not here.' })
  } else {
    if (row.status === 'published') throw createError({ statusCode: 409, message: 'This guide is live. Take it off the website first, then delete it.' })
    if (row.status === 'writing' && !isStuck(row)) throw createError({ statusCode: 409, message: 'The AI is writing this guide right now. Wait until it has finished.' })
  }
  const { error } = await db.from('editor_articles').delete().eq('id', id)
  if (error) dbError(error, 'delete editor article')
  await logAdmin(event, staff, 'editor.delete', null, { guide: row.title, status: row.status })
}

// ---------- The public Learn hub ----------

/** What the Learn pages need to list a guide. Same shape as a guide from content/learn. */
export interface LearnCardData {
  path: string; title: string; description: string; level: EditorLevel; topic: EditorTopic; updated: string; readMinutes: number
}
export interface LearnGuideData extends LearnCardData {
  id: string; published: string; takeaways: string[]; faq: EditorFaq[]; related: string[]; cta?: EditorCta; body: unknown
  /** The language the guide is written in: the one asked for when its translation is current, English otherwise. */
  language: string
  /** Whether the guide can be read in every language that is switched on (it is translated into all of them or into none). */
  everyLanguage: boolean
}

const CARD = 'slug, title, description, level, topic, read_minutes, published_on, updated_on, updated_at'
type CardRow = Pick<FullRow, 'slug' | 'title' | 'description' | 'level' | 'topic' | 'read_minutes' | 'published_on' | 'updated_on' | 'updated_at'>
const toCard = (r: CardRow): LearnCardData => ({
  path: `/learn/${r.slug}`, title: r.title, description: r.description, level: r.level, topic: r.topic,
  updated: r.updated_on ?? r.published_on ?? r.updated_at.slice(0, 10), readMinutes: r.read_minutes
})

// A guide written in the admin area can have translations: files in content/learn/<language>/ marked `editor: true`
// (see shared/utils/learnGuides.ts). Its English can change here at any moment, so a translation is only shown while
// it was made from the English that is published right now. Otherwise every language shows the English.

/** The language asked for, when it is another language the website has. Null for English and for anything else. */
const otherLanguage = (language: unknown): UiLanguageCode | null => {
  const code = normalizeUiLanguage(language)
  return code === UI_LANGUAGE_DEFAULT ? null : code
}

interface TranslatedGuide {
  id: string; path: string; title: string; description: string; takeaways: string[]; faq?: EditorFaq[]; cta?: EditorCta; body: unknown
  editor?: boolean; translatedFrom: string; translatedFromCard?: string
}
const translationsIn = (event: H3Event, language: UiLanguageCode) => queryCollection(event, learnCollectionName(language) as 'learn')

/**
 * The published guides that were made in the admin area, in `language` where a translation is current. Never throws:
 * if the database cannot be reached, the Learn hub still shows the guides from the site's code.
 */
export async function publishedEditorCards(event: H3Event, language?: unknown): Promise<LearnCardData[]> {
  if (!isSupabaseConfigured(event)) return []
  try {
    const { data, error } = await useAdminSupabase(event).from('editor_articles').select(CARD).eq('origin', 'admin').eq('status', 'published').order('published_on', { ascending: false }).limit(500)
    if (error) throw new Error(error.message)
    const rows = data as CardRow[]
    const other = otherLanguage(language)
    if (!other || !rows.length) return rows.map(toCard)
    const found = await translationsIn(event, other).where('path', 'IN', rows.map(r => `/learn/${r.slug}`)).select('path', 'title', 'description', 'editor' as 'path', 'translatedFromCard' as 'path').all().catch(() => [])
    const translated = new Map((found as unknown as TranslatedGuide[]).filter(t => t.editor).map(t => [t.path, t]))
    return rows.map((r) => {
      const card = toCard(r)
      const t = translated.get(card.path)
      return t && t.translatedFromCard === editorCardSource(r) ? { ...card, title: t.title, description: t.description } : card
    })
  } catch (err) {
    console.error('[editor] published guides:', (err as Error).message)
    return []
  }
}

/** Published guides with their takeaways and FAQ, for llms-full.txt. */
export async function publishedEditorSummaries(event: H3Event): Promise<(LearnCardData & { takeaways: string[]; faq: EditorFaq[] })[]> {
  if (!isSupabaseConfigured(event)) return []
  try {
    const { data, error } = await useAdminSupabase(event).from('editor_articles').select(`${CARD}, takeaways, faq`).eq('origin', 'admin').eq('status', 'published').order('published_on', { ascending: false }).limit(500)
    if (error) throw new Error(error.message)
    return (data as (CardRow & Pick<FullRow, 'takeaways' | 'faq'>)[]).map(r => ({ ...toCard(r), takeaways: r.takeaways ?? [], faq: r.faq ?? [] }))
  } catch (err) {
    console.error('[editor] published guides:', (err as Error).message)
    return []
  }
}

/**
 * One published guide made in the admin area, ready for the Learn page: in `language` when its translation is
 * current, in English otherwise. Null when there is none at this address.
 */
export async function publishedEditorArticle(event: H3Event, slug: string, language?: unknown): Promise<LearnGuideData | null> {
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug) || slug.length > 80 || !isSupabaseConfigured(event)) return null
  const { data, error } = await useAdminSupabase(event).from('editor_articles').select(`id, ${CARD}, takeaways, faq, related, cta, body`).eq('slug', slug).eq('origin', 'admin').eq('status', 'published').maybeSingle()
  if (error) dbError(error, 'load guide')
  const r = data as (CardRow & Pick<FullRow, 'id' | 'takeaways' | 'faq' | 'related' | 'cta' | 'body'>) | null
  if (!r?.body) return null
  const card = toCard(r)
  const about = { published: r.published_on ?? card.updated, related: r.related ?? [] }

  // The translation in the language asked for or, asked in English, in any other language: it tells whether the guide
  // can be read in every language, which is what search engines are told.
  const other = otherLanguage(language)
  const look = other ?? learnProbeLanguage()
  const found = look ? await translationsIn(event, look).path(card.path).first().catch(() => null) as unknown as TranslatedGuide | null : null
  const current = !!found?.editor && found.translatedFrom === editorGuideSource(r)
  if (other && current && found) {
    return {
      ...card, ...about, id: found.id, title: found.title, description: found.description, takeaways: found.takeaways ?? [], faq: found.faq ?? [],
      ...(found.cta ? { cta: found.cta } : {}), body: found.body, language: other, everyLanguage: true
    }
  }
  return {
    ...card, ...about, id: `editor/${r.slug}`, takeaways: r.takeaways ?? [], faq: r.faq ?? [],
    ...(r.cta ? { cta: r.cta } : {}), body: await renderGuide(r.body, `${r.id}:${r.updated_at}`), language: UI_LANGUAGE_DEFAULT, everyLanguage: !other && current
  }
}

/**
 * The addresses of the published guides from the admin area that can be read in every language: the ones whose
 * translation was made from the English that is published now. For the sitemap. Never throws.
 */
export async function translatedEditorPaths(event: H3Event): Promise<Set<string>> {
  const probe = learnProbeLanguage()
  if (!probe || !isSupabaseConfigured(event)) return new Set()
  try {
    const all = await translationsIn(event, probe).select('path', 'editor' as 'path', 'translatedFrom' as 'path').all() as unknown as TranslatedGuide[]
    const translated = new Map(all.filter(t => t.editor).map(t => [t.path.replace(/^\/learn\//, ''), t.translatedFrom]))
    if (!translated.size) return new Set()
    const { data, error } = await useAdminSupabase(event).from('editor_articles').select('slug, title, description, takeaways, faq, cta, body').eq('origin', 'admin').eq('status', 'published').in('slug', [...translated.keys()])
    if (error) throw new Error(error.message)
    const rows = data as Pick<FullRow, 'slug' | 'title' | 'description' | 'takeaways' | 'faq' | 'cta' | 'body'>[]
    return new Set(rows.filter(r => translated.get(r.slug) === editorGuideSource(r)).map(r => `/learn/${r.slug}`))
  } catch (err) {
    console.error('[editor] translated guides:', (err as Error).message)
    return new Set()
  }
}
