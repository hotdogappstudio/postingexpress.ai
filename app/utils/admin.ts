/** Navigation, labels and number formatting for the staff admin area (/admin). */

export interface AdminNavItem {
  to: string; label: string; icon: string; need: StaffPermission
  /**
   * A part of the section that has a permission of its own. Someone who has only that one still sees the menu
   * entry and lands on the part; someone without it never reaches the part.
   */
  part?: { to: string; need: StaffPermission }
}

export const adminNav: AdminNavItem[] = [
  { to: '/admin', label: 'Overview', icon: 'home', need: 'overview.view' },
  { to: '/admin/sales', label: 'Sales', icon: 'trend', need: 'revenue.view' },
  { to: '/admin/marketing', label: 'Marketing', icon: 'megaphone', need: 'marketing.view' },
  { to: '/admin/customers', label: 'Customers', icon: 'users', need: 'customers.view' },
  { to: '/admin/subscriptions', label: 'Subscriptions', icon: 'card', need: 'subscriptions.view' },
  // Promo codes for plans: a percentage or a fixed amount off, typed by the customer when they start a plan.
  { to: '/admin/discounts', label: 'Discount codes', icon: 'tag', need: 'discounts.manage' },
  // Two different things: "AI articles" are written for customers' websites, "Editor articles" are our own Learn guides.
  { to: '/admin/articles', label: 'AI articles', icon: 'pen', need: 'articles.view' },
  { to: '/admin/editor', label: 'Editor articles', icon: 'news', need: 'editor.view' },
  // The public website itself: its pictures and files, and the title and description of each page.
  { to: '/admin/website', label: 'Website', icon: 'globe', need: 'website.view' },
  // Questions from customers, by mailbox. Its Broadcasts tab (one email to every registered user) has its own permission.
  { to: '/admin/inbox', label: 'Inbox', icon: 'chat', need: 'inbox.view', part: { to: '/admin/inbox/broadcasts', need: 'broadcast.send' } },
  { to: '/admin/costs', label: 'Costs', icon: 'report', need: 'costs.view' },
  // Sales is what customers were charged. Accounting is what happened to that money: Stripe's fees and the payouts to our bank.
  { to: '/admin/accounting', label: 'Accounting', icon: 'wallet', need: 'accounting.view' },
  // Scans that failed or finished with a part missing, and why. The menu shows how many issues are open (see admin.vue).
  { to: '/admin/health', label: 'System health', icon: 'bolt', need: 'health.view' },
  // Failed logins, forged calls, hack probes and other alerts. The menu shows how many are unreviewed (see admin.vue).
  { to: '/admin/security', label: 'Security', icon: 'lock', need: 'security.view' },
  { to: '/admin/staff', label: 'Staff & roles', icon: 'shield', need: 'staff.manage' }
]

/** Planned for the next phase. Shown greyed out so the team knows what is coming. Nothing is waiting right now. */
export const adminSoon: { label: string; icon: string }[] = []

/** The menu entry a page belongs to: the longest one its address starts with. */
export const adminNavFor = (path: string) => {
  const clean = path.replace(/\/$/, '') || '/'
  return [...adminNav].reverse().find(n => n.to === '/admin' ? clean === '/admin' : clean === n.to || clean.startsWith(`${n.to}/`))
}

type Can = (permission: StaffPermission) => boolean

/** Whether the menu shows an entry to this person: they may open the section, or the part of it that stands alone. */
export const adminNavShown = (n: AdminNavItem, can: Can) => can(n.need) || (!!n.part && can(n.part.need))

/**
 * Where to send someone who asked for an admin page they may not open, or null when they may open it. A section
 * with a part of its own (Inbox → Broadcasts) sends the person to the half they do have.
 */
export function adminRedirect(path: string, can: Can): string | null {
  const section = adminNavFor(path)
  if (!section) return null
  const clean = path.replace(/\/$/, '') || '/'
  const part = section.part
  if (part && (clean === part.to || clean.startsWith(`${part.to}/`))) return can(part.need) ? null : can(section.need) ? section.to : '/admin'
  if (can(section.need)) return null
  return part && can(part.need) ? part.to : '/admin'
}

// ---------- Numbers ----------

