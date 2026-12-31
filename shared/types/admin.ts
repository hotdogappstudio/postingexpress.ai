import type { LedgerKind, LedgerTotals } from '../utils/accounting'
import type { AdminBucket, AdminRange, TrendBucket } from '../utils/adminRange'
import type { BroadcastAudience, BroadcastStatus, BroadcastTexts, BroadcastVersionState } from '../utils/broadcast'
import type { ActivityDayState, BudgetState, ModuleCheckRow, PlanCheckRow, UsageSection } from '../utils/costs'
import type { DiscountTerms } from '../utils/discounts'
import type { EditorLevel, EditorStatus, EditorTopic } from '../utils/editor'
import type { ModuleId } from '../utils/entitlements'
import type { InboxLangId } from '../utils/inboxTranslate'
import type { CountryBox } from '../utils/insights'
import type { MarketingChannelId } from '../utils/marketing'
import type { SurveyReport } from '../utils/planSurvey'
import type { SignupFunnelRow } from '../utils/signupSteps'
import type { SiteTranslateReport } from '../utils/siteTranslate'
import type { CreditBalances, CreditKind, PlanId, PlanStatus } from '../utils/plans'
import type { StaffInboxId, StaffPermission, StaffRole } from '../utils/staff'
import type { ActivityItem, BillingEvent } from './api'

/**
 * What comes after a right staff password: the code from the authenticator app, or, for someone who has not set it
 * up yet, a QR code to scan first (`secret` is the same key, to type in by hand). `qr` is an SVG made by the server.
 */
export type AdminLoginStep = { step: 'code' } | { step: 'setup'; qr: string; secret: string }
/** After an emailed staff link saves a password and two-step login is not on yet: log in with that password next. */
export type AdminResetResult = AdminLoginStep | { step: 'password' }

/** The logged-in staff member. */
export interface AdminMe {
  id: string
  email: string
  role: StaffRole
  permissions: StaffPermission[]
  /** 'stripe' when real cards are charged, 'simulated' in test mode. */
  billingProvider: 'stripe' | 'simulated'
}

/** Money for a period, in cents. Only sent to roles that may see company revenue. */
export interface AdminRevenueKpis {
  subscriptionCents: number
  /** First payments of a plan. */
  newCents: number
  renewalCents: number
  /** Pay-as-you-go credit packs. */
  creditsCents: number
  refundsCents: number
  /** Plans + credits - refunds. */
  netCents: number
  payments: number
  payingCustomers: number
  refunds: number
  failedPayments: number
  failedCents: number
}

export interface AdminKpis {
  revenue: AdminRevenueKpis | null
  signups: number
  trialsStarted: number
  /** Of the trials started in the period, how many have paid since. */
  trialsConverted: number
  /** Accounts whose first plan payment fell in the period. */
  newPaying: number
  cancellations: number
  /** Cancellations by accounts that had paid at least once. */
  churnedPaid: number
  articlesWritten: number
  articlesFailed: number
  articlesPublished: number
  scans: number
  /** The totals kept on each article and scan, in USD. */
  articleCostUsd: number
  scanCostUsd: number
  /** Every paid AI and data call in the period, in USD: failed and repeated ones, topic ideas and our own guides included. */
  aiCostUsd: number
}

export interface AdminSeriesPoint {
  /** First day of the bucket. */
  bucket: string
  subscriptionCents: number
  newCents: number
  renewalCents: number
  creditsCents: number
  refundsCents: number
  netCents: number
  payments: number
  refunds: number
  failed: number
}

export interface AdminPlanRow {
  /** A plan sold before the modules, or 'modules' for the accounts sold in modules together (see MODULES_ROW). */
  plan: string
  cycle: string
  active: number
  trialing: number
  pastDue: number
  /** Null for roles that may not see revenue. */
  mrrCents: number | null
}

/** One module at one size, right now. An account that holds two modules is counted once in each. */
export interface AdminModuleSizeRow {
  module: ModuleId
  size: PlanId
  /** Accounts paying for it right now, failed payments included. */
  paying: number
  /** Accounts on a free trial of it. */
  trialing: number
  /**
   * What it brings in per month: its part of what those paying accounts pay (an account's price is shared between
   * its modules by their list prices). Null for roles that may not see revenue.
   */
  mrrCents: number | null
}

/** The accounts sold in modules, right now: how many hold each module at each size, and what the modules bring in. */
export interface AdminModuleReport {
  /** Accounts sold in modules that are paying right now (failed payments included), and that are on a free trial. */
  paying: number
  trialing: number
  /** What the paying ones pay per month together. Null for roles that may not see revenue. */
  mrrCents: number | null
  /** Every module on sale at every size, also at zero, and any other module somebody holds. */
  rows: AdminModuleSizeRow[]
}

/** Where the subscriber base stands right now (not tied to the chosen period). */
export interface AdminSnapshot {
  active: number
  trialing: number
  pastDue: number
  /** Active or on trial, but set to end at the period end. */
  canceling: number
  canceled: number
  free: number
  mrrCents: number | null
  atRiskMrrCents: number | null
  byPlan: AdminPlanRow[]
  /** The accounts sold in modules among the numbers above, module by module. */
  modules: AdminModuleReport
}

export interface AdminPayment {
  id: number
  createdAt: string
  userId: string
  email: string
  name: string | null
  type: BillingEvent['type']
  plan: string | null
  amountCents: number
  detail: string | null
  cardLast4: string | null
  invoiceNumber: string | null
  /** A paid Stripe invoice or a simulated payment that staff can refund. */
  refundable: boolean
  /** Paid by card through Stripe, so a refund sends real money back. */
  viaStripe: boolean
}

export interface AdminCustomerRow {
  id: string
  email: string
  name: string | null
  createdAt: string
  lastSeenAt: string | null
  plan: string
  status: PlanStatus
  cycle: string
  periodEnd: string | null
  trialEnd: string | null
  graceUntil: string | null
  cancelAtPeriodEnd: boolean
  /** A smaller plan that starts on the renewal day (`periodEnd`); until then `plan` is what was paid for. Null: nothing is waiting. */
  pendingPlan: string | null
  /**
   * For an account sold in modules: what it holds, by name ("SEO & GEO Scan Growth + AI Content Explore"). `plan` is
   * then only the largest size it holds. Null on a plan sold before the modules.
   */
  modules: string | null
  /** For an account sold in modules: what it will hold from the renewal day on, by name. Null: nothing is waiting. */
  pendingModules: string | null
  provider: string
  card: { brand: string; last4: string } | null
  suspended: boolean
  sites: number
  articles: number
  /** Null for roles that may not see customer payments. */
  paidCents: number | null
  refundedCents: number | null
  lastPaidAt: string | null
  /** What this plan adds to MRR. Null when not paying, or for roles that may not see revenue. */
  mrrCents: number | null
}

export interface AdminPage<T> { rows: T[]; total: number; page: number; pageSize: number }

/** One point of the trend chart at the top of the Overview. */
export interface AdminTrendPoint {
  /** The local time the hour, day, week or month starts, as 'YYYY-MM-DDTHH:mm:ss' in the viewer's time zone. */
  bucket: string
  visits: number
  signups: number
  /** 7-day free trials started. */
  trials: number
  /** Plan payments (first payments and renewals, before refunds). Null for roles that may not see revenue. */
  salesCents: number | null
}

export interface AdminTrend {
  bucket: TrendBucket
  series: AdminTrendPoint[]
  /** The period of the same length just before, point for point. */
  previousSeries: AdminTrendPoint[]
  /** When the first visit was counted. Null when none has been yet. Earlier times have no visit numbers. */
  visitsSince: string | null
}

export interface AdminOverview {
  range: AdminRange
  previous: AdminRange
  bucket: AdminBucket
  kpis: AdminKpis
  previousKpis: AdminKpis
  trend: AdminTrend
  /** Empty for roles that may not see revenue. */
  series: AdminSeriesPoint[]
  snapshot: AdminSnapshot
  recentPayments: AdminPayment[]
  recentSignups: AdminCustomerRow[]
  /** This month's 25% check in one line. Null for roles that may not see costs. */
  costCheck: { month: string; paying: number; over: number; watch: number } | null
  /** Customers by country: counts only. Null for roles that may not see customers. */
  countries: CountryBox | null
  /** Scanned websites with no category yet (the one-off fill-in). Null for everyone but super admins. */
  sitesWithoutCategory: number | null
}

