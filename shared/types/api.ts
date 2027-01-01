import type { DiscountTerms } from '../utils/discounts'
import type { BillingModel, ModuleId } from '../utils/entitlements'
import type { ModulePick } from '../utils/modules'
import type { SwitchOfferState } from '../utils/planSwitch'
import type { CoverPlan, PlanSeats, SiteCover } from '../utils/planCover'
import type { GuidePlatform } from '../utils/fixPack'
import type { Access, BillingCycle, CreditKind, PlanId, PlanStatus } from '../utils/plans'
import type { MemberRoleId, Permission, RoleId } from '../utils/permissions'
import type { ScanRoutineId } from '../utils/scanRoutine'

/** A discount code that was checked and may be used: the code itself and what it gives. */
export type AppliedDiscount = DiscountTerms & { code: string }
/** The discount a running plan has. `endsAt` is when it stops: a payment from then on is full price. Null: no end date. */
export type AccountDiscount = AppliedDiscount & { endsAt: string | null }

export interface Account {
  id: string
  email: string
  name: string
  /** The largest size the account holds. On a plan sold before the modules, the plan itself. */
  plan: PlanId
  planName: string
  /**
   * The size of each module the account holds, null for one it does not hold (see shared/utils/entitlements.ts).
   * Everything that belongs to a module is read with that module's size, not with `plan`.
   */
  modules: Record<ModuleId, PlanId | null>
  /** 'modules': the account is sold in modules, each with its own size. 'plan': one of the plans sold before them. */
  billingModel: BillingModel
  /**
   * What the account holds from the renewal day (`periodEnd`) on, when a change is waiting for it: a module the
   * customer removed, or a size staff set smaller. Until then `modules` is what was paid for. Null when nothing waits.
   */
  pendingModules: ModulePick | null
  status: PlanStatus
  access: Access
  billingCycle: BillingCycle
  periodEnd: string
  trialEnd: string | null
  graceEndsAt: string | null
  cancelAtPeriodEnd: boolean
  /**
   * A smaller plan the account asked for, which starts on the renewal day (`periodEnd`). Until then `plan` is the
   * plan that was paid for. Null when nothing is waiting (see planChangeWaits in shared/utils/plans.ts).
   */
  pendingPlan: PlanId | null
  /**
   * The switch offer, for an account on one of the plans sold before the modules (shared/utils/planSwitch.ts):
   * 'open' while it can move to the modules on the switch page, 'ended' once its 30 days are over, 'none' for
   * everybody else. `switchDeadline` is the last day (a date), or null when no notice was sent to the account yet.
   */
  switchOffer: SwitchOfferState
  switchDeadline: string | null
  card: { brand: string; last4: string } | null
  /** The discount code the plan's coming payments still get. Null without one, and once it has run out. */
  discount: AccountDiscount | null
  /** 'stripe' means card details are entered on Stripe's page; 'simulated' is the fake test mode. */
  billingProvider: 'stripe' | 'simulated'
  siteLimit: number
  seatLimit: number
  /**
   * For each plan that has websites of its own, the day from which a website can be taken off it again
   * ('2027-03-01'), or null when one can be taken off today: a covered website can be taken off a plan once in each
   * allowance month. The whole answer is null when that is not limited: the account is not sold in modules, or the
   * database does not remember the changes yet (COVER_IN_DATABASE in server/utils/standing.ts).
   */
  coverOpensOn: Record<CoverPlan, string | null> | null
  /**
   * The account opens the dashboard tabs customers still see as "Coming soon", so the owner can try them before they
   * are released (see server/utils/earlyTabs.ts). False for every customer.
   */
  earlyTabs: boolean
}