/** Cents as dollars with cents: $1,234.50. Used in tables, where every row should line up. */
export const adminUsd = (cents: number | null | undefined) =>
  cents === null || cents === undefined ? '–' : `${cents < 0 ? '-' : ''}$${(Math.abs(cents) / 100).toLocaleString('en', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`

/** Cents as whole dollars for headline figures: $1,235. Small amounts keep their cents. */
export const adminUsdShort = (cents: number | null | undefined) => {
  if (cents === null || cents === undefined) return '–'
  const abs = Math.abs(cents)
  if (abs < 10_000 && abs % 100 !== 0) return adminUsd(cents)
  return `${cents < 0 ? '-' : ''}$${Math.round(abs / 100).toLocaleString('en')}`
}

/** What the AI cost, given in dollars. These are small, so cents always show. */
export const adminCost = (dollars: number) => `$${dollars.toLocaleString('en', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`

/** Small amounts in dollars, to the tenth of a cent: one AI call often costs less than a cent. */
export const adminCostFine = (dollars: number | null | undefined) =>
  dollars === null || dollars === undefined ? '–' : `$${dollars.toLocaleString('en', { minimumFractionDigits: dollars !== 0 && Math.abs(dollars) < 1 ? 3 : 2, maximumFractionDigits: dollars !== 0 && Math.abs(dollars) < 1 ? 3 : 2 })}`

export const budgetTones: Record<BudgetState, AdminTone> = {
  over: { label: 'Over budget', tone: 'bg-rose-100 text-rose-800' },
  watch: { label: 'Watch', tone: 'bg-amber-100 text-amber-900' },
  ok: { label: 'Within budget', tone: 'bg-emerald-100 text-emerald-800' },
  none: { label: 'Not paying', tone: 'bg-zinc-100 text-zinc-700' }
}

export const pctText = (n: number | null, digits = 1) => (n === null ? '–' : `${n.toFixed(Math.abs(n) >= 100 ? 0 : digits)}%`)
export const ratio = (part: number, whole: number) => (whole > 0 ? part / whole * 100 : null)

// ---------- Dates ----------

const dayDate = (day: string) => new Date(`${day}T00:00:00`)
/** A plain day ('2026-12-08') as "8 Dec 2026". */
export const fmtDay = (day: string, year = true) =>
  dayDate(day).toLocaleDateString('en', { day: 'numeric', month: 'short', ...(year ? { year: 'numeric' } : {}) })
export const fmtRange = (r: AdminRange) => {
  if (r.from === r.to) return fmtDay(r.from)
  return `${fmtDay(r.from, r.from.slice(0, 4) !== r.to.slice(0, 4))} – ${fmtDay(r.to)}`
}
/** A moment in time, shown in the viewer's own time zone. */
export const fmtDate = (iso: string | null | undefined) =>
  iso ? new Date(iso).toLocaleDateString('en', { day: 'numeric', month: 'short', year: 'numeric' }) : '–'
export const fmtDateTime = (iso: string | null | undefined) =>
  iso ? new Date(iso).toLocaleString('en', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false }) : '–'

/** The name of one bar or table row: a day, the week starting that day, or a month. */
export const bucketLabel = (day: string, bucket: AdminBucket, long = false) => {
  if (bucket === 'month') return dayDate(day).toLocaleDateString('en', { month: 'short', year: long ? 'numeric' : '2-digit' })
  const text = fmtDay(day, long)
  return bucket === 'week' && long ? `Week of ${text}` : text
}

/** The name of one point of the trend chart. `at` is the local time the point starts ('2026-12-08T13:00:00'). */
export const trendLabel = (at: string, bucket: TrendBucket, long = false) => {
  if (bucket !== 'hour') return bucketLabel(at.slice(0, 10), bucket, long)
  const hour = `${at.slice(11, 13)}:00`
  return long ? `${fmtDay(at.slice(0, 10), false)}, ${hour}` : hour
}

// ---------- Labels ----------

/** In a table that lists plans, the accounts sold in modules stand together on a row of their own (MODULES_ROW). */
export const planName = (plan: string | null | undefined) => (plan && isPlanId(plan) ? PLANS[plan].name : plan === MODULES_ROW ? 'Modules' : plan ?? '–')
/** What an account is on, in words: its modules when it is sold in modules, otherwise its plan. */
export const planOrModules = (c: Pick<AdminCustomerRow, 'plan' | 'modules'>) => c.modules ?? planName(c.plan)