export interface AdminRevenueByPlan { plan: string | null; subscriptionCents: number; creditsCents: number; refundsCents: number; payments: number }
export interface AdminTopCustomer { id: string; email: string; name: string | null; plan: string | null; status: string | null; netCents: number; payments: number }

export interface AdminSales {
  range: AdminRange
  previous: AdminRange
  bucket: AdminBucket
  kpis: AdminRevenueKpis
  previousKpis: AdminRevenueKpis | null
  series: AdminSeriesPoint[]
  /** The period before, bucket by bucket, when comparing. */
  previousSeries: AdminSeriesPoint[] | null
  byPlan: AdminRevenueByPlan[]
  topCustomers: AdminTopCustomer[]
  snapshot: AdminSnapshot
}

export interface AdminAuditItem {
  id: number
  actor: string
  role: string | null
  action: string
  targetUserId: string | null
  detail: Record<string, unknown>
  createdAt: string
}

export interface AdminArticleRow {
  id: string
  userId: string
  email: string
  domain: string
  topic: string
  title: string | null
  status: 'planned' | 'writing' | 'draft' | 'publishing' | 'published' | 'failed'
  source: 'autopilot' | 'manual'
  paidWith: 'plan' | 'credit' | 'trial'
  language: string
  costUsd: number
  seoScore: number | null
  error: string | null
  plannedFor: string
  writingStartedAt: string | null
  publishedAt: string | null
  publishedUrl: string | null
  createdAt: string
  updatedAt: string
}

export interface AdminArticleDetail extends AdminArticleRow {
  metaDescription: string | null
  keywords: string[]
  html: string | null
  imageUrl: string | null
}

export interface AdminArticleStats {
  /** Every article by status, right now. */
  pipeline: Record<string, number>
  /** "Writing" for over 30 minutes: the job probably died. */
  stuck: number
  written: number
  failed: number
  published: number
  costUsd: number
  avgScore: number | null
  autopilot: number
  manual: number
  paidWith: Record<string, number>
}

export interface AdminArticleSeriesPoint { bucket: string; written: number; failed: number; costUsd: number }

export interface AdminArticles {
  range: AdminRange
  bucket: AdminBucket
  stats: AdminArticleStats
  series: AdminArticleSeriesPoint[]
}

/** One module an account holds, with the websites and people on it against what its size allows. */
export interface AdminCustomerModule {
  module: ModuleId
  /** "SEO & GEO Scan Growth". */
  name: string
  size: PlanId
  /** Its list price per month at the account's billing cycle, in cents. */
  monthlyCents: number
  /** The websites it works on, and how many its size allows. */
  sites: string[]
  siteLimit: number
  /** The people who may use it (emails, the owner first), and how many seats its size has. */
  people: string[]
  seatLimit: number
  /** The size it moves to at the renewal. Null: it stays as it is. 'removed': it is given up at the renewal. */
  coming: PlanId | 'removed' | null
}

/** What an account sold in modules holds and pays. */
export interface AdminCustomerModules {
  /** "SEO & GEO Scan Growth + AI Content Explore". */
  name: string
  parts: AdminCustomerModule[]
  /** What it pays per month before any discount, in cents. A yearly payer is charged 12 of them at once. */
  monthlyCents: number
  /** A change that waits for the renewal: what the account holds from `from` on, and what it pays per month then. */
  waiting: { name: string; from: string; monthlyCents: number } | null
}

export interface AdminCustomerDetail {
  customer: AdminCustomerRow
  /** Set for an account sold in modules. Null on a plan sold before the modules. */
  modules: AdminCustomerModules | null
  loginMethods: string[]
  suspension: { reason: string; at: string } | null
  credits: CreditBalances
  sites: {
    id: string; domain: string; autopilot: boolean; autoPublish: boolean; createdAt: string
    /** The country the customer chose for this website (ISO code). Null until they have been asked. */
    country: string | null
    /** From the fixed lists in shared/utils/siteCategories.ts. Null until a scan has been classified. */
    category: string | null
    sellingModel: string | null
  }[]
  insights: AdminCustomerInsights
  team: { email: string; role: string; status: string }[]
  usage: { articlesByStatus: Record<string, number>; articleCostUsd: number; scans: number; scanCostUsd: number }
  /** What this customer cost us against their budget. Null for roles that may not see costs. */
  cost: AdminCustomerCost | null
  /** Null for roles that may not see customer payments. */
  payments: AdminPayment[] | null
  /** Null for roles that may not read articles. */
  articles: AdminArticleRow[] | null
  /** What staff did to this account. */
  activity: AdminAuditItem[]
  /**
   * What the customer (and their team) did in the dashboard. Footprint only — the admin UI maps actions to
   * safe labels and never shows private content from the raw detail strings.
   */
  customerActivity: ActivityItem[]
  /** What staff wrote about this customer, newest first. The customer never sees these. */
  remarks: AdminRemark[]
}

/** A remark a staff member wrote on a customer's page. */
export interface AdminRemark {
  id: string
  body: string
  /** The writer's staff email. */
  author: string
  role: StaffRole | null
  createdAt: string
  /** True for the writer and for super admins. */
  canDelete: boolean
}

/** What we know about where a customer is and how they came to us. */
export interface AdminCustomerInsights {
  /** The country the customer chose themselves (ISO code). Null until they have answered. */
  country: string | null
  /** Where they were when we first saw them logged in. An estimate. */
  signupCountry: string | null
  /** Null for accounts created before this was recorded. */
  source: { source: string | null; medium: string | null; campaign: string | null; referrer: string | null; landing: string | null; firstVisitAt: string } | null
  /** The last day (UTC) somebody of the account opened a page. */
  lastActiveOn: string | null
  /** Their latest answer to "why are you canceling?". */
  cancel: { reason: string; comment: string; plan: string | null; at: string } | null
}

// ---------- Costs: every paid AI and data call ----------

export interface AdminCostTotals {
  costUsd: number
  calls: number
  /** Money spent on calls that failed or whose answer could not be used. */
  failedCostUsd: number
  failedCalls: number
  /** Our own use: Editor articles and website categories. */
  internalCostUsd: number
  trialCostUsd: number
  /** Jobs paid for with extra credits the customer bought. */
  creditCostUsd: number
  autopilotCostUsd: number
  /** Calls made outside any job. Should be zero: anything here is a call somebody forgot to label. */
  untaggedCostUsd: number
  untaggedCalls: number
}

export interface AdminCostFeature {
  feature: string
  costUsd: number
  calls: number
  failedCostUsd: number
  /** Whole jobs (one scan, one article). Zero when the feature is not tied to one. */
  units: number
  avgUnitUsd: number | null
  maxUnitUsd: number | null
}

export interface AdminCostSeriesPoint { bucket: string; seo: number; geo: number; content: number; internal: number }

export interface AdminCostBill {
  provider: string
  from: string
  to: string
  /** What the provider says we spent between the two readings. */
  billedUsd: number
  /** What we recorded in the same time. */
  recordedUsd: number
  gapUsd: number
  flagged: boolean
}

export interface AdminCostAlert {
  id: number
  kind: 'over_budget' | 'watch' | 'spike' | 'bill_gap'
  accountId: string | null
  email: string | null
  period: string
  detail: Record<string, unknown>
  createdAt: string
}

/** One API key of this project on the provider's side, by the name it was given there. Never the key itself. */
export interface AdminProviderKey { name: string; spentUsd: number; todayUsd: number; lastUsedAt: string | null; disabled: boolean }

