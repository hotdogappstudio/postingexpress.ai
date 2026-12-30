/**
 * Security log: what the admin Security page records, how serious each kind is, and which paths count as a
 * hack probe. The server writes rows into `security_events` (see server/utils/security-log.ts); the admin page
 * at /admin/security shows them, and the red bubble counts unreviewed alerts and warnings.
 *
 * Three levels:
 * - `alert`: raises the bubble and can email the billing notification address the first time in an hour.
 * - `warning`: raises the bubble.
 * - `info`: kept in the log only (so the bubble is not lit all day by robots probing /.env).
 *
 * Some kinds start as warning or info and become worse once they keep happening from the same subject in an hour
 * (`escalateAt` / `escalateTo`).
 */

export type SecuritySeverity = 'alert' | 'warning' | 'info'

export const SECURITY_KINDS = {
  staff_login_fail: {
    severity: 'warning', escalateAt: 10, escalateTo: 'alert',
    label: 'Wrong staff password',
    meaning: 'Someone typed a wrong password (or an unknown email) on the staff login page.',
    todo: 'Check the network and email. Many tries from one place: block the network. One account under attack: reset that person’s password and two-step login.'
  },
  staff_login_blocked: {
    severity: 'warning', escalateAt: 5, escalateTo: 'alert',
    label: 'Staff login blocked by rate limit',
    meaning: 'Too many staff login tries from one network (or for one email from that network) in 15 minutes.',
    todo: 'Look at the network. If it is not a known office or VPN, treat it as an attack on the staff login.'
  },
  staff_code_fail: {
    severity: 'warning', escalateAt: 5, escalateTo: 'alert',
    label: 'Wrong staff two-step code',
    meaning: 'Someone who already knew a staff password typed a wrong authenticator code.',
    todo: 'The password may already be known. Reset that staff member’s two-step login and tell them to change their password.'
  },
  staff_code_blocked: {
    severity: 'alert',
    label: 'Staff two-step codes blocked by rate limit',
    meaning: 'Too many wrong authenticator codes for one staff account.',
    todo: 'Reset that person’s two-step login, force a password change, and check whether their email was opened by someone else.'
  },
  staff_added: {
    severity: 'warning',
    label: 'Staff member added',
    meaning: 'A super admin added someone to the staff list.',
    todo: 'Confirm the email and role were meant to be added. Unexpected adds are a sign a super admin account is compromised.'
  },
  staff_role_changed: {
    severity: 'warning',
    label: 'Staff role or access changed',
    meaning: 'A staff member’s role, status or mailboxes were changed.',
    todo: 'Confirm the change was intended. A sudden promotion to super admin is especially serious.'
  },
  staff_two_step_reset: {
    severity: 'warning',
    label: 'Staff two-step login reset',
    meaning: 'A super admin cleared someone’s authenticator app so they can set it up again.',
    todo: 'Confirm the person asked for this (lost phone). If not, their account may be under takeover.'
  },
  staff_password_reset: {
    severity: 'warning',
    label: 'Staff password changed via emailed link',
    meaning: 'Someone used a valid emailed link to choose a new staff password.',
    todo: 'Confirm the person asked for a reset. If not, their inbox may have been read by someone else.'
  },
  customer_login_fail: {
    severity: 'warning', escalateAt: 20, escalateTo: 'alert',
    label: 'Wrong customer password',
    meaning: 'A customer login failed (wrong email or password).',
    todo: 'Many tries on one account: the customer may be under attack — ask them to reset their password. One network hitting many accounts: block or watch the network.'
  },
  customer_login_blocked: {
    severity: 'warning', escalateAt: 10, escalateTo: 'alert',
    label: 'Customer login blocked by rate limit',
    meaning: 'Too many customer login tries from one network (or for one email from that network).',
    todo: 'Look at the network. Persistent limits from the same place are often a password-guessing bot.'
  },
  customer_password_fail: {
    severity: 'warning', escalateAt: 5, escalateTo: 'alert',
    label: 'Wrong current password when changing password',
    meaning: 'Someone logged in tried to change a password but typed the current one wrong.',
    todo: 'A few tries are normal. Hitting the limit means someone with a stolen session is guessing the password — the customer should sign out everywhere and reset.'
  },
  rate_limited: {
    severity: 'info', escalateAt: 50, escalateTo: 'warning',
    label: 'Public form rate limit hit',
    meaning: 'A visitor hit a database rate limit on a public form (sign-up, forgot password, and so on).',
    todo: 'Normal in small numbers. A flood from one network on many forms is a bot — note the limit name in the detail.'
  },
  stripe_webhook_forged: {
    severity: 'alert',
    label: 'Stripe webhook signature failed',
    meaning: 'Someone called the Stripe webhook address without a valid signature.',
    todo: 'Confirm Stripe’s dashboard still points at our webhook. Repeated failures from one place are an attack on the payment endpoint.'
  },
  cron_forged: {
    severity: 'alert',
    label: 'Cron called with a wrong secret',
    meaning: 'Someone called a timed-job address without the right CRON_SECRET.',
    todo: 'Confirm CRON_SECRET in Vercel has not leaked. Change it if you are unsure, and redeploy.'
  },
  report_stop_forged: {
    severity: 'alert',
    label: 'Forged report stop link',
    meaning: 'Someone opened or pressed a “Stop these emails” link whose signature did not match.',
    todo: 'A few are scanners guessing URLs. A flood means someone is probing the report-stop signing key.'
  },
  csrf_blocked: {
    severity: 'warning', escalateAt: 20, escalateTo: 'alert',
    label: 'Cross-site request blocked',
    meaning: 'A state-changing API call came with a foreign Origin header.',
    todo: 'Usually a malicious site trying to use a logged-in browser. Note the path and Origin in the detail.'
  },
  ssrf_blocked: {
    severity: 'warning',
    label: 'Fetch to a private address blocked',
    meaning: 'Code that only fetches public websites was asked to open a private or local address (SSRF attempt).',
    todo: 'Check which tool or scan triggered it. A customer pointing a scan at an internal IP is usually a mistake; a flood is probing.'
  },
  upload_refused: {
    severity: 'warning',
    label: 'Dangerous upload refused',
    meaning: 'An uploaded file was refused: wrong type, or an SVG with scripts or active parts.',
    todo: 'Staff uploads: confirm who uploaded it. Customer avatars: a few bad files are normal; many from one account is probing.'
  },
  probe: {
    severity: 'info', escalateAt: 30, escalateTo: 'warning',
    label: 'Hack probe path',
    meaning: 'Someone asked for a path known from WordPress, PHP and secret-file attacks (/.env, /wp-login.php, and so on).',
    todo: 'Noise from the open internet. One network probing many paths in an hour is worth watching; the path itself is never served.'
  },
  chargeback: {
    severity: 'alert',
    label: 'Payment chargeback opened',
    meaning: 'A customer disputed a payment with their bank (Stripe charge.dispute.created).',
    todo: 'Open the Stripe dispute, gather evidence, and answer before the deadline. Credits bought with that payment were taken back while the bank decides.'
  },
  admin_access_denied: {
    severity: 'warning', escalateAt: 15, escalateTo: 'alert',
    label: 'Admin API access refused',
    meaning: 'Someone called a staff API without a staff login, or with a role that lacks the permission.',
    todo: 'No session: someone is probing /api/admin. Logged-in staff lacking a permission is usually a role mistake — check who and which path.'
  }
} as const satisfies Record<string, {
  severity: SecuritySeverity
  escalateAt?: number
  escalateTo?: SecuritySeverity
  label: string
  meaning: string
  todo: string
}>