/** "Visa ·· 4242". Wallets such as Apple Pay come without the last digits. */
export const cardText = (card: AdminCustomerRow['card']) => (!card ? '–' : card.last4 ? `${card.brand} ·· ${card.last4}` : card.brand)

export interface AdminTone { label: string; tone: string }
const TONES = {
  good: 'bg-emerald-100 text-emerald-800',
  info: 'bg-sky-100 text-sky-800',
  warn: 'bg-amber-100 text-amber-900',
  bad: 'bg-rose-100 text-rose-800',
  off: 'bg-zinc-100 text-zinc-700',
  brand: 'bg-secondary text-primary'
} as const
export const adminTones = TONES

/** One badge for where an account stands, the most urgent thing first. */
export function accountBadge(c: Pick<AdminCustomerRow, 'status' | 'cancelAtPeriodEnd' | 'suspended'>): AdminTone {
  if (c.suspended) return { label: 'Suspended', tone: TONES.bad }
  if (c.status === 'past_due') return { label: 'Payment failed', tone: TONES.bad }
  if (c.cancelAtPeriodEnd && (c.status === 'active' || c.status === 'trialing')) return { label: 'Canceling', tone: TONES.warn }
  if (c.status === 'active') return { label: 'Active', tone: TONES.good }
  if (c.status === 'trialing') return { label: 'Free trial', tone: TONES.info }
  if (c.status === 'canceled') return { label: 'Canceled', tone: TONES.off }
  return { label: 'Free', tone: TONES.off }
}

export const paymentLabels: Record<AdminPayment['type'], AdminTone> = {
  subscribed: { label: 'New plan', tone: TONES.good },
  renewed: { label: 'Renewal', tone: TONES.good },
  credit_purchased: { label: 'Credits', tone: TONES.brand },
  refunded: { label: 'Refund', tone: TONES.warn },
  payment_failed: { label: 'Failed', tone: TONES.bad },
  trial_started: { label: 'Trial started', tone: TONES.info },
  canceled: { label: 'Canceled', tone: TONES.off },
  expired: { label: 'Expired', tone: TONES.off },
  plan_changed: { label: 'Plan changed', tone: TONES.off },
  card_updated: { label: 'Card updated', tone: TONES.off }
}
/** Where a broadcast email stands (Inbox → Broadcasts). */
export const broadcastStatuses: Record<BroadcastStatus, AdminTone> = {
  draft: { label: 'Draft', tone: TONES.off },
  sending: { label: 'Sending', tone: TONES.info },
  sent: { label: 'Sent', tone: TONES.good },
  canceled: { label: 'Stopped', tone: TONES.warn }
}
/** Where one language of a broadcast stands. A language with nothing written gets no badge. */
export const broadcastVersionTones: Record<BroadcastVersionState, AdminTone> = {
  empty: { label: 'English', tone: TONES.off },
  auto: { label: 'AI', tone: TONES.info },
  manual: { label: 'By hand', tone: TONES.good },
  stale: { label: 'English changed', tone: TONES.warn }
}

/** Money in, money out, or neither. Refunds show as negative. */
export const paymentAmount = (p: Pick<AdminPayment, 'type' | 'amountCents'>) =>
  p.type === 'refunded' ? adminUsd(-p.amountCents) : p.amountCents > 0 ? adminUsd(p.amountCents) : '–'

// ---------- Accounting ----------

/** Money in any currency, from its smallest unit: $1,234.50, HK$1,234.50. Stripe pays out in our bank's currency. */
export const adminMoney = (amount: number | null | undefined, currency: string) =>
  amount === null || amount === undefined ? '–' : formatMoney(amount, currency)

const PAYOUT_STATUSES: Record<string, AdminTone> = {
  paid: { label: 'Paid', tone: TONES.good },
  in_transit: { label: 'On the way', tone: TONES.info },
  pending: { label: 'Being prepared', tone: TONES.info },
  failed: { label: 'Failed', tone: TONES.bad },
  canceled: { label: 'Canceled', tone: TONES.off }
}
/** A word Stripe has not used before is shown as it is, not hidden. */
const readable = (v: string) => v.replace(/_/g, ' ').replace(/^\w/, ch => ch.toUpperCase())
export const payoutStatus = (status: string): AdminTone => PAYOUT_STATUSES[status] ?? { label: readable(status), tone: TONES.off }

