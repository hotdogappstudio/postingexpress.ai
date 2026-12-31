/**
 * PostingExpress.ai staff and what each role may do in the admin area (/admin).
 * This is separate from `permissions.ts`, which is about a customer's own team.
 * The server checks these on every admin request (see server/utils/staff.ts); the pages only use them to hide
 * what a role cannot use.
 */
export const STAFF_PERMISSIONS = [
  'overview.view',
  /** Company-wide money: revenue, MRR, sales reports. */
  'revenue.view',
  'revenue.export',
  'customers.view',
  /** One customer's payments and invoices. */
  'billing.view',
  'subscriptions.view',
  /** Change plan, extend a trial, cancel or resume. */
  'subscriptions.manage',
  /** The Discount codes page: make a code for plans, rename it, change its last day, switch it off and on. */
  'discounts.manage',
  'credits.adjust',
  'refunds.issue',
  /** Email a customer the receipt of a past payment again, with its invoice PDF. */
  'invoices.resend',
  /** The Accounting page: payouts to our bank, Stripe's fees, what reached the bank, and disputes. */
  'accounting.view',
  'customers.suspend',
  /** See customers' AI articles, including their text. */
  'articles.view',
  /** Write a failed article again, delete an article. */
  'articles.manage',
  /** See Editor articles: our own guides on the Learn hub. */
  'editor.view',
  /** Plan, write, edit, publish and delete Editor articles. */
  'editor.manage',
  /** What every AI and data call costs us, per customer and per feature, and the 25% budget check. */
  'costs.view',
  /** The Marketing report: where visits come from, what each channel turns into, ad spend and customer cohorts. */
  'marketing.view',
  /** Enter, change and delete ad spend. */
  'marketing.manage',
  /** Opens the Inbox page. Which mailboxes are in it is decided by the `inbox.<name>` permissions below. */
  'inbox.view',
  /** Read and handle the questions sent to one mailbox (see STAFF_INBOXES). */
  'inbox.hello',
  'inbox.support',
  'inbox.billing',
  'inbox.partners',
  'inbox.careers',
  /**
   * Broadcasts (Inbox → Broadcasts): write an email with a cover picture and send it to every registered login. It
   * is not one of the `inbox.<name>` permissions on purpose: those follow the mailboxes picked for a person.
   */
  'broadcast.send',
  /** System health: scans that failed or finished with a part missing, and how each AI model and data source answers. */
  'health.view',
  /** Mark a health issue as solved. */
  'health.manage',
  /** Security log: failed logins, forged calls, hack probes and other alerts. */
  'security.view',
  /** Mark a security alert as reviewed. */
  'security.manage',
  /** The Website section: the files the public website uses (pictures, videos) and the title and description of its pages. */
  'website.view',
  /** Upload, rename, replace and delete website files, and change the title and description of public pages. */
  'website.manage',
  'staff.manage',
  'audit.view'
] as const

export type StaffPermission = typeof STAFF_PERMISSIONS[number]

/**
 * The mailboxes behind the help bubble and the Contact page (see supportTopics.ts), and who may read each one in the
 * admin Inbox. A question is saved with the address it was sent to, so each role only ever gets its own mailbox.
 * `team` is the sender name a customer sees on a reply sent from that mailbox.
 */
export const STAFF_INBOXES = [
  { id: 'hello', email: 'hello@postingexpress.ai', label: 'Sales', team: 'PostingExpress.ai Sales', permission: 'inbox.hello' },
  { id: 'support', email: 'support@postingexpress.ai', label: 'Support', team: 'PostingExpress.ai Support', permission: 'inbox.support' },
  { id: 'billing', email: 'billing@postingexpress.ai', label: 'Billing', team: 'PostingExpress.ai Billing', permission: 'inbox.billing' },
  { id: 'partners', email: 'partners@postingexpress.ai', label: 'Partners & press', team: 'PostingExpress.ai Partnerships', permission: 'inbox.partners' },
  { id: 'careers', email: 'careers@postingexpress.ai', label: 'Careers', team: 'PostingExpress.ai Careers', permission: 'inbox.careers' }
] as const satisfies readonly { id: string; email: string; label: string; team: string; permission: StaffPermission }[]

export type StaffInboxId = typeof STAFF_INBOXES[number]['id']
export const STAFF_INBOX_IDS = STAFF_INBOXES.map(i => i.id) as [StaffInboxId, ...StaffInboxId[]]

export const isStaffInbox = (v: unknown): v is StaffInboxId => typeof v === 'string' && STAFF_INBOXES.some(i => i.id === v)

export const STAFF_ROLE_IDS = ['super_admin', 'sales', 'marketing', 'accountant', 'support'] as const
export type StaffRole = typeof STAFF_ROLE_IDS[number]