export type SecurityKind = keyof typeof SECURITY_KINDS
export const SECURITY_KIND_IDS = Object.keys(SECURITY_KINDS) as [SecurityKind, ...SecurityKind[]]
export const isSecurityKind = (v: unknown): v is SecurityKind => typeof v === 'string' && Object.hasOwn(SECURITY_KINDS, v)
export const securityLabel = (kind: string) => (isSecurityKind(kind) ? SECURITY_KINDS[kind].label : kind)

/** How serious a kind is after `count` hits in the same hour. */
export function securitySeverityFor(kind: SecurityKind, count: number, override?: SecuritySeverity): SecuritySeverity {
  const meta = SECURITY_KINDS[kind]
  const base = override ?? meta.severity
  const at = 'escalateAt' in meta ? meta.escalateAt : undefined
  const to = 'escalateTo' in meta ? meta.escalateTo : undefined
  if (at != null && to && count >= at) return worseSeverity(base, to)
  return base
}

const RANK: Record<SecuritySeverity, number> = { info: 0, warning: 1, alert: 2 }
export const worseSeverity = (a: SecuritySeverity, b: SecuritySeverity): SecuritySeverity =>
  RANK[a] >= RANK[b] ? a : b

/** How often the red bubble next to Security is refreshed while the admin area is open. */
export const SECURITY_BUBBLE_EVERY_MS = 60_000

export const SECURITY_NOTE_MAX = 500

/**
 * Paths that are almost never real pages on this site, and are typical of automated scanners looking for
 * WordPress, PHP admin tools, or leaked secret files. Matched case-insensitively on the path only (no query).
 */
const PROBE_EXACT = new Set([
  '/.env', '/.env.local', '/.env.production', '/.env.backup', '/.git', '/.git/config', '/.svn', '/.htaccess',
  '/wp-login.php', '/wp-admin', '/wp-admin/', '/xmlrpc.php', '/wp-cron.php', '/wordpress', '/wordpress/',
  '/phpmyadmin', '/phpmyadmin/', '/admin.php', '/administrator', '/administrator/',
  '/vendor/phpunit', '/vendor/phpunit/phpunit', '/phpunit',
  '/actuator', '/actuator/env', '/server-status', '/server-info',
  '/config.json', '/credentials.json', '/.aws/credentials', '/id_rsa', '/id_rsa.pub'
])

const PROBE_PREFIXES = [
  '/.env', '/.git/', '/wp-admin/', '/wp-content/', '/wp-includes/', '/phpmyadmin/',
  '/vendor/phpunit/', '/actuator/', '/admin/config'
]

/** True when this path looks like a known attack probe rather than a real page on the site. */
export function isSecurityProbe(path: string): boolean {
  const raw = (path.split('?')[0] || '/').toLowerCase()
  // Collapse repeated slashes and reject obvious traversal.
  const clean = raw.replace(/\/{2,}/g, '/')
  if (clean.includes('..') || clean.includes('%2e%2e') || clean.includes('%2e.')) return true
  if (PROBE_EXACT.has(clean)) return true
  if (PROBE_PREFIXES.some(p => clean === p.slice(0, -1) || clean.startsWith(p))) return true
  // Common secret-file suffixes on odd paths: /backup/.env, /api/.env, and so on.
  if (/(?:^|\/)\.env(?:\.|$)|(?:^|\/)\.git(?:\/|$)|wp-login\.php$|xmlrpc\.php$/i.test(clean)) return true
  return false
}