export const ledgerKinds: Record<LedgerKind, AdminTone> = {
  payment: { label: 'Payment', tone: TONES.good },
  refund: { label: 'Refund', tone: TONES.warn },
  dispute: { label: 'Dispute', tone: TONES.bad },
  fee: { label: 'Stripe fee', tone: TONES.off },
  payout: { label: 'Payout', tone: TONES.info },
  other: { label: 'Adjustment', tone: TONES.off }
}

const DISPUTE_STATUSES: Record<string, AdminTone> = {
  needs_response: { label: 'Needs our answer', tone: TONES.bad },
  warning_needs_response: { label: 'Early warning: needs our answer', tone: TONES.bad },
  appeal_needs_response: { label: 'Appeal: needs our answer', tone: TONES.bad },
  under_review: { label: 'Bank is deciding', tone: TONES.info },
  warning_under_review: { label: 'Early warning: bank is deciding', tone: TONES.info },
  appeal_under_review: { label: 'Appeal: bank is deciding', tone: TONES.info },
  won: { label: 'Won', tone: TONES.good },
  lost: { label: 'Lost', tone: TONES.off },
  warning_closed: { label: 'Early warning closed', tone: TONES.off },
  prevented: { label: 'Prevented', tone: TONES.off }
}
export const disputeStatus = (status: string): AdminTone => DISPUTE_STATUSES[status] ?? { label: readable(status), tone: TONES.off }
/** The bank's reason for a dispute, for example "Product not received". */
export const disputeReason = readable

export const articleStatuses: Record<AdminArticleRow['status'], AdminTone> = {
  planned: { label: 'Planned', tone: TONES.off },
  writing: { label: 'Writing', tone: TONES.info },
  draft: { label: 'Draft', tone: TONES.brand },
  publishing: { label: 'Publishing', tone: TONES.info },
  published: { label: 'Published', tone: TONES.good },
  failed: { label: 'Failed', tone: TONES.bad }
}
export const ARTICLE_STATUS_ORDER = ['planned', 'writing', 'draft', 'publishing', 'published', 'failed'] as const

/** Editor articles: our own Learn guides. */
export const editorStatuses: Record<EditorStatus, AdminTone> = {
  idea: { label: 'Idea', tone: TONES.off },
  writing: { label: 'Writing', tone: TONES.info },
  draft: { label: 'Draft to check', tone: TONES.brand },
  published: { label: 'Published', tone: TONES.good },
  failed: { label: 'Failed', tone: TONES.bad }
}
export const EDITOR_STATUS_ORDER = ['published', 'draft', 'idea', 'writing', 'failed'] as const

