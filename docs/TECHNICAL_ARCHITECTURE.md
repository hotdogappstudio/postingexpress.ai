# Technical Architecture

## Decisions (31 December 2026)
These replace the matching lines of the recommended stack below, which was written for an empty project.

- **Application:** keep the existing Nuxt 4, Vue and TypeScript code as the modular monolith. No Next.js or NestJS.
- **Database:** Supabase PostgreSQL with the SQL migrations in `supabase/migrations`. No Prisma or Drizzle.
- **SEO features inherited from SEOExpress:** hidden, not deleted.
- **Workspaces:** one workspace per person in the MVP, with tables that allow several later. A workspace holds several brands.
- **First platform to validate:** Instagram, with Facebook Pages through the same Meta app.

Proposed, to be confirmed when the milestone that needs them starts:

- **Background jobs:** a `jobs` table in PostgreSQL run by the Vercel cron, instead of Redis and BullMQ.
- **Files:** Supabase Storage, instead of R2 or S3.
- **AI:** an `AiProvider` interface around the existing OpenRouter code.

## Recommended initial stack
Use this as a pragmatic default; confirm versions and hosting choices before implementation.

- Frontend: Next.js + TypeScript + React.
- Backend: TypeScript with NestJS, or Next.js server routes for a deliberately small MVP.
- Database: PostgreSQL.
- ORM: Prisma or Drizzle.
- Queue/cache: Redis + BullMQ.
- Authentication: Supabase Auth or Auth.js.
- File storage: Cloudflare R2 or S3-compatible storage.
- CDN/WAF: Cloudflare.
- Payments: Stripe (verify availability and tax/payment requirements for target markets).
- AI: provider abstraction supporting OpenAI and other approved providers.
- Web research: search provider abstraction.
- Website crawling: Firecrawl or a controlled crawler.
- Monitoring: Sentry plus structured application logs.

Do not operate proprietary GPUs for the initial product. Use hosted model APIs until usage economics justify another approach.

## Suggested service boundaries
- Identity & Workspace Service
- Brand Brain Service
- Market Localization Service
- Website Ingestion/Crawling Service
- Asset/Media Service
- Campaign & Content Service
- AI Orchestration Service
- Social Account Connection Service
- Publishing/Scheduling Service
- Analytics Service
- Billing & Usage Ledger
- Audit/Notification Service

These can begin as modules in a modular monolith. Avoid premature microservices.

## Core data model (initial entities)
- User
- Workspace
- WorkspaceMember
- Brand
- BrandSource
- BrandFact
- BrandVoiceProfile
- BrandRule
- ProductOrService
- GlossaryTerm
- MarketProfile
- Platform
- SocialAccount
- Campaign
- ContentDraft
- ContentVariant
- MediaAsset
- Approval
- ScheduledPost
- PublishAttempt
- TrendResearchItem
- AnalyticsSnapshot
- UsageLedgerEntry
- Subscription
- AuditEvent

Use tenant/workspace ownership consistently. Add database constraints and indexes for tenant isolation and common queries.

## AI orchestration
- Use asynchronous jobs for crawling, research, generation, media processing and publishing.
- Every job has a stable ID, status, timestamps, retry policy and error detail.
- Use idempotency keys for generation billing and publishing.
- Track model/provider, prompt version, input/output usage and cost estimates.
- Store generated outputs and source references.
- Make workflows resumable; do not rely on one long-running HTTP request.
- Use provider adapters so model vendors can be changed without rewriting product logic.

## Credit ledger
Implement a transactional ledger:
1. Reserve estimated credits before expensive work.
2. Commit actual usage after success.
3. Refund or release reservation on failure/cancellation.
4. Use idempotency keys to prevent duplicate charges.
5. Prevent concurrent requests from driving balances negative.
6. Keep an immutable usage history.

Avoid unlimited expensive image/video generation in low-cost plans.

## Social publishing adapters
Create a common internal interface, but keep platform-specific logic separate:
- OAuth connection and token refresh.
- Permission/scope validation.
- Media upload and processing.
- Platform-specific content validation.
- Scheduling/publishing.
- Rate limits and retries.
- Error mapping and user-readable status.
- Publish result IDs and audit events.

Never assume a platform supports a given post type or direct publishing. Validate current API documentation, app review requirements, account types, regional restrictions, rate limits and pricing before implementation. Where direct publishing is unavailable, provide a prepared draft/export/manual completion flow.

## Security and reliability
- Encrypt tokens and sensitive credentials at rest.
- Keep secrets server-side; never expose provider keys to the browser.
- Apply role-based access control.
- Validate all uploaded files and use signed URLs.
- Add rate limiting and abuse controls.
- Keep audit logs for account connections, approvals and publishing.
- Verify webhook signatures.
- Use least-privilege OAuth scopes.
- Add tenant-isolation tests.
- Add backups and a documented restore procedure.

## SEOExpress synergy
Consider sharing reusable infrastructure such as Brand Brain, website ingestion, glossary and content storage. Keep the social product's user experience and product boundaries distinct initially. Add an explicit integration later to repurpose SEOExpress articles into social campaigns.
