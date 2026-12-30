import { z } from 'zod'
import type { H3Event } from 'h3'
import type { Workspace } from '../../utils/workspace'
import {
  fallbackDraft, sendMethodFor, type AiPrActionType, type BrandBits
} from '../../../shared/utils/aiPr'
import { articleLanguageName } from '../../../shared/utils/articleLanguage'
import { loadSetup } from '../contentSetup.service'
import { MODELS } from '../scan/models'
import { AiUnavailableError, chat } from '../scan/openrouter'
import { getDomainRank } from '../scan/dataforseo'
import { fetchContactPages, fetchPublicPage, firstContact, inspectPage, pageExcerpt } from './pages'
import { opportunityForAccount, planForAccount, takeDraftUse } from './quota'
import { withUsage } from '../../utils/usage'

const draftSchema = z.object({
  subject: z.string(),
  body: z.string()
})

function brandBits(brand: string, domain: string, setup: Awaited<ReturnType<typeof loadSetup>>): BrandBits {
  const brief = setup.brief
  const profile = setup.profile
  const offerings = (profile?.offerings ?? []).map(o => o.name).filter(Boolean).slice(0, 6).join(', ')
  return {
    brand,
    domain,
    summary: brief?.coreProduct || profile?.summary || '',
    offerings: offerings || brief?.focus || '',
    audience: brief?.audience || profile?.audience || '',
    differentiator: (profile?.sellingPoints ?? [])[0] || brief?.focus || '',
    voice: brief?.voice || profile?.voice || '',
    area: brief?.serviceArea || setup.business?.serviceArea || profile?.serviceArea || ''
  }
}

function promptFor(action: AiPrActionType, bits: BrandBits, language: string, pageUrl: string, excerpt: string, competitors: string[]): { system: string; prompt: string } {
  const facts = [
    `Brand: ${bits.brand}`,
    `Website: https://${bits.domain}`,
    bits.summary ? `What they sell: ${bits.summary}` : '',
    bits.offerings ? `Offerings: ${bits.offerings}` : '',
    bits.audience ? `Audience: ${bits.audience}` : '',
    bits.differentiator ? `Differentiator: ${bits.differentiator}` : '',
    bits.area ? `Service area: ${bits.area}` : '',
    bits.voice ? `Voice: ${bits.voice}` : '',
    competitors.length ? `Competitors named on this page or in AI answers: ${competitors.join(', ')}` : ''
  ].filter(Boolean).join('\n')
  if (action === 'directory_kit') {
    return {
      system: `You write a ready-to-paste directory profile in ${language}. Use only the facts given. No invented awards, numbers or reviews. JSON only.`,
      prompt: `${facts}\n\nDirectory page: ${pageUrl}\nPage text:\n${excerpt}\n\nWrite subject (the business name) and body with: short description, long description, categories, and 3 FAQs.`
    }
  }
  if (action === 'community_reply') {
    return {
      system: `You write a genuinely helpful forum reply in ${language}. Not salesy. Answer the thread first. Mention the brand only if it truly helps. No hard sell, no fake personal story. JSON only.`,
      prompt: `${facts}\n\nThread: ${pageUrl}\nPage text:\n${excerpt}\n\nWrite an empty subject and a reply the owner can paste by hand.`
    }
  }
  if (action === 'mini_study') {
    return {
      system: `You write a short editorial pitch in ${language}, about 120 words. Offer one concrete, sourced observation from the brand's own work. No hype. JSON only.`,
      prompt: `${facts}\n\nPage: ${pageUrl}\nPage text:\n${excerpt}\n\nWrite a subject and a pitch the owner can send themselves.`
    }
  }
  return {
    system: `You write a concise pitch email in ${language}, about 120 words. Lead with one concrete Brand DNA differentiator. No hype, no invented facts. JSON only.`,
    prompt: `${facts}\n\nPage: ${pageUrl}\nPage text:\n${excerpt}\n\nWrite a subject and a pitch the owner can send themselves.`
  }
}

/**
 * On demand: read the public page for a contact, then write a localized draft from Brand DNA.
 * Nothing is emailed or posted from our side.
 */
