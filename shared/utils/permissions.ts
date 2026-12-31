import { phrase } from './phrases'
import { SEO_FEATURES_LIVE } from './seoFeatures'

/**
 * What a team member may do. Everyone on the account can look at the dashboard, reports and scans.
 * Each permission below adds one extra power, and the account owner (the person who signed up first)
 * ticks them per member. Managing the team itself (seats, roles, permissions) is owner-only and cannot be handed out.
 *
 * This is every permission there is. The tick boxes show PERMISSION_GROUPS (further down), which leaves out the ones
 * that nothing uses yet (see UNUSED_PERMISSIONS).
 */
const EVERY_PERMISSION_GROUP = [
  {
    id: 'billing', label: phrase('Plan & payment'), blurb: phrase('Money matters'),
    items: [
      { id: 'billing.view', label: phrase('See plan, invoices and billing history') },
      { id: 'billing.payment', label: phrase('Change the payment method') },
      { id: 'billing.plan', label: phrase('Change the subscription plan or billing cycle') },
      { id: 'billing.credits', label: phrase('Buy extra scan and article credits (charges the card on file)') },
      { id: 'billing.cancel', label: phrase('Cancel or resume the subscription') }
    ]
  },
  {
    id: 'sites', label: phrase('Websites'), blurb: phrase('Which sites are tracked'),
    items: [
      { id: 'sites.add', label: phrase('Add a website') },
      { id: 'sites.remove', label: phrase('Remove a website') },
      { id: 'sites.scan', label: phrase('Run scans and quick refreshes') },
      { id: 'fixes.mark', label: phrase('Tick website fixes as done') }
    ]
  },
  {
    id: 'integrations', label: phrase('Connections'), blurb: phrase('Google and other channels'),
    items: [
      { id: 'integrations.connect', label: phrase('Connect channels (Google Search Console, Google Business, Analytics, Shopify)') },
      { id: 'integrations.disconnect', label: phrase('Disconnect channels') }
    ]
  },
  {
    id: 'growth', label: phrase('Content & growth'), blurb: phrase('Things that go public or cost money'),
    items: [
      { id: 'content.publish', label: phrase('Publish articles') },
      { id: 'social.post', label: phrase('Write, plan and publish social posts') },
      { id: 'posts.approve', label: phrase('Approve posts before they go out') },
      { id: 'ads.launch', label: phrase('Launch and pause ads (spends money)') },
      { id: 'pr.send', label: phrase('Send PR pitches') },
      { id: 'local.reply', label: phrase('Reply to Google reviews and edit the business profile') }
    ]
  },
  {
    id: 'reports', label: phrase('Reports'), blurb: phrase('Share progress'),
    items: [
      { id: 'reports.export', label: phrase('Export and share reports') },
      { id: 'reports.schedule', label: phrase('Edit the report email schedule') }
    ]
  },
  {
    id: 'settings', label: phrase('Settings'), blurb: phrase('Account-wide choices'),
    items: [
      { id: 'brands.edit', label: phrase('Add, edit and archive brands') },
      { id: 'settings.edit', label: phrase('Edit business profile and preferences') },
      { id: 'autopilot.toggle', label: phrase('Turn Autopilot on or off') },
      { id: 'activity.view', label: phrase('See the activity log') }
    ]
  }
] as const

export type Permission = (typeof EVERY_PERMISSION_GROUP)[number]['items'][number]['id']

/**
 * Permissions that no page and no server route checks yet, because their feature is not open to customers: Ads and
 * AI PR are "Coming soon" tabs, and reports have no export and no email schedule a member could edit. They get no
 * tick box and are not listed under "What I can do", so nobody is promised a power that does nothing. They stay in
 * the type, in the role presets and in what is saved for a member.
 * Take an entry out of this list when its feature is released: its tick box then comes back by itself.
 */
export const UNUSED_PERMISSIONS: readonly Permission[] = [
  'ads.launch', 'pr.send', 'reports.export', 'reports.schedule',
  // Powers over the switched-off SEO parts (see seoFeatures.ts). What a member already has saved is kept.
  ...(SEO_FEATURES_LIVE
    ? []
    : ['sites.add', 'sites.remove', 'sites.scan', 'fixes.mark', 'integrations.connect', 'integrations.disconnect', 'content.publish', 'local.reply', 'autopilot.toggle', 'billing.credits'] as const)
]
export const permissionInUse = (p: Permission): boolean => !UNUSED_PERMISSIONS.includes(p)