export interface AdminProviderBalance {
  provider: string
  takenAt: string
  /** What the provider has charged this project in total. For OpenRouter: this project's own API keys only. */
  spentUsd: number
  /** Credit left on the provider's account. For OpenRouter it is shared by every project on the account. */
  balanceUsd: number | null
  /** What other projects on the same provider account have spent. Never counted in our costs. Null when the provider cannot tell. */
  otherUsd: number | null
  /** The project's keys, when the provider lists them (OpenRouter, with a management key). */
  keys: AdminProviderKey[]
}

/** One UTC day: what OpenRouter says this project spent, next to what we recorded. */
export interface AdminOpenRouterDay {
  day: string
  state: ActivityDayState
  /** Null when OpenRouter has no figure for the day (yet). */
  billedUsd: number | null
  requests: number
  recordedUsd: number
  calls: number
}

/** One AI model over the days that can be compared (a full day on both sides). */
export interface AdminOpenRouterModel {
  model: string
  billedUsd: number
  requests: number
  recordedUsd: number
  calls: number
  gapUsd: number
  flagged: boolean
  tokensIn: number
  tokensOut: number
  /** The part of "tokens out" the model spent thinking before it answered. */
  tokensThinking: number
}

export interface AdminOpenRouterReport {
  /** A management key is set, so OpenRouter's figures are read every day. */
  connected: boolean
  readAt: string | null
  /** The UTC day our own call-by-call records begin. */
  firstRecordedDay: string | null
  /** Newest first. */
  days: AdminOpenRouterDay[]
  /** How many of those days could be compared. */
  comparedDays: number
  models: AdminOpenRouterModel[]
}

export interface AdminCostReport {
  range: AdminRange
  previous: AdminRange
  bucket: AdminBucket
  totals: AdminCostTotals
  previousTotals: AdminCostTotals | null
  /** Money kept in the period (plans + credits - refunds), to set the cost against. Null for roles that may not see revenue. */
  netRevenueCents: number | null
  sections: { section: UsageSection; costUsd: number; calls: number }[]
  features: AdminCostFeature[]
  steps: { section: UsageSection; step: string; costUsd: number; calls: number }[]
  /** The AI assistants a full scan asks. */
  engines: { engine: string; costUsd: number; calls: number; failedCalls: number; scans: number }[]
  models: { provider: string; model: string; costUsd: number; calls: number; tokensIn: number; tokensOut: number }[]
  series: AdminCostSeriesPoint[]
  bills: AdminCostBill[]
  balances: AdminProviderBalance[]
  /** OpenRouter's own figures for this project, per UTC day and model, for the days of the period. */
  openrouter: AdminOpenRouterReport
  alerts: AdminCostAlert[]
}

export interface AdminBudgetRow {
  id: string
  email: string
  name: string | null
  plan: string
  cycle: string
  status: string
  /** For an account sold in modules: what it holds, by name. `plan` is then only the largest size it holds. */
  modules: string | null
  /**
   * The cost rule's share (COST_SHARE) of what the account pays per month: the price of its plan, or of its modules.
   * Zero when nothing is being paid.
   */
  budgetUsd: number
  /** Spend covered by the plan: this is what is held against the budget. */
  planCostUsd: number
  creditCostUsd: number
  trialCostUsd: number
  totalCostUsd: number
  /** planCostUsd / budgetUsd. Null without a budget. */
  share: number | null
  state: BudgetState
}

export interface AdminUnitCost { typical: number; worst: number; jobs: number; source: 'measured' | 'planned' }
/**
 * What one job costs (see UnitCosts). A full scan is measured per plan, because its AI check is as big as the plan
 * allows. The content jobs are measured only on the model they run on now.
 */
export interface AdminUnitCosts {
  scanFull: Record<PlanId, AdminUnitCost>; scanLite: AdminUnitCost; article: AdminUnitCost; picture: AdminUnitCost
  topics: AdminUnitCost; profile: AdminUnitCost; reviewReply: AdminUnitCost; social: AdminUnitCost; xPost: AdminUnitCost
}

export interface AdminPlanCheck extends PlanCheckRow {
  paying: number
  avgCostUsd: number | null
  maxCostUsd: number | null
  over: number
}

/** One calendar month (UTC) against the 25% rule. */
export interface AdminCostMonth {
  /** First day of the month: '2026-12-01'. */
  month: string
  share: number
  watchAt: number
  summary: {
    paying: number; over: number; watch: number
    budgetUsd: number; planCostUsd: number; creditCostUsd: number; trialCostUsd: number; trialAccounts: number
    /** Spend by accounts that pay nothing and are not on a trial: test accounts and ended plans. */
    unpaidCostUsd: number
  }
  /** What one job really costs, from the last 90 days. Used for "if every allowance were used". */
  unitCosts: AdminUnitCosts
  /** The plans sold before the modules. Accounts sold in modules are not counted in these rows. */
  plans: AdminPlanCheck[]
  /** Each module on sale at each size and price, with everything it allows used. */
  modules: ModuleCheckRow[]
  /** What the accounts sold in modules really cost this month, held against half of what each of them pays. */
  moduleAccounts: { paying: number; budgetUsd: number; avgCostUsd: number | null; maxCostUsd: number | null; over: number }
}

export interface AdminCustomerCost {
  month: string
  budget: AdminBudgetRow | null
  sections: { section: UsageSection; costUsd: number; calls: number }[]
  features: AdminCostFeature[]
  failedCostUsd: number
  /** The six months before this one, oldest first. */
  history: { month: string; planCostUsd: number; totalCostUsd: number; budgetUsd: number }[]
}

/** The things staff can change on a customer's account. */
export type AdminAction = 'plan' | 'module_down' | 'trial' | 'cancel' | 'credits' | 'suspend' | 'refund'

export interface AdminStaffMember {
  id: string
  email: string
  role: StaffRole
  /** The mailboxes they read in the Inbox: what a super admin picked, or their role's own. */
  inboxes: StaffInboxId[]
  /** True when a super admin picked their mailboxes by hand, false when they simply follow the role. */
  inboxesCustom: boolean
  status: 'active' | 'disabled'
  createdAt: string
  /** False until the person has chosen a password through the emailed link: they cannot log in yet. */
  passwordSet: boolean
  /** True once they log in with a code from an authenticator app. False: their next login asks them to set it up. */
  twoStep: boolean
  lastLoginAt: string | null
}

// ---------- Inbox: questions sent to hello@, support@, billing@, partners@ and careers@ ----------

export interface AdminTicket {
  id: string
  /** What the customer was told, for example PX-1001. */
  ticketNo: string
  /** Set when the person was logged in as a customer. */
  userId: string | null
  name: string | null
  email: string
  message: string
  /** What the customer said it is about, for example "Billing or payment". */
  topic: string
  /** The page they wrote from. */
  page: string | null
  /** The mailbox the question was sent to, for example billing@postingexpress.ai. */
  inbox: StaffInboxId
  inboxEmail: string
  /** 'web': the help bubble or the Contact page. 'email': written to one of our addresses. */
  source: 'web' | 'email'
  /** The subject of their email, when it came by email. */
  subject: string | null
  /** The sender's address failed the mail server's checks: the email may not really be from them. */
  senderUnverified: boolean
  /** How many messages followed the question: our replies and the customer's answers. */
  replies: number
  /** Who wrote last. 'none': not answered yet. 'customer': they wrote again after our last reply. */
  lastWord: 'none' | 'staff' | 'customer'
  /** When the customer last wrote. */
  lastCustomerAt: string
  /**
   * The customer wrote and nobody on the team has opened it since (or someone turned it back to unread).
   * Shared by everyone who has the mailbox, like one mailbox the team looks into together.
   */
  unread: boolean
  status: 'open' | 'pending' | 'closed'
  createdAt: string
}

/** One message after the question: a reply a staff member sent from the Inbox, or an answer the customer emailed. */
export interface AdminTicketReply {
  id: string
  body: string
  fromCustomer: boolean
  /** The staff member's email (customers never see it: a reply is signed with the team's name), or the customer's address. */
  author: string
  role: StaffRole | null
  /** The address it was sent from: one of our mailboxes, or the customer's. */
  sentFrom: string
  /** The staff member's own words, when the reply was translated before it was sent. `body` is what the customer got. */
  original: string | null
  /** The files that went out with a staff reply. Empty for a customer's answer: files they email are not kept. */
  attachments: AdminTicketAttachment[]
  createdAt: string
}