const AUDIT_LABELS: Record<string, string> = {
  'plan.change': 'Changed the plan',
  'plan.change_later': 'Set the plan to change at the renewal',
  'plan.keep': 'Dropped a plan change that was waiting for the renewal',
  'plan.cancel': 'Set the plan to cancel at period end',
  'plan.cancel_now': 'Canceled the plan immediately',
  'plan.resume': 'Kept a plan that was set to cancel',
  'modules.down_later': 'Set a module to move down a size at the renewal',
  'trial.extend': 'Extended the free trial',
  'credits.add': 'Added credits',
  'credits.remove': 'Took credits back',
  'account.suspend': 'Suspended the account',
  'account.unsuspend': 'Lifted the suspension',
  // Written by the job that removes an ended account's data after 90 days (server/services/dataRemoval.service.ts), not by a person.
  'data.remove_warned': 'Emailed the owner that the account\'s data will be removed (the warning 14 days before)',
  'data.remove_started': 'Began removing the account\'s data, 90 days after its plan ended',
  'data.remove_stopped': 'Stopped removing the account\'s data: the account was no longer due (its team and connections were already gone)',
  'data.removed': 'Removed the account\'s data, 90 days after its plan ended',
  'payment.refund': 'Refunded a payment',
  'invoice.resend': 'Sent the receipt and invoice of a payment again',
  'accounting.sync': 'Copied payouts and fees from Stripe by hand',
  'export.accounting': 'Exported accounting records (CSV)',
  'article.retry': 'Started a failed article again',
  'article.delete': 'Deleted an article',
  'editor.idea': 'Added an Editor article idea',
  'editor.suggest': 'Asked the AI for Editor article ideas',
  'editor.write': 'Had the AI write an Editor article',
  'editor.rewrite': 'Had the AI write an Editor article again',
  'editor.publish': 'Published an Editor article',
  'editor.unpublish': 'Took an Editor article off the website',
  'editor.edit_live': 'Edited a live Editor article',
  'editor.delete': 'Deleted an Editor article',
  'remark.delete': 'Deleted a staff remark',
  'ticket.status': 'Changed the status of an Inbox question',
  'ticket.reply': 'Replied to a customer from the Inbox',
  'ticket.forward': 'Forwarded an Inbox conversation by email',
  'broadcast.create': 'Started a broadcast email draft',
  'broadcast.delete': 'Deleted a broadcast email draft',
  'broadcast.translate': 'Had the AI translate a broadcast email',
  'broadcast.test': 'Sent themselves a test of a broadcast email',
  'broadcast.send': 'Sent a broadcast email to every registered user',
  'broadcast.cancel': 'Stopped a broadcast email that was going out',
  'broadcast.footer': 'Saved the usual footer of broadcast emails',
  'broadcast.footer_forget': 'Removed the usual footer of broadcast emails',
  'staff.add': 'Added a staff member',
  'staff.update': 'Changed a staff member',
  'staff.remove': 'Removed a staff member',
  'staff.link': 'Emailed a staff member a password link',
  'staff.password': 'Chose a new staff password',
  'staff.two_step': 'Set up two-step login',
  'staff.two_step_reset': "Reset a staff member's two-step login",
  'export.payments': 'Exported payments (CSV)',
  'export.costs': 'Exported AI costs (CSV)',
  'costs.check': 'Ran the cost check by hand',
  'health.resolve': 'Marked a System health issue as solved',
  'security.review': 'Marked a Security alert as reviewed',
  'insights.categories': 'Filled in website categories',
  'marketing.spend_set': 'Entered ad spend',
  'marketing.spend_delete': 'Deleted ad spend',
  'discount.create': 'Created a discount code',
  'discount.update': 'Changed a discount code',
  'website.file_upload': 'Uploaded a website file',
  'website.file_replace': 'Replaced a website file with a new version',
  'website.file_rename': 'Renamed a website file',
  'website.file_alt': 'Changed the alt text of a website file',
  'website.file_move': 'Moved a website file to another folder',
  'website.file_delete': 'Deleted a website file',
  'website.folder_add': 'Added a folder for website files',
  'website.folder_rename': 'Renamed a folder for website files',
  'website.folder_delete': 'Deleted a folder for website files',
  'website.page_text': 'Changed the title or description of a page',
  'website.page_reset': 'Put the title and description of a page back to the original',
  'website.picture_set': 'Chose a picture for a page',
  'website.picture_reset': 'Put the original picture of a page back',
  'website.text_publish': 'Published new text on a page',
  'website.text_reset': 'Put the text of a page back to the original',
  'website.review_add': 'Added a customer review',
  'website.review_edit': 'Changed a customer review',
  'website.review_approve': 'Approved a customer review',
  'website.review_reward': 'Gave the thank-you credit for a review',
  'website.review_hide': 'Hid a customer review',
  'website.review_wait': 'Put a customer review back to waiting',
  'website.review_home': 'Changed which reviews the home page shows',
  'website.review_translation': 'Changed the English translation of a review',
  'website.review_order': 'Changed the order of the reviews',
  'website.review_delete': 'Deleted a customer review'
}
export const auditLabel = (action: string) => AUDIT_LABELS[action] ?? action

/** The details of a logged action as one readable line. */
export function auditDetail(item: AdminAuditItem): string {
  const d = item.detail
  const parts: string[] = []
  const text = (v: unknown): string => (Array.isArray(v) ? (v.length ? v.join(', ') : 'none') : typeof v === 'object' && v !== null ? Object.entries(v).map(([k, x]) => `${k}: ${x === null ? 'role default' : text(x)}`).join(', ') : String(v))
  for (const [key, value] of Object.entries(d)) {
    if (value === null || value === undefined || value === '' || key === 'note' || key === 'reason') continue
    if (key === 'amountCents' || key === 'paidCents') parts.push(`${key === 'amountCents' ? 'refunded' : 'of'} ${adminUsd(Number(value))}`)
    else if (key === 'until') parts.push(`until ${fmtDate(String(value))}`)
    else if (key === 'starts') parts.push(`starts ${fmtDate(String(value))}`)
    else if (key === 'article') continue
    else if (key === 'writer') parts.push(`written by ${text(value)}`)
    else parts.push(`${key}: ${text(value)}`)
  }
  const why = d.note || d.reason
  if (why) parts.push(`“${why}”`)
  return parts.join(' · ')
}