/** A business, shop or product line the account makes posts for (see server/services/brands.service.ts). */
export interface Brand {
  id: string
  name: string
  /** The bare name ("yourshop.com"). Null: a brand without a website. */
  website: string | null
  description: string
  /** Set while the brand is put away. Nothing of it is deleted. */
  archivedAt: string | null
  createdAt: string
  /** The parts of its Brand Brain that have something in them (see shared/utils/brandBrain.ts). */
  parts: BrandPart[]
}
/** A product the brand sells, or something that is true about it. Posts may only say what is written here. */
export interface BrandFact {
  id: string
  kind: BrandFactKind
  title: string
  details: string
  /** Where it can be read. Null: the owner told us. */
  sourceUrl: string | null
  /** The day that address was last given ('2027-01-05'). */
  sourceCheckedOn: string | null
}
/** Something the owner wrote down. A rule always wins over anything the AI learns or suggests. */
export interface BrandRule { id: string; kind: BrandRuleKind; text: string }
/** Where a brand sells, in which language, and how it speaks there (see shared/utils/brandMarkets.ts). */
export interface BrandMarket {
  id: string
  country: MarketCountry
  language: MarketLanguage
  /** Hong Kong in Chinese only: written the way people speak. */
  cantonese: boolean
  formality: MarketFormality
  /** Blank: the same people as in Basics. */
  audience: string
  words: string
  callToAction: string
  hashtags: string
  avoid: string
}
/** Everything on a brand's page (see server/services/brandBrain.service.ts). */
export interface BrandBrain {
  brand: Brand
  audience: string
  difference: string
  howToBuy: string
  tones: BrandTone[]
  emoji: BrandEmoji
  voiceNotes: string
  /** Posts the owner likes, as they typed or pasted them. */
  samples: string[]
  facts: BrandFact[]
  rules: BrandRule[]
  markets: BrandMarket[]
}
/** Something the AI read on the brand's website. Not used for anything until the owner says yes. */
export interface BrandSuggestion {
  id: string
  kind: BrandSuggestionKind
  /** The name of a product or fact. Blank for a text that fills one box. */
  title: string
  details: string
  /** The page it was read on, and the words there that say it. Null and blank: the AI's own reading of the pages. */
  sourceUrl: string | null
  quote: string
  readOn: string
}
/** Filling in a brand from its website (see server/services/brandReading.service.ts). */
export interface BrandReading {
  /** False: the AI is not switched on (its key is missing). */
  ready: boolean
  /** Readings left this month, of `limit`. */
  left: number
  limit: number
  last: { status: 'running' | 'done' | 'failed'; at: string; website: string; pages: number; error: string | null } | null
  suggestions: BrandSuggestion[]
}
/** A picture of a brand. `url` works for an hour. */
export interface BrandPicture { id: string; url: string; width: number; height: number; source: 'upload' | 'ai' }
export interface CampaignPost {
  id: string
  country: MarketCountry
  language: MarketLanguage
  network: PostNetwork
  text: string
  /** What the AI was not sure about. Blank once a person has saved the text. */
  doubt: string
  /** The text and picture an OK is given for (see server/services/postPlan.service.ts). */
  version: string
  approvedAt: string | null
  plannedAt: string | null
  postedAt: string | null
  postedLink: string | null
  /** Written from a promotional idea: it needs the campaign's offer (see offerChecks). */
  promotes: boolean
}
/** A post outside its campaign's page: in Approvals and in the calendar. `checks`: what is wrong with it, in the reader's language. */
export interface PlannedPost extends CampaignPost { campaignId: string; campaign: string; brand: string; link: string | null; picture: BrandPicture | null; checks: PostCheck[] }
export interface PostCalendar { posts: PlannedPost[]; open: PlannedPost[] }
export interface PostSummary {
  posts: number
  waiting: number
  /** Approved, and their time has come. */
  due: number
  next: { id: string; campaign: string; campaignId: string; brand: string; country: MarketCountry; network: PostNetwork; plannedAt: string; approved: boolean }[]
}
export interface CampaignSummary { id: string; title: string; brandId: string; brandName: string; pictureUrl: string | null; posts: number; createdAt: string }
/** A campaign kept to be used again. `promotional`: its idea needs a newly confirmed offer. */
export interface CampaignTemplate { id: string; title: string; brandId: string; brandName: string; brief: string; link: string | null; pictureUrl: string | null; networks: PostNetwork[]; posts: number; promotional: boolean; createdAt: string }
/** The last job of the AI for a campaign. `post`: the one post it writes again. `missed`: markets it wrote nothing for. */
export interface CampaignJob { status: 'running' | 'done' | 'failed'; error: string | null; post: string | null; missed: { country: string; language: string }[] }
export type CampaignAiKind = 'product' | 'ideas' | 'posts' | 'picture'
/** Everything on a campaign's page (see server/services/campaigns.service.ts). */
export interface Campaign {
  id: string
  title: string
  brief: string
  link: string | null
  brand: { id: string; name: string; archived: boolean; facts: number }
  picture: BrandPicture | null
  /** The networks with a picture of their own (see pictureFor). */
  networkPictures: Partial<Record<PostNetwork, BrandPicture>>
  /** The newest pictures of the brand, to choose from. */
  pictures: BrandPicture[]
  /** The photos of the product, at most five. */
  photos: BrandPicture[]
  /** What can be seen in them and what is known. Null: not made yet. */
  product: ProductReport | null
  /** What the owner says is true about the product. Used as a fact, like the brief. */
  confirmed: string
  ideas: CampaignIdea[]
  idea: number | null
  /** The offer a person has confirmed. `ends`: its last day, or null. */
  offer: { text: string; ends: string | null } | null
  markets: { id: string; country: MarketCountry; language: MarketLanguage }[]
  /** The markets and networks of the template it was started from. Null: all of them. */
  writeFor: { markets: { country: string; language: string }[]; networks: PostNetwork[] } | null
  posts: CampaignPost[]
  /** What each post is checked against, also while it is being typed. */
  rules: PostRules
  /** `ready` false: the AI is not switched on. `left`: what is left of this month's limits. */
  ai: { ready: boolean; left: Record<CampaignAiKind, number>; jobs: Partial<Record<CampaignAiKind, CampaignJob>> }
}
export interface BrandList {
  brands: Brand[]
  /** How many brands can be in use at once. Archived ones do not count. */
  limit: number
}