/** A file a staff member sent along with a reply (see shared/utils/inboxAttachments.ts). */
export interface AdminTicketAttachment {
  id: string
  /** The name the customer sees on the file. */
  name: string
  sizeBytes: number
  contentType: string
}

/** Step 1 of attaching a file to a reply: the file has its place, and `url` is the one-time address the browser sends it to. */
export interface AdminAttachmentUpload { attachment: AdminTicketAttachment; url: string }

/** One time the conversation was forwarded by email, to a teammate or to someone outside. */
export interface AdminTicketForward {
  id: string
  /** The address it was forwarded to. */
  to: string
  /** What the staff member wrote above the conversation. Empty when they wrote nothing. */
  note: string
  /** The staff member's email. The person it was forwarded to does not see it. */
  author: string
  role: StaffRole | null
  /** The mailbox it was sent from. */
  sentFrom: string
  createdAt: string
}

/** A customer's message in a staff member's language, made by AI when someone pressed Translate, and saved. */
export interface AdminTicketTranslation {
  /** The message it belongs to: the ticket's id for the question itself, or the id of one of the customer's answers. */
  messageId: string
  /** The language it was translated into. */
  lang: InboxLangId
  /** The language the customer wrote in, as a code ("ja", "zh-Hant"). Empty when the AI could not tell. */
  from: string
  /** Null: the message is already written in `lang`, so there is nothing to show. */
  text: string | null
  /** True when the message was very long and only its start was translated. */
  cut: boolean
}

/** Whether the staff member can still translate (see INBOX_TRANSLATE and inboxTranslateBlock). */
export interface AdminInboxTranslateState {
  /** How many presses of a Translate button the person has left today. */
  left: number
  /** When the person's presses come back. Null while none has been used. */
  resetAt: string | null
  /** The whole company's limit for this month is used up: nobody can translate until next month. */
  capReached: boolean
}

/**
 * A question with the messages that followed, oldest first: the conversation. `forwards` is where it was sent on to.
 * `translations` are the ones already saved in the language the staff member reads in (empty when none was asked for).
 */
export interface AdminTicketThread {
  ticket: AdminTicket; replies: AdminTicketReply[]; forwards: AdminTicketForward[]
  translations: AdminTicketTranslation[]; translate: AdminInboxTranslateState
}

/** After a press of Translate: every saved translation of the conversation, and how many messages still wait for one. */
export interface AdminInboxTranslated { translations: AdminTicketTranslation[]; waiting: number; translate: AdminInboxTranslateState }

/**
 * A staff member's reply, translated before it is sent. `language` is the code of the language it was translated
 * into. `text` is null when the reply was already written in that language.
 */
export interface AdminReplyTranslated { language: string; text: string | null; translate: AdminInboxTranslateState }

export interface AdminMailbox { id: StaffInboxId; email: string; label: string; open: number }

/**
 * A page of questions, with every mailbox the staff member has (and how many questions are waiting in each).
 * `inbox` is the mailbox shown, or 'all' for every mailbox the person has together.
 * `unread` is how many unread questions the person has in all their mailboxes: the number in the admin menu.
 */
export interface AdminInboxPage extends AdminPage<AdminTicket> { inbox: StaffInboxId | 'all'; mailboxes: AdminMailbox[]; unread: number }

/** How many unread questions a staff member has in their mailboxes: the bubble next to "Inbox" in the admin menu. */
export interface AdminInboxUnread { unread: number }

/** A staff member who was just added. `emailed` is false when the link to choose a password could not be sent. */
export interface AdminStaffAdded extends AdminStaffMember { emailed: boolean }

// ---------- Editor articles: our own guides on the Learn hub ----------

export interface EditorFaq { q: string; a: string }
export interface EditorCta { text: string; button: string; to?: string }

export interface EditorArticleRow {
  id: string
  slug: string
  /** 'file': the guide lives in the site's code and is only recorded here. 'admin': made in the admin area. */
  origin: 'file' | 'admin'
  status: EditorStatus
  title: string
  description: string
  level: EditorLevel
  topic: EditorTopic
  keyword: string | null
  readMinutes: number
  /** Plain days: '2026-12-08'. */
  publishedOn: string | null
  updatedOn: string | null
  error: string | null
  costUsd: number
  /** "Writing" for so long that the job must have stopped. It can be started again. */
  stuck: boolean
  createdAt: string
  updatedAt: string
}

export interface EditorCheck { problems: string[]; notes: string[]; words: number }

export interface EditorArticleDetail extends EditorArticleRow {
  brief: string | null
  takeaways: string[]
  faq: EditorFaq[]
  cta: EditorCta | null
  related: string[]
  outline: string[]
  body: string | null
  /** What stands between this guide and publishing. Null when there is no text yet. */
  check: EditorCheck | null
  /** The text ready to be shown the way the Learn page shows it. */
  preview: Record<string, unknown> | null
  /** For a guide from the site's code: whether its file is still there. */
  fileExists: boolean
  /** Only after saving: what was mended in the text on the way in, such as links to pages that do not exist. */
  fixed?: string[]
}

export interface EditorList {
  rows: EditorArticleRow[]
  counts: Record<EditorStatus, number>
  /** How many guides live in the site's code, and how many were made here. */
  fromFiles: number
  fromAdmin: number
}

export interface EditorSuggestResult {
  added: EditorArticleRow[]
  /** Ideas the AI came up with that were dropped because a guide already covers them. */
  skipped: { title: string; because: string }[]
}

// ---------- Marketing: where visits come from and what they turn into ----------

/** The numbers every line of the Marketing report carries: one channel, one source, one country, or everything. */
export interface AdminMarketingNumbers {
  visits: number
  /** New accounts in the period. */
  signups: number
  /** 7-day free trials started in the period. */
  trials: number
  /** Accounts whose first plan payment fell in the period. */
  newPaying: number
  /** Money kept in the period from these accounts (plans + credits - refunds). Null for roles that may not see revenue. */
  netCents: number | null
  /** Ad spend that falls in the period, in cents. A month's spend is spread evenly over its days. */
  spendCents: number
}

export interface AdminMarketingChannelRow extends AdminMarketingNumbers { channel: MarketingChannelId }
/** A named source such as Google, Meta or Yahoo Japan. Any other website goes by its address. */
export interface AdminMarketingSourceRow extends AdminMarketingNumbers { channel: MarketingChannelId; source: string }
/** A campaign tag on a link (utm_campaign). */
export interface AdminMarketingCampaignRow extends AdminMarketingNumbers { campaign: string; channel: MarketingChannelId; source: string }

/** The first page of a visit. */
export interface AdminMarketingLandingRow {
  path: string
  visits: number
  /** Visits that came from outside: every channel except Direct. */
  external: number
  /** Accounts whose very first visit began on this page. */
  signups: number
  newPaying: number
}

export interface AdminMarketingCountryRow extends AdminMarketingNumbers {
  /** Two-letter country code, or 'unknown'. */
  code: string
  name: string
  /** Where most visits from outside came from. Null when there were none. */
  topSource: string | null
}

/** One of the picked countries, for the side-by-side comparison. */
export interface AdminMarketingCompare {
  code: string
  name: string
  numbers: AdminMarketingNumbers
  /** Visits per point of the chart, lined up with `buckets`. */
  series: number[]
  channels: { channel: MarketingChannelId; visits: number; signups: number }[]
  /** The five biggest sources. */
  sources: { channel: MarketingChannelId; source: string; visits: number; signups: number }[]
  /** The five pages most visits from outside began on. */
  landings: { path: string; visits: number; external: number }[]
}