const shownItems = (items: readonly { id: Permission; label: string }[]) =>
  items.filter(i => permissionInUse(i.id)).map(i => ({ id: i.id, label: i.label }))

/** The groups as the tick boxes show them: only the permissions that do something, and no group left empty. */
export const PERMISSION_GROUPS: { id: string; label: string; blurb: string; items: { id: Permission; label: string }[] }[] = EVERY_PERMISSION_GROUP
  .map(g => ({ id: g.id, label: g.label, blurb: g.blurb, items: shownItems(g.items) }))
  .filter(g => g.items.length > 0)

/** Every permission that is shown, with its label, in the order shown. */
export const PERMISSION_ITEMS: { id: Permission; label: string }[] = PERMISSION_GROUPS.flatMap(g => g.items)

/** Every permission there is, the ones nothing uses yet included: what a member can have saved. */
export const ALL_PERMISSIONS = EVERY_PERMISSION_GROUP.flatMap(g => g.items.map(i => i.id)) as Permission[]
export const isPermission = (v: unknown): v is Permission => ALL_PERMISSIONS.includes(v as Permission)

export type RoleId = 'owner' | 'admin' | 'manager' | 'editor' | 'viewer' | 'custom'
/** Roles the owner can give to a member. The owner role belongs to whoever signed up first. */
export type MemberRoleId = Exclude<RoleId, 'owner'>

export const ROLES: Record<RoleId, { label: string; blurb: string; permissions: Permission[] }> = {
  owner: { label: phrase('Super admin'), blurb: phrase('Full control, including team and seats.'), permissions: ALL_PERMISSIONS },
  admin: { label: phrase('Admin'), blurb: phrase('Everything except managing the team.'), permissions: ALL_PERMISSIONS },
  manager: {
    label: phrase('Manager'), blurb: phrase('Runs the marketing day to day. No payment or plan changes.'),
    permissions: [
      'billing.view', 'brands.edit', 'sites.add', 'sites.scan', 'fixes.mark', 'integrations.connect', 'integrations.disconnect',
      'content.publish', 'social.post', 'posts.approve', 'ads.launch', 'pr.send', 'local.reply', 'reports.export', 'reports.schedule', 'autopilot.toggle', 'activity.view'
    ]
  },
  editor: {
    label: phrase('Editor'), blurb: SEO_FEATURES_LIVE ? phrase('Creates content and replies to reviews.') : phrase('Writes and plans posts. Someone else approves them.'),
    permissions: ['sites.scan', 'fixes.mark', 'content.publish', 'social.post', 'local.reply', 'reports.export']
  },
  viewer: { label: phrase('Viewer'), blurb: phrase('Can look but not change anything.'), permissions: [] },
  custom: { label: phrase('Custom'), blurb: phrase('Hand-picked permissions.'), permissions: [] }
}

/** The presets offered when inviting. */
export const MEMBER_ROLES: MemberRoleId[] = ['admin', 'manager', 'editor', 'viewer', 'custom']

export const isMemberRole = (v: unknown): v is MemberRoleId => MEMBER_ROLES.includes(v as MemberRoleId)

/**
 * The role name that fits a set of ticked permissions, so editing a preset turns it into "Custom".
 * The permissions nothing uses yet (UNUSED_PERMISSIONS) have no tick box, so they do not count: with every box
 * ticked the person is an "Admin", whether or not those are in the list.
 */
export function roleFor(permissions: readonly Permission[]): MemberRoleId {
  const inUse = (list: readonly Permission[]) => list.filter(permissionInUse)
  const same = (a: readonly Permission[], b: readonly Permission[]) => a.length === b.length && a.every(p => b.includes(p))
  const ticked = inUse(permissions)
  return MEMBER_ROLES.find(r => r !== 'custom' && same(inUse(ROLES[r].permissions), ticked)) ?? 'custom'
}