export async function prepareOutreach(event: H3Event, ws: Workspace, opportunityId: string) {
  const found = await opportunityForAccount(event, ws, opportunityId)
  const { site, opportunity, source } = found
  const plan = await planForAccount(ws.accountId)
  const kind = opportunity.action_type === 'directory_kit' ? 'directoryKits' : 'drafts'
  const dbWait = useAdminSupabase(event)
  const { data: recent, error: recentError } = await dbWait.from('pr_outreach_drafts').select('updated_at')
    .eq('opportunity_id', opportunity.id).order('created_at', { ascending: false }).limit(1).maybeSingle()
  if (recentError) dbError(recentError, 'load recent draft')
  if (recent?.updated_at && Date.now() - new Date(recent.updated_at as string).getTime() < 60_000) {
    throw sayError(429, 'Please wait a minute before preparing this draft again.')
  }
  await takeDraftUse(ws.accountId, opportunity.id, kind, plan.plan, plan.unlimited)

  return withUsage({
    accountId: ws.accountId, siteId: site.id, feature: 'ai_pr', trigger: 'customer', paidWith: 'plan'
  }, async () => {
    const db = useAdminSupabase(event)
    const setup = await loadSetup(db, site.id)
    const brand = setup.brief?.coreProduct || setup.profile?.suggestedCoreProduct || site.domain
    const bits = brandBits(brand, site.domain, setup)

    const page = await fetchPublicPage(source.url)
    const seen = page ? inspectPage(page, bits.brand, site.domain, source.language) : null
    let contacts = seen?.contacts ?? { name: opportunity.contact_name, email: opportunity.contact_email, submissionUrl: opportunity.submission_url }
    if (!contacts.email || !contacts.submissionUrl) {
      const extra = await fetchContactPages(source.url)
      const more = firstContact(extra)
      contacts = {
        name: contacts.name ?? more.name,
        email: contacts.email ?? more.email,
        submissionUrl: contacts.submissionUrl ?? more.submissionUrl
      }
    }

    if (source.domain_rank == null) {
      const rank = await getDomainRank(source.domain)
      if (rank != null) {
        const { error: rankError } = await db.from('ai_citation_sources').update({ domain_rank: rank }).eq('id', source.id)
        if (rankError) dbError(rankError, 'save domain rank')
      }
    }

    const language = articleLanguageName(seen?.language || source.language) || 'English'
    const excerpt = page?.html ? pageExcerpt(page.html) : ''
    const fallback = fallbackDraft(opportunity.action_type, bits, language)
    let subject = fallback.subject
    let body = fallback.body
    try {
      const asked = promptFor(opportunity.action_type, bits, language, source.url, excerpt, source.competitors_found ?? [])
      const written = await chat({
        model: MODELS.helper,
        system: asked.system,
        prompt: asked.prompt,
        schema: draftSchema,
        schemaName: 'ai_pr_draft',
        temperature: 0.4,
        maxTokens: 900,
        timeoutMs: 45_000,
        tries: 2,
        usage: { section: 'geo', step: 'ai_pr_draft' }
      })
      if (written.data.body.trim()) {
        subject = written.data.subject.trim()
        body = written.data.body.trim()
      }
    } catch (err) {
      if (!(err instanceof AiUnavailableError)) console.warn('[ai-pr] draft', (err as Error).message)
      // The Brand DNA template still lets the customer copy something useful.
    }

    const now = new Date().toISOString()
    const { error: oppError } = await db.from('pr_opportunities').update({
      contact_name: contacts.name,
      contact_email: contacts.email,
      submission_url: contacts.submissionUrl,
      status: opportunity.status === 'open' ? 'drafted' : opportunity.status,
      updated_at: now
    }).eq('id', opportunity.id)
    if (oppError) dbError(oppError, 'save outreach contact')

    const { data: existing, error: draftLoadError } = await db.from('pr_outreach_drafts').select('id').eq('opportunity_id', opportunity.id)
      .order('created_at', { ascending: false }).limit(1).maybeSingle()
    if (draftLoadError) dbError(draftLoadError, 'load draft')
    const draftRow = {
      opportunity_id: opportunity.id,
      language,
      subject,
      body,
      send_method: sendMethodFor(source.source_type),
      updated_at: now
    }
    const saved = existing
      ? await db.from('pr_outreach_drafts').update(draftRow).eq('id', existing.id)
      : await db.from('pr_outreach_drafts').insert(draftRow)
    if (saved.error) dbError(saved.error, 'save draft')

    return { ok: true, contactEmail: contacts.email, submissionUrl: contacts.submissionUrl }
  })
}