/** The report for one period. Everything but `byCountry` covers the picked countries only (all of them when none is picked). */
export interface AdminMarketingBreakdown {
  totals: AdminMarketingNumbers
  /** The local time each point of the chart starts, as 'YYYY-MM-DDTHH:mm:ss'. */
  buckets: string[]
  /** Visits per point, one line per channel that had any. */
  series: { channel: MarketingChannelId; values: number[] }[]
  /** Every channel, also at zero. "Not recorded" only when it has something. */
  channels: AdminMarketingChannelRow[]
  sources: AdminMarketingSourceRow[]
  landings: AdminMarketingLandingRow[]
  campaigns: AdminMarketingCampaignRow[]
  devices: { device: string; visits: number }[]
  /** Every country with visits, sign-ups or spend, whatever is picked. */
  byCountry: AdminMarketingCountryRow[]
  /** Filled when two or more countries are picked. */
  compare: AdminMarketingCompare[] | null
  /** When the first visit was counted. Null when none has been yet. */
  visitsSince: string | null
  /** When the first visit with a source was counted. Earlier visits are "Not recorded". */
  sourcesSince: string | null
  /** Spend entered for no country in particular, left out because countries are picked. */
  untiedSpendCents: number
}

export interface AdminMarketing extends AdminMarketingBreakdown {
  range: AdminRange
  previous: AdminRange
  bucket: TrendBucket
  /** The countries picked: two-letter codes or 'unknown'. Empty for everywhere. */
  countries: string[]
  /** The period before, when comparing. */
  previousTotals: AdminMarketingNumbers | null
  /** Visits per point in the period before, point for point. */
  previousSeries: number[] | null
}

/** One month of ad spend on one channel, as staff entered it. */
export interface AdminSpendEntry {
  id: string
  /** The first day of the month: '2026-12-01'. */
  month: string
  channel: MarketingChannelId
  /** The platform the money went to (Google, Meta...). '' when it was not one platform. */
  source: string
  /** Two-letter country code. '' when the spend was not for one country. */
  country: string
  amountCents: number
  note: string
  updatedBy: string
  updatedAt: string
}

/** A discount code for plans, as staff made it on the Discount codes page. What it gives never changes. */
export interface AdminDiscountCode extends DiscountTerms {
  id: string
  /** What staff call it among themselves ("Black Friday 2027"). Customers never see it. */
  name: string
  /** What the customer types. */
  code: string
  /** The last moment a plan can be started with it. Null: it never expires. */
  expiresAt: string | null
  /** False when staff switched it off. */
  active: boolean
  /** The staff email that made it. */
  createdBy: string
  createdAt: string
  /** How many customers started a plan with it. */
  timesUsed: number
}

/** Accounts that joined in one month, and how many of them had a paid plan running in each month since. */
export interface AdminCohortRow {
  /** The first day of the month they joined: '2026-12-01'. */
  cohort: string
  size: number
  /** `kept[0]` is the month they joined, `kept[1]` the month after, up to the month that is running now. */
  kept: number[]
}

export interface AdminMarketingCohorts {
  /** 'signup': everyone who signed up that month. 'paid': everyone whose first plan payment was that month. */
  basis: 'signup' | 'paid'
  /** The months shown, oldest first. The last one is still running. */
  months: string[]
  countries: string[]
  /** One grid per channel that brought anyone. */
  channels: { channel: MarketingChannelId; rows: AdminCohortRow[] }[]
}

/**
 * Free-check ranking spend vs sign-ups that came through /scan or /free-check (not direct login).
 * See getSignupFunnel in server/services/admin/marketing.ts.
 */
export interface AdminScanRankRoi {
  /** Funnel step: opened the free check. */
  opens: number
  /** DataForSEO lookups billed as step `quick_rank` in the period. */
  rankCalls: number
  /** What those lookups and the AI keyword picks that follow them (step `quick_rank_pick`) cost, in USD. */
  rankSpendUsd: number
  /** New accounts in the period whose first landing was /scan or /free-check. */
  signups: number
  /** Trial starts in the period on those attributed accounts (from marketing account facts). */
  trials: number
  /** First plan payments in the period on those attributed accounts. */
  newPaying: number
  /** rankSpendUsd ÷ signups, or null when there were no attributed sign-ups. */
  costPerSignupUsd: number | null
  /** rankSpendUsd ÷ newPaying, or null when there were no attributed paying customers. */
  costPerPayingUsd: number | null
}

/** Where people stop in the free check and its sign-up box (see shared/utils/signupSteps.ts). Counts only. */
export interface AdminSignupFunnel {
  range: AdminRange
  countries: string[]
  /** The steps in order, each with how often it was reached in the period. */
  rows: SignupFunnelRow[]
  /** When the steps began to be counted, or null when none was counted yet. */
  since: string | null
  /** Ranking lookup spend vs free-check-attributed sign-ups in the same period. */
  rankRoi: AdminScanRankRoi
}

// ---------- Subscriptions: what the base is worth right now, and how people behave ----------
// Money is null for roles that may not see company revenue. Plans that were not paid through Stripe (test and seeded
// accounts) are left out once real payments are on, as everywhere else in the admin area.

/** One plan and billing cycle in a momentum box. */
export interface AdminMomentumPlan {
  /** A plan sold before the modules, or 'modules' for the accounts sold in modules together (see MODULES_ROW). */
  plan: string
  cycle: string
  n: number
  /** Of `n`: trials set to cancel, or paying plans set to cancel or with a failed payment. */
  atRisk: number
  /** Paying plans: what they add to MRR, the ones at risk included. Trials: what the ones not set to cancel would add. */
  mrrCents: number | null
}

/** The two boxes at the top of the Subscriptions page: income that may come, and income that is here. */
export interface AdminMomentum {
  trials: {
    /** Free trials running right now. */
    total: number
    /** Of those, already set to cancel. They are left out of every value below. */
    canceling: number
    /** Of the rest, how many end within `soonDays`. */
    endingSoon: number
    soonDays: number
    byPlan: AdminMomentumPlan[]
    /** Added MRR if every trial that is not set to cancel becomes a subscriber. */
    potentialMrrCents: number | null
    /** What those would be charged the day their trial ends: a yearly plan pays 12 months at once. */
    firstPaymentsCents: number | null
    /** What became of the trials started in the last `days`. `rate` is null until enough of them have finished. */
    recent: { days: number; converted: number; dropped: number; rate: number | null }
    /** `potentialMrrCents` at the recent rate. Null without a rate. */
    expectedMrrCents: number | null
  }
  paying: {
    /** Plans that are paying right now, failed payments included. */
    total: number
    pastDue: number
    /** Active, but set to end at the period end. */
    canceling: number
    byPlan: AdminMomentumPlan[]
    mrrCents: number | null
    /** The part of MRR that may not come back: failed payments and plans set to cancel. */
    atRiskMrrCents: number | null
    /** Plans that will be charged again within `days`, and what for. */
    renewals: { days: number; n: number; cents: number | null }
    /** Extra credit packs bought in the last `days`. */
    addons: { days: number; buyers: number; cents: number | null }
  }
  /** The accounts sold in modules among the numbers above, module by module. */
  modules: AdminModuleReport
}

export interface AdminReasonCount { reason: string; n: number }

/** The free trials started in a period and what became of them. */
export interface AdminTrialOutcomes {
  started: number
  /** Have paid for a plan since. */
  converted: number
  /** Have not, and the trial is over. */
  dropped: number
  /** Still on trial. Not counted in the rates. */
  running: number
  /** From the start of the trial to the first payment. Null when nobody has paid. */
  avgDaysToPay: number | null
  /** `plan` and `cycle` are the ones the trial started on. `cycle` is '' when it was not recorded. */
  byPlan: { plan: string; cycle: string; started: number; converted: number; dropped: number; running: number }[]
  /** What the ones who left said when they canceled. Answering is optional. */
  reasons: AdminReasonCount[]
}