// ---------- Customer activity (audit_log), privacy-safe for staff ----------

/** Footprint labels for what the customer did. Never article titles, review text or other private content. */
const CUSTOMER_ACTIVITY_LABELS: Record<string, string> = {
  'account.signup': 'Signed up with email',
  'account.email_verified': 'Confirmed their email',
  'scan.completed': 'Scan completed',
  'scan.failed': 'Scan failed',
  'plan.start': 'Started a plan',
  'plan.subscribe': 'Started the paid plan',
  'plan.change': 'Changed the plan',
  'plan.change_later': 'Set the plan to change at the renewal',
  'plan.keep': 'Dropped a plan change that was waiting for the renewal',
  'plan.cancel': 'Canceled the plan',
  'plan.resume': 'Kept the plan',
  'plan.websites': 'Chose the websites a plan works on',
  'credits.buy': 'Bought extra credits',
  'billing.card': 'Updated the payment card',
  'site.add': 'Added a website',
  'site.remove': 'Removed a website',
  'site.location': 'Set the website location',
  'site.platform': 'Said which platform the website is built with',
  'site.autopilot': 'Changed Autopilot',
  'site.routine': 'Changed the scan routine',
  'brand.add': 'Added a brand',
  'brand.update': 'Changed a brand',
  'brand.archive': 'Archived a brand',
  'brand.restore': 'Restored a brand',
  'brand.voice': 'Changed the voice of a brand',
  'brand.fact_add': 'Added a product or fact to a brand',
  'brand.fact_update': 'Changed a product or fact of a brand',
  'brand.fact_remove': 'Removed a product or fact of a brand',
  'brand.rule_add': 'Added a rule to a brand',
  'brand.rule_remove': 'Removed a rule of a brand',
  'brand.read': 'Had the website of a brand read by the AI',
  'brand.suggestions_accept': 'Accepted suggestions for a brand',
  'brand.suggestions_dismiss': 'Dismissed suggestions for a brand',
  'brand.market_add': 'Added a market to a brand',
  'brand.market_update': 'Changed a market of a brand',
  'brand.market_remove': 'Removed a market of a brand',
  'campaign.add': 'Started a campaign',
  'campaign.remove': 'Deleted a campaign',
  'campaign.template': 'Saved a campaign as a template',
  'campaign.template_remove': 'Deleted a campaign template',
  'campaign.product': 'Had the AI look at product photos',
  'campaign.offer': 'Confirmed an offer for a campaign',
  'campaign.offer_remove': 'Took back the offer of a campaign',
  'campaign.ideas': 'Asked the AI for campaign ideas',
  'campaign.write': 'Had posts written by the AI',
  'campaign.rewrite': 'Had a post written again by the AI',
  'campaign.picture_make': 'Had a picture made by the AI',
  'campaign.post_add': 'Wrote a post',
  'campaign.post_edit': 'Changed a post',
  'campaign.post_remove': 'Deleted a post',
  'post.approve': 'Approved posts',
  'post.withdraw': 'Took back the OK for a post',
  'post.plan': 'Planned posts',
  'post.posted': 'Marked a post as posted by hand',
  'post.unposted': 'Marked a post as not posted',
  'article.create': 'Added an article',
  'article.plan': 'Planned articles',
  'article.share': 'Changed the article schedule',
  'article.publish': 'Published an article',
  'article.posted': 'Marked an article as posted',
  'article.embed': 'Changed an article embed',
  'embed.rotate': 'Changed embed links',
  'content.brief': 'Updated the writing brief',
  'blog.connect': 'Connected an online store / blog',
  'blog.disconnect': 'Disconnected the blog',
  'social.connect': 'Connected a social network',
  'social.disconnect': 'Disconnected a social network',
  'social.write': 'Turned an article into social posts',
  'social.post': 'Posted to a social network',
  'social.autopilot': 'Changed automatic social posts',
  'integration.connect': 'Connected Google',
  'integration.disconnect': 'Disconnected Google',
  'local.link': 'Linked a Google Business location',
  'local.reply': 'Replied to a Google review',
  'settings.update': 'Updated settings',
  'security.password': 'Changed their password',
  'security.signout-all': 'Signed out of all devices',
  'team.invite': 'Invited a team member',
  'team.remove': 'Removed a team member',
  'team.disable': 'Turned off a team member',
  'team.enable': 'Turned on a team member',
  'team.permissions': 'Changed team permissions',
  'team.plans': 'Chose the plans a team member uses',
  'review.save': 'Sent a review of PostingExpress.ai',
  'review.delete': 'Deleted their review of PostingExpress.ai'
}