export const STAFF_ROLES: Record<StaffRole, { label: string; description: string; permissions: readonly StaffPermission[] }> = {
  super_admin: {
    label: 'Super admin',
    description: 'Everything, including refunds, Accounting, AI costs, the Marketing report, discount codes, System health, Security, the Website files and pages, managing staff, all five inboxes and sending broadcast emails to every registered user.',
    permissions: STAFF_PERMISSIONS
  },
  sales: {
    label: 'Sales',
    description: 'Revenue reports, customers and their plans. Can change plans, extend trials, give credits, and create and manage discount codes. Reads the hello@ inbox. Sees Security alerts. No refunds.',
    permissions: ['overview.view', 'revenue.view', 'revenue.export', 'customers.view', 'billing.view', 'subscriptions.view', 'subscriptions.manage', 'discounts.manage', 'credits.adjust', 'inbox.view', 'inbox.hello', 'security.view', 'security.manage']
  },
  marketing: {
    label: 'Marketing',
    description: 'The Marketing report (where visits come from, sign-ups per channel and country, ad spend), sign-ups, trials and customers\' AI articles. Writes and publishes our own Editor articles. Creates and manages discount codes. Manages the Website files (pictures, videos) and the title and description of public pages. Reads the partners@ inbox. Writes and sends broadcast emails (a seasonal greeting) to every registered user. Sees Security alerts. No revenue figures and no customer payments.',
    permissions: ['overview.view', 'marketing.view', 'marketing.manage', 'discounts.manage', 'customers.view', 'articles.view', 'editor.view', 'editor.manage', 'website.view', 'website.manage', 'inbox.view', 'inbox.partners', 'broadcast.send', 'security.view', 'security.manage']
  },
  accountant: {
    label: 'Accountant',
    description: 'Accounting (payouts to the bank, Stripe fees, disputes), revenue reports, exports, customer payments, refunds, credits, sending invoices again, and AI costs. Reads the billing@ inbox. Sees Security alerts. Cannot read article content or change plans.',
    permissions: ['overview.view', 'revenue.view', 'revenue.export', 'accounting.view', 'customers.view', 'billing.view', 'subscriptions.view', 'refunds.issue', 'credits.adjust', 'invoices.resend', 'costs.view', 'inbox.view', 'inbox.billing', 'security.view', 'security.manage']
  },
  support: {
    label: 'Support',
    description: 'Helps customers: plans, trials, credits, sending an invoice again, suspending an account, and fixing failed articles. Watches System health and Security alerts, and marks issues as reviewed. Reads the support@ inbox. No company revenue, no refunds.',
    permissions: ['overview.view', 'customers.view', 'billing.view', 'subscriptions.view', 'subscriptions.manage', 'credits.adjust', 'invoices.resend', 'customers.suspend', 'articles.view', 'articles.manage', 'health.view', 'health.manage', 'inbox.view', 'inbox.support', 'security.view', 'security.manage']
  }
}

/** The mailboxes a role gets when a super admin has not picked any for the person (sales: hello, support: support, ...). */
export const defaultInboxes = (role: StaffRole): StaffInboxId[] =>
  STAFF_INBOXES.filter(i => STAFF_ROLES[role].permissions.includes(i.permission)).map(i => i.id)

/**
 * The mailboxes one staff member reads. `assigned` is what a super admin picked for that person: nothing picked (null)
 * means "the role's own mailbox", a list (even an empty one) is exactly what they get. Super admins always read all five.
 */
export function staffInboxes(role: StaffRole, assigned?: readonly string[] | null): StaffInboxId[] {
  if (role === 'super_admin') return STAFF_INBOXES.map(i => i.id)
  if (!assigned) return defaultInboxes(role)
  return STAFF_INBOXES.filter(i => assigned.includes(i.id)).map(i => i.id)
}

/** Everything one staff member may do: the role's abilities, with the inbox ones replaced by the mailboxes picked for them. */
export function staffPermissions(role: StaffRole, assigned?: readonly string[] | null): StaffPermission[] {
  const inboxes = staffInboxes(role, assigned)
  const base = STAFF_ROLES[role].permissions.filter(p => !p.startsWith('inbox.'))
  return [
    ...base,
    ...(inboxes.length ? ['inbox.view' as const] : []),
    ...STAFF_INBOXES.filter(i => inboxes.includes(i.id)).map(i => i.permission)
  ]
}

export const isStaffRole = (v: unknown): v is StaffRole => typeof v === 'string' && (STAFF_ROLE_IDS as readonly string[]).includes(v)
export const staffCan = (role: StaffRole, permission: StaffPermission) => STAFF_ROLES[role].permissions.includes(permission)

/** How long one staff remark on a customer's page can be, in characters. */
export const STAFF_REMARK_MAX = 2000

/** How long one reply to a customer from the admin Inbox can be, in characters. */
export const STAFF_REPLY_MAX = 5000

/** How long the note above a forwarded conversation can be, in characters. */
export const STAFF_FORWARD_NOTE_MAX = 2000

/** How often the admin menu reads the number of unread Inbox questions again, while the tab is in view. */
export const INBOX_BUBBLE_EVERY_MS = 60_000

/** How often the admin menu reads the work that waits in Website again (reviews, drafts, pictures without alt text), while the tab is in view. */
export const WEBSITE_BUBBLE_EVERY_MS = 60_000

/** The most credits staff can leave in one wallet. Higher than what a customer can buy (see CREDITS), but not unlimited. */
export const STAFF_CREDIT_CAP = 50