/** Paying subscribers over a period: `payingStart + joined - left = payingEnd`. */
export interface AdminChurn {
  payingStart: number
  joined: number
  /** Of `joined`: came back after an earlier cancellation. */
  joinedBack: number
  left: number
  /** Of `left`: lost to a payment that failed and was never fixed. The rest chose to cancel. */
  leftFailed: number
  payingEnd: number
  /** Accounts that were paying at some point in the period: what the rates are measured against. */
  subscribers: number
  /** By the plan and cycle they left on, or are on now. */
  byPlan: { plan: string; cycle: string; subscribers: number; left: number }[]
  stay: {
    /** How long the ones who left had been paying, in days. Null when nobody left. */
    leftAvgDays: number | null
    leftMedianDays: number | null
    /** How long the ones still paying at the end of the period have been paying, in days. */
    currentAvgDays: number | null
    /** Of everyone who started paying at least `months` ago (ever, not only in the period), how many lasted that long. */
    kept: { months: number; reached: number; kept: number }[]
  }
  /** Every account that ever paid, and what they paid in total after refunds. Null for roles that may not see revenue. */
  lifetime: { accounts: number; netCents: number } | null
  /** What paying customers said when they canceled in the period. */
  reasons: AdminReasonCount[]
}

/** How often something happened, and to how many different accounts. */
export interface AdminMoveCount { events: number; accounts: number }

/** Plan changes in a period by accounts that had already paid. */
export interface AdminPlanMoves {
  /** Every from → to combination. A cycle is '' when it was not recorded. */
  moves: { fromPlan: string; fromCycle: string; plan: string; cycle: string; n: number }[]
  up: AdminMoveCount
  down: AdminMoveCount
  toYearly: AdminMoveCount
  toMonthly: AdminMoveCount
  /** Changes from before the plan they came from was recorded. */
  unknown: number
  /** Changes made during the free trial. They cost nothing, so they are not counted above. */
  duringTrial: number
  /**
   * Paying accounts that moved from a plan sold before the modules to modules. A switch is not a cancellation and
   * a new customer: the account goes on paying. `from` says which plans they came from.
   */
  switched: AdminMoveCount & { from: { fromPlan: string; fromCycle: string; n: number }[] }
  /** Changes of modules by paying accounts sold in modules: a module added or removed, a size changed. */
  moduleChanges: AdminMoveCount
}

/** One kind of extra credit (extra full scans, extra AI articles) bought in a period. */
export interface AdminAddon {
  kind: CreditKind
  buyers: number
  /** Bought this kind more than once in the period. */
  repeatBuyers: number
  packs: number
  /** Credits bought: a pack of 3 counts as 3. */
  units: number
  cents: number | null
  refundedCents: number | null
  bySize: { qty: number; packs: number; cents: number | null }[]
  /** By the plan the buyer was on. `subscribers` is how many accounts were paying for that plan in the period. */
  byPlan: { plan: string; buyers: number; packs: number; units: number; cents: number | null; subscribers: number }[]
  /** Credits of this kind spent in the period. */
  used: number
  /** Credits of this kind sitting unused in wallets right now. */
  held: number
}

export interface AdminAddons {
  /** Accounts that bought any pack. */
  buyers: number
  kinds: AdminAddon[]
}

export interface AdminSubscriptionPeriod {
  trials: AdminTrialOutcomes
  churn: AdminChurn
  moves: AdminPlanMoves
  addons: AdminAddons
}

/** The Analysis tab of the Subscriptions page. */
export interface AdminSubscriptionAnalysis extends AdminSubscriptionPeriod {
  range: AdminRange
  previous: AdminRange
  /** The same numbers for the period just before. Null when not comparing. */
  before: AdminSubscriptionPeriod | null
}

// ---------- Accounting: payouts to the bank, Stripe's fees, disputes ----------
// Amounts are in the currency's smallest unit (cents for USD), in the currency Stripe pays out in.

/** One period in one currency. */
export interface AdminLedgerTotals extends LedgerTotals {
  currency: string
  payments: number
  refundCount: number
  /** Payouts sent to the bank in the period. Failed and canceled ones are left out. */
  paidOut: number
  payouts: number
  failedPayouts: number
}

/** What is in the Stripe account right now, read from Stripe at the moment the page opens. */
export interface AdminStripeBalance {
  currency: string
  /** Ready to be paid out. */
  available: number
  /** Charged, but still held by Stripe for a few days. */
  pending: number
}

/** Payouts that have left Stripe and have not reached the bank yet. */
export interface AdminInTransit { currency: string; amount: number; count: number; nextArrival: string | null }

export interface AdminAccounting {
  /** False in test mode (simulated payments) or without a Stripe key: there are no payouts or fees to show. */
  connected: boolean
  /** False when the Stripe key is a test key. Test and real records are kept apart. */
  livemode: boolean
  range: AdminRange
  /** When the records were last copied from Stripe. */
  syncedAt: string | null
  /** The first full copy from Stripe has not finished, so older records may be missing. */
  catchingUp: boolean
  /** One entry per currency, the biggest first. */
  totals: AdminLedgerTotals[]
  /** Null when Stripe could not be asked just now. */
  balance: AdminStripeBalance[] | null
  inTransit: AdminInTransit[]
  /** Disputes that wait for our answer, whatever period is picked. */
  disputesToAnswer: number
}

export interface AdminPayout {
  id: string
  /** What reaches the bank. */
  amount: number
  currency: string
  /** Stripe's own word: pending, in_transit, paid, failed or canceled. */
  status: string
  /** False for a payout somebody started by hand in Stripe: Stripe does not say which payments are in it. */
  automatic: boolean
  createdAt: string
  /** The day the bank should show it: '2026-12-08'. */
  arrivalDate: string
  bankName: string | null
  bankLast4: string | null
  failureMessage: string | null
  livemode: boolean
  /** What the payout is made of. Null when Stripe does not say (a payout made by hand) or it has not been copied yet. */
  breakdown: (LedgerTotals & { lines: number }) | null
}

/** One line of Stripe's ledger: a payment, a refund, a dispute, a separate Stripe fee. */
export interface AdminLedgerRow {
  id: string
  createdAt: string
  kind: LedgerKind
  /** Stripe's own name for the line, for example 'charge' or 'stripe_fee'. */
  type: string
  description: string | null
  amount: number
  fee: number
  net: number
  currency: string
  /** When the money becomes free to be paid out. */
  availableOn: string | null
  payoutId: string | null
  payoutArrival: string | null
  payoutStatus: string | null
  userId: string | null
  email: string | null
  name: string | null
  /** The entry in our own billing history this line belongs to. For a refund it is the payment that was refunded. */
  payment: AdminPayment | null
}

export interface AdminDispute {
  id: string
  /** In the currency the customer was charged in. */
  amount: number
  currency: string
  reason: string
  status: string
  createdAt: string
  /** The deadline for our answer. */
  evidenceDueAt: string | null
  userId: string | null
  email: string | null
  name: string | null
  invoiceNumber: string | null
  livemode: boolean
}

export interface AdminPayoutDetail { payout: AdminPayout; lines: AdminPage<AdminLedgerRow> }

/** What one copy from Stripe did. */
export interface AdminLedgerSync {
  /** False when Stripe is not switched on. */
  ran: boolean
  payouts: number
  transactions: number
  disputes: number
  /** Payments matched to their customer and invoice. */
  linked: number
  /** True when it ran out of time before everything was copied: the next run carries on where this one stopped. */
  more: boolean
}
// ---------- Website: the public website's files and pages ----------

/** Where a file is used, so nobody deletes a picture a page still shows. */
export interface SiteMediaUse {
  /** 'guide': a guide made in Editor articles shows it in its text. 'spot': a picture spot on a public page shows it. */
  kind: 'guide' | 'spot'
  /** The guide's id, or the spot's id. */
  id: string
  title: string
  /** For a spot: the first public page that shows it, for example "/". */
  page?: string
}

/** One file in the library (Website → Files). */
export interface SiteMediaFile {
  id: string
  /** Also the last part of the file's public address, for example "flower-shop-hong-kong.webp". */
  fileName: string
  folderId: string | null
  kind: SiteMediaKind
  contentType: string
  sizeBytes: number
  /** In pixels. Null for documents and for files whose size could not be read. */
  width: number | null
  height: number | null
  /** What the picture shows, for search engines and screen readers. */
  alt: string
  /** The public address of the file. */
  url: string
  /** The smaller copies of a picture, widest first. */
  copies: { width: number; url: string }[]
  /** Goes up each time the file is replaced by a new version. */
  version: number
  uploadedBy: string
  createdAt: string
  updatedAt: string
  usedIn: SiteMediaUse[]
}