export const customerActivityLabel = (action: string) => CUSTOMER_ACTIVITY_LABELS[action] ?? action

/** Domain-like token at the end of common detail strings (`… for example.com`). */
const domainAtEnd = (detail: string) => {
  const m = detail.match(/\b(?:for|to)\s+([a-z0-9](?:[a-z0-9.-]*[a-z0-9])?\.[a-z]{2,})\s*$/i)
  return m?.[1] ?? ''
}

/**
 * Safe secondary line for the admin Customer activity card. Strips article topics, business names and
 * review names; keeps domains, platforms, Google services and other footprint facts.
 */
export function customerActivityDetail(action: string, detail: string): string {
  const text = detail.trim()
  if (!text) return ''

  if (action === 'article.create') return domainAtEnd(text)
  if (action === 'article.publish') return '' // detail is only the title/topic
  if (action.startsWith('brand.') || action.startsWith('campaign.') || action.startsWith('post.')) return '' // the detail names the customer's brand
  if (action === 'article.share') {
    const m = text.match(/^([a-z0-9](?:[a-z0-9.-]*[a-z0-9])?\.[a-z]{2,})\s*:/i)
    return m?.[1] ?? ''
  }
  if (action === 'local.link' || action === 'local.reply') return domainAtEnd(text)
  if (action === 'site.location') {
    const m = text.match(/location of\s+([a-z0-9](?:[a-z0-9.-]*[a-z0-9])?\.[a-z]{2,})\s+to\b/i)
    return m?.[1] ?? ''
  }
  if (action === 'site.add' || action === 'site.remove') {
    return text.replace(/^Added\s+/i, '').replace(/^Removed\s+/i, '')
  }
  if (action === 'site.autopilot') {
    // "example.com: Autopilot on" — domain + what changed (no private content)
    return text
  }
  if (action === 'blog.connect') {
    // "Connected WordPress for example.com" → keep platform + domain
    const m = text.match(/^Connected\s+(.+?)\s+for\s+([a-z0-9](?:[a-z0-9.-]*[a-z0-9])?\.[a-z]{2,})\s*$/i)
    return m ? `${m[1]} · ${m[2]}` : text
  }
  if (action === 'social.connect') {
    // "Connected Facebook (Bloom & Co) for example.com" → keep the network and the domain, not the account's name
    const m = text.match(/^Connected\s+([^(]+?)\s*(?:\(.*\))?\s+for\s+([a-z0-9](?:[a-z0-9.-]*[a-z0-9])?\.[a-z]{2,})\s*$/i)
    return m ? `${m[1]} · ${m[2]}` : domainAtEnd(text)
  }
  // 'Wrote 3 social posts from "…"' and 'Posted to Threads: "…"': keep what was done, not the article's title.
  if (action === 'social.write') return text.replace(/\s+from\s+".*$/s, '')
  if (action === 'social.post') return text.replace(/:\s+".*$/s, '')
  if (action === 'integration.connect') {
    // "Connected Google (Search Console, Analytics)" → keep the services list
    const m = text.match(/^Connected Google\s*\((.+)\)\s*$/i)
    return m?.[1] ?? text
  }
  if (action === 'scan.completed' || action === 'scan.failed') return text
  if (action.startsWith('article.') || action === 'content.brief' || action === 'embed.rotate'
    || action === 'blog.disconnect') {
    return domainAtEnd(text)
  }

  // Billing, team, settings, security, reviews: already footprint-safe.
  return text
}