export interface Site {
  id: string
  domain: string
  createdAt: string
  /** At least one scan of this website has finished. Until then the dashboard has no numbers for it and says a first scan is needed. */
  hasReport: boolean
  /**
   * At least one article of this website is written (see isWrittenArticle). Until then the dashboard points to the
   * Content tab: the "Try me" bubble in the left menu, the last step in the bell, the card at the end of a report.
   */
  hasArticle: boolean
  /** The monthly check-up and the article calendar run for this website. */
  autopilot: boolean
  /** Written articles go live on their date by themselves, instead of waiting for someone to press Publish. */
  autoPublish: boolean
  /** When Autopilot last started this website's monthly check-up (a quick refresh at our cost). */
  autopilotCheckedAt: string | null
  /**
   * The tool the website is built with, when someone in the account said it. Null until then: the steps of the
   * report and the fix pack follow what the latest scan found (see sitePlatform in shared/utils/fixPack.ts).
   */
  platform: GuidePlatform | null
  /**
   * How often Autopilot starts a quick refresh for this website by itself, counted in the account's own quick
   * refreshes (see shared/utils/scanRoutine.ts). 'off' until someone chooses.
   */
  scanRoutine: ScanRoutineId
  /**
   * Which plans work on this website (see shared/utils/planCover.ts). On an account sold in modules a plan works on
   * as many websites as its own size; the customer chooses which on Plan & billing. Always both on a plan sold
   * before the modules. Filled where the account is read whole (`Me.sites`) and on a website that was just added;
   * a website that comes back from another change has none, and the page keeps the one it had.
   */
  cover?: SiteCover
}

/** A website that was just added. `notCovered`: the plans the account holds that have no room left for it. */
export interface AddedSite extends Site { notCovered: CoverPlan[] }

/** The logged-in person's place in the account. */
export interface Membership {
  role: RoleId
  isOwner: boolean
  /** Always every permission for the owner. */
  permissions: Permission[]
  /**
   * The plans this person may use. On an account sold in modules a plan has as many seats as its own size, and the
   * owner ticks who uses it on the team page; the owner always has every plan the account holds. Always all of
   * them on a plan sold before the modules.
   */
  seats: PlanSeats
}