export interface SiteMediaFolder {
  id: string
  name: string
  parentId: string | null
}

export interface SiteMediaLibrary {
  files: SiteMediaFile[]
  folders: SiteMediaFolder[]
}

/**
 * What the browser needs to send a file straight to storage: one address for the file itself (`width` 0) and one
 * for each smaller copy. Each address works once and for two hours.
 */
export interface SiteUploadTicket {
  id: string
  fileName: string
  uploads: { width: number; url: string }[]
}

/**
 * The work that waits in each part of the Website section: the number bubbles on its three tabs. Their sum is the
 * bubble next to "Website" in the admin menu.
 */
export interface AdminWebsiteWaiting {
  /** Pictures in the library that have no alt text yet. */
  files: number
  /** Pages with a draft of their text that is not on the website yet. */
  pages: number
  /** Customer reviews that wait for approval. */
  reviews: number
}

/** One public page in Website → Pages, with the title and description it shows now and the ones in the site's code. */
export interface SitePageRow {
  path: string
  name: string
  /** 'page': a page of the website. 'guide': a Learn guide from the site's code. 'editor': a guide made in Editor articles, which is changed there. */
  kind: 'page' | 'guide' | 'editor'
  title: string
  description: string
  originalTitle: string
  originalDescription: string
  titleChanged: boolean
  descriptionChanged: boolean
  /** Words in curly braces the page fills in itself, each with what it stands for. */
  values: Record<string, string>
  /** For kind 'editor': the Editor article to open. */
  editorId: string | null
  /** The page's visible text: 'none' when it cannot be changed here (yet), else whether the website shows the original or a changed text. */
  text: 'none' | 'original' | 'changed'
  /** A draft of the visible text is saved that is not on the website yet. */
  draft: boolean
  /** Who last put a change of this page on the website, and when. */
  updatedBy: string | null
  updatedAt: string | null
  /** Only in the answer to a save: what was translated into the other languages, and what still waits. */
  translation?: SiteTranslateReport
}

/** The visible text of one public page in Website → Pages → Text. */
export interface SitePageText {
  path: string
  name: string
  /** The page's text, section by section in the order the page shows it, each field with its original. */
  sections: PageTextSection[]
  /** Words in curly braces the page fills in itself, each with what it stands for. */
  values: Record<string, string>
  /** What the website shows now: only the fields that differ from the original. */
  live: PageTextValues
  /** What was saved to publish later, in the same form. Null when there is no draft. */
  draft: PageTextValues | null
  draftBy: string | null
  draftAt: string | null
  /** Who last put a change of this page on the website, and when. */
  publishedBy: string | null
  publishedAt: string | null
  /** Earlier texts of the page that were on the website, newest first (the first is what is live now). */
  versions: { id: number; savedBy: string; savedAt: string; text: PageTextValues }[]
  /** Only in the answer to a publish: what was translated into the other languages, and what still waits. */
  translation?: SiteTranslateReport
}

/** One picture spot of the public website in Website → Pages → Pictures, with what it shows now. */
export interface SiteSlotRow {
  id: string
  name: string
  /** The public pages that show it. */
  pages: string[]
  /** The picture in the site's code, small enough for a list. */
  originalUrl: string
  /** Where the original can be fetched from in good quality, for copying it into the library. */
  copyUrl: string
  /** The file name and alt text suggested for that copy. */
  fileName: string
  alt: string
  /** The library file shown instead of the original, or null when the spot shows its original. */
  file: SiteMediaFile | null
  updatedBy: string | null
  updatedAt: string | null
}

// ---------- Broadcasts: one email to every registered login (Inbox → Broadcasts) ----------

/** How far the emails of a broadcast are. All zero for a draft. */
export interface AdminBroadcastProgress {
  /** Everyone who was listed when Send was pressed. */
  total: number
  /** Not handed to the mail service yet. */
  waiting: number
  /** Accepted by the mail service. */
  sent: number
  /** Refused by the mail service, bounced, or given up on after several tries. */
  failed: number
}

/** One broadcast in the list. */
export interface AdminBroadcastRow {
  id: string
  status: BroadcastStatus
  /** The English subject. Empty for a draft nobody has typed in yet. */
  subject: string
  /** The languages it has a version in, English first. */
  languages: string[]
  /** The cover as the email shows it: the broadcast's own JPG copy of the picture that was picked. Null without one. */
  coverUrl: string | null
  /** The staff email that wrote it, and the one that pressed Send. */
  createdBy: string
  sentBy: string | null
  createdAt: string
  updatedAt: string
  sentAt: string | null
  finishedAt: string | null
  canceledAt: string | null
  progress: AdminBroadcastProgress
  /** Why sending is held up right now (the mail service's daily limit, for example). Empty when nothing is. */
  note: string
}

/** Whether "Translate with AI" can be pressed (see BROADCAST_TRANSLATE and broadcastTranslateBlock). */
export interface AdminBroadcastTranslateState {
  /** The month's limit is used up: nobody can translate a broadcast with AI until next month. */
  capReached: boolean
}

/** The footer staff kept for every new broadcast ("Save as the usual footer"). */
export interface AdminBroadcastUsualFooter {
  /** The footer by language. English is always there. */
  texts: Record<string, string>
  savedBy: string
  savedAt: string
}

/** One broadcast as the editor shows it. */
export interface AdminBroadcast extends AdminBroadcastRow {
  /** The library picture the cover was made from. Null without a cover, and when that picture was deleted since (the cover itself stays). */
  coverMediaId: string | null
  coverAlt: string
  /** The words per language (see BroadcastTexts). English is always there. */
  texts: BroadcastTexts
  /** Where each language stands: not written, translated by AI, written by hand, or made from an earlier English. */
  states: Record<string, BroadcastVersionState>
  /** What keeps it from being sent, in plain words. Null when it can be sent (or already was). */
  problem: string | null
  translate: AdminBroadcastTranslateState
  /** The footer every new broadcast starts with, or null when staff have kept none. */
  usualFooter: AdminBroadcastUsualFooter | null
  /** The first addresses the email could not be delivered to, with the reason. Empty for a draft. */
  failures: { email: string; error: string }[]
  /** The person who opened it: a test email goes to this address. */
  me: string
}

/** After a press of "Translate with AI". */
export interface AdminBroadcastTranslated {
  broadcast: AdminBroadcast
  /** The languages that were filled in just now. */
  done: string[]
  /** The languages that still wait, with the reason in plain words (ran out of time, the limit was reached). */
  waiting: string[]
  reason: string
}

/** The email as it will look in one language, for the preview frame. */
export interface AdminBroadcastPreview { lang: string; subject: string; html: string; text: string }

/** Who a broadcast would go to if Send were pressed now (see broadcastAudienceSplit). */
export type AdminBroadcastAudience = BroadcastAudience

// ---------- The switch offer (Subscriptions → Switch offer) ----------

/** Which paragraph of the notice about the new plans an account gets (server/services/email.service.ts). */
export type AdminNoticeKind = 'paying' | 'trial' | 'paying-ending' | 'trial-ending'

/** One run of the notice sender. On a trial run (`dryRun`) nothing is sent and nothing is marked. */
export interface AdminPlanNotices {
  dryRun: boolean
  /** Accounts that have not had the notice yet. */
  due: number
  sent: number
  failed: number
  /** The last day to switch that these emails name. */
  deadline: string
  /** Who it went to (or would go to). */
  emails: { to: string; plan: string; kind: AdminNoticeKind; language: string }[]
}

/** One switch from an old plan to the new plans, as the customer agreed to it and as it went. */
export interface AdminSwitchRow {
  id: number
  accountId: string
  email: string | null
  agreedAt: string
  from: string
  to: string
  trial: boolean
  /** What the customer agreed to pay and to get back. */
  chargeCents: number
  refundCents: number
  /** What was really charged and really refunded. */
  chargedCents: number | null
  refundedCents: number
  /**
   * 'refund_owed': the card was charged but the refund could not be made in full. Somebody has to refund by hand.
   * 'stuck': started more than ten minutes ago and never closed (the server stopped halfway). Somebody has to look
   * whether the customer was charged, and if so whether the refund was made.
   */
  status: 'started' | 'failed' | 'done' | 'refund_owed' | 'stuck'
  error: string | null
}