export interface Me {
  account: Account
  sites: Site[]
  member: Membership
  seatsUsed: number
  /** The language this person reads the website in (see shared/utils/uiLanguages.ts). Null until they have one. */
  uiLanguage: string | null
  /** This person has a password of their own, so changing it asks for the current one. */
  hasPassword: boolean
  /** This person has finished or skipped the dashboard tour (components/dash/Tour.vue). It is shown until then. */
  tourSeen: boolean
  /**
   * The scan routine of a website can be chosen on this server (see scanRoutineOpen in
   * server/services/scanRoutine.service.ts). The server says so: the page shows the box only when this is true.
   */
  scanRoutineOpen: boolean
}

/** What the thank-you page shows after Stripe sends the customer back. */
export interface CheckoutSummary {
  /** `pending` while a slow payment method has not been confirmed yet. */
  status: 'paid' | 'pending'
  kind: 'plan' | 'credits'
  plan?: PlanId
  /** The modules that were started, each with its size, when the plan is sold in modules. `plan` is then the largest size. */
  pick?: ModulePick | null
  cycle?: BillingCycle
  /** The plan started as a free trial: nothing was charged yet. */
  trial?: boolean
  trialEnd?: string | null
  /** Charged now, in dollars. */
  amount: number
  /** The discount code the plan was started with, when its coming payments still get it. */
  discount?: AccountDiscount | null
  creditKind?: CreditKind
  qty?: number
  /** Credits held after this purchase. */
  balance?: number | null
  domain?: string | null
}

export interface BillingEvent {
  id: number
  type: 'trial_started' | 'subscribed' | 'renewed' | 'payment_failed' | 'card_updated' | 'canceled' | 'expired' | 'plan_changed' | 'credit_purchased' | 'refunded'
  plan: PlanId | null
  /** What was bought, for a credit purchase (for example "3 full scans"). */
  detail: string | null
  amount: number
  cardLast4: string | null
  /** True when a downloadable invoice PDF exists for this payment. */
  hasInvoice: boolean
  invoiceNumber: string | null
  createdAt: string
}

export interface TeamMember {
  id: string
  email: string
  name: string | null
  role: RoleId
  permissions: Permission[]
  status: 'invited' | 'active' | 'disabled'
  inviteExpiresAt: string | null
  createdAt: string
  /** The plans this person has a seat in (see `Membership.seats`). The owner has every plan the account holds. */
  seats: PlanSeats
}

export interface TeamState {
  seatLimit: number
  seatsUsed: number
  members: TeamMember[]
  /**
   * On an account sold in modules: each plan it holds, with how many people use it and how many seats its size
   * has, in the order they are shown. Empty on a plan sold before the modules, where everyone uses everything.
   */
  plans: { module: ModuleId; used: number; limit: number }[]
}

export interface InviteResult {
  member: TeamMember
  /** One-time link the owner sends to the person. Shown once; a new one can be made any time. */
  link: string
  /** The plans the account holds that had no seat left, so the person was invited without them. */
  noSeat: ModuleId[]
}

export interface InviteInfo {
  email: string
  accountName: string
  role: MemberRoleId
}

export interface AccountSettings {
  businessName: string
  industry: string
  country: string
  language: string
  timezone: string
  brandVoice: string
  /** A website added to the account starts with Autopilot on. Its articles always start on "wait for my approval". */
  autopilotDefault: boolean
  /** People without a login who get the reports the owner gets (see shared/utils/progressReport.ts). */
  reportRecipients: string[]
  /** The daily, weekly and monthly report are not here: each person has their own switches for those. */
  notifications: {
    scanDone: boolean
    rankingDrops: boolean
    newReviews: boolean
    paymentAlerts: boolean
  }
}

export interface ActivityItem {
  id: number
  actor: string
  action: string
  detail: string
  createdAt: string
}