export interface AdminSwitchBoard {
  /** Why the notice cannot be sent yet, or null when it can. */
  blocker: string | null
  /** Accounts on an old plan that have not had the notice, by the paragraph they would get. */
  due: Record<AdminNoticeKind, number>
  /** Accounts on an old plan that have had it. */
  notified: number
  /** The last day to switch, if the notice went out today (never counted from before the release day). */
  deadline: string
  switches: AdminSwitchRow[]
  /**
   * The early announcement, which goes out by itself before the new plans start: to customers on an old plan, and to
   * everybody else with a login (shared/utils/planSwitch.ts says when).
   */
  announcement: {
    /** Why it is not going out right now, or null when it is. */
    blocker: string | null
    /** From when it goes out. */
    from: string
    /** Who has not had it yet: customers on an old plan, and everybody else it may be sent to. */
    customersDue: number
    othersDue: number
    /** Accounts that have had it. */
    sent: number
  }
  /** From when the emails of the release day go out by themselves, once the new plans are released. */
  noticeFrom: string
  /**
   * The follow-up emails, which go out by themselves: every 7 days to a customer who has had the notice and has not
   * switched, and one very last time on the last day.
   */
  followUps: {
    /** Why none can be sent yet, or null when they can. */
    blocker: string | null
    /** Accounts that have had the notice, are still on their old plan with no end set, and can still switch. */
    waiting: number
    /** How many of them are due a follow-up today. */
    dueNow: number
  }
}

/**
 * One run of the early announcement, or of the short email to people without a plan on the release day. On a trial
 * run (`dryRun`) nothing is sent and nothing is marked.
 */
export interface AdminPlanAnnouncements {
  dryRun: boolean
  /** Why nothing is sent right now, or null. */
  skipped: string | null
  /** Who has not had it: customers on an old plan, and everybody else it may be sent to. */
  customers: number
  others: number
  sent: number
  failed: number
  /** Not reached in this run: it stops after a while, and the next run goes on. */
  left: number
  /** Who it went to (or would go to). `kind` 'no-plan': the email for someone without a plan. */
  emails: { to: string; plan: string | null; kind: AdminNoticeKind | 'no-plan'; language: string }[]
}

/** One run of the follow-up sender. On a trial run (`dryRun`) nothing is sent and nothing is marked. */
export interface AdminSwitchReminders {
  dryRun: boolean
  /** Why nothing was sent, or null. */
  skipped: string | null
  /** Accounts the follow-ups are for (see AdminSwitchBoard.followUps.waiting). */
  waiting: number
  /** How many of them were due one in this run. */
  due: number
  sent: number
  failed: number
  /**
   * Who it went to (or would go to). `day` is the day of the offer the follow-up belongs to (7, 14, ...), `last`
   * says it is the very last one, `deadline` is that customer's last day to switch.
   */
  emails: { to: string; plan: string; kind: AdminNoticeKind; language: string; day: number; last: boolean; deadline: string }[]
}

/**
 * The Plan survey tab (Subscriptions → Plan survey): the surveys customers finished ("Help me choose my plan"), what each
 * suggested, and what those who started a plan took. The numbers are explained in shared/utils/planSurvey.ts.
 */
export interface AdminSurveyBoard extends SurveyReport {
  /** False while the database has no place for surveys yet: nothing is kept, and every number is 0. */
  ready: boolean
  /** The surveys finished on a developer's computer are shown, not the real ones. */
  tests: boolean
  /** There are more surveys than are read in one go: the numbers are about the newest ones. */
  cut: boolean
}

// ---------- Data removal (Subscriptions → Data removal) ----------
// The data of an account whose plan ended 90 days ago. The rules are in shared/utils/dataRemoval.ts. The page only
// lists: nothing on it removes anything.

/** What a removal would take from one account. Counted, never read out. */
export interface AdminDataRemovalCounts {
  websites: number
  /** Scans, each with its report. */
  reports: number
  articles: number
  /** Pictures of articles and social posts that the rows name. The removal also takes files no row names. */
  files: number
  /** Google, blogs, shops and social networks, each with its keys. */
  connections: number
  /** Team seats and invitations, the owner's own seat left out. */
  people: number
}

/** One account whose plan or trial ended, with the day its data may go. */
export interface AdminDataRemovalRow {
  accountId: string
  email: string | null
  /** When its plan or trial ended, from its billing history. */
  endedAt: string
  /** The first day (a date in UTC, 'YYYY-MM-DD') its data may go. */
  removeOn: string
  /** Days until then: 0 or less once the day has come. */
  daysLeft: number
  counts: AdminDataRemovalCounts
  /** Why it is listed: 'due', or what it still waits for ('kept-days', 'not-warned', 'warned'). */
  reason: import('../utils/dataRemoval').RemovalReason
  /** When the warning email went out. Null when none has gone out since the plan ended. */
  warnedAt: string | null
  /** The warning email goes out with the next run of the job (never while the removal is switched off). */
  warn: boolean
}

/** An account whose dates say due, and that is held back until a person decides (see RemovalReason). */
export interface AdminDataRemovalHeld {
  accountId: string
  email: string | null
  reason: import('../utils/dataRemoval').RemovalReason
  endedAt: string | null
  removeOn: string | null
  /** For 'early-cost': the AI cost, in dollars, that only its own scans and articles hold. */
  earlyCostUsd: number
}

export interface AdminDataRemovalBoard {
  /** DATA_REMOVAL_ON: while false nothing is removed, whatever this page lists. */
  on: boolean
  level: import('../utils/dataRemoval').DataRemovalLevel
  keptDays: number
  aheadDays: number
  /** Due today. */
  due: AdminDataRemovalRow[]
  /** Come due within `aheadDays`, the soonest first. */
  soon: AdminDataRemovalRow[]
  held: AdminDataRemovalHeld[]
  /** Accounts whose plan row says ended, all of them. */
  ended: number
  /** Of those: ended too recently to be listed yet. */
  waiting: number
  /** Of those: data already removed after that end. */
  removed: number
  /** Of those: never due, by why (a staff account, a testing account, ...). */
  leftAlone: { reason: import('../utils/dataRemoval').RemovalReason; accounts: number }[]
  /** Accounts that never had a plan or a trial: never due, only counted. */
  neverHadPlan: number
  /** There are more ended accounts than are read in one go: the lists are not complete. */
  cut: boolean
  /** How many days before the removal the owner of an account is emailed. Nothing is removed without that email. */
  warningDays: number
}

/** What one removal took. */
export interface AdminDataRemovalDone {
  accountId: string
  level: import('../utils/dataRemoval').DataRemovalLevel
  endedAt: string
  /** Rows deleted or emptied, by table. */
  rows: Record<string, number>
  /** Files deleted from storage. */
  files: number
  /** Team logins deleted with their seat. */
  loginsDeleted: number
  /** Team seats only turned off, because the login holds something of its own. */
  seatsTurnedOff: number
}

/** One run of the removal job. On a trial run (`dryRun`) nothing is removed. */
export interface AdminDataRemovalRun {
  dryRun: boolean
  /** Why nothing was removed, or null. */
  skipped: string | null
  /** Accounts that were due. */
  due: number
  removed: number
  failed: number
  /** On a trial run: what would go. On a real run: the accounts it took. */
  accounts: AdminDataRemovalRow[]
  done: AdminDataRemovalDone[]
  /** Accounts that were due the warning email (it goes out 14 days before the data is removed). */
  warnDue: number
  /** Warning emails that went out and were written into the admin log. */
  warned: number
  /** Warning emails that could not be sent, or went out and could not be written into the log: tried again by the next run. */
  warnFailed: number
  /** On a trial run: who would be emailed. On a real run: the accounts that were. */
  warnings: AdminDataRemovalRow[]
}
