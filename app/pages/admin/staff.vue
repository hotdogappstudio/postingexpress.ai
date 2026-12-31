<script setup lang="ts">
definePageMeta({ layout: 'admin', middleware: 'staff' })
useSeoMeta({ title: 'Staff & roles — PostingExpress.ai Admin', robots: 'noindex, nofollow' })

const { staff: me, can } = useStaff()
const { say } = useAdminNotice()

const { data: members, status, error, refresh } = useLazyFetch<AdminStaffMember[]>('/api/admin/staff')
const { data: activity, refresh: refreshActivity } = useLazyFetch<AdminAuditItem[]>('/api/admin/audit', { immediate: can('audit.view') })
const reload = () => { refresh(); if (can('audit.view')) refreshActivity() }

// ---------- Add ----------
const email = ref('')
const role = ref<StaffRole>('support')
const adding = ref(false)
const addError = ref('')
async function add() {
  if (!email.value.trim()) { addError.value = 'Please enter their email address.'; return }
  adding.value = true
  addError.value = ''
  try {
    const added = await $fetch<AdminStaffAdded>('/api/admin/staff', { method: 'POST', body: { email: email.value, role: role.value } })
    if (added.emailed) say(`${added.email} was added as ${STAFF_ROLES[added.role].label}. We emailed them a link to choose a password.`)
    else addError.value = `${added.email} was added, but the email with their link could not be sent. Use "Send link" next to their name to try again.`
    email.value = ''
    reload()
  } catch (err) {
    addError.value = apiErrorMessage(err)
  } finally {
    adding.value = false
  }
}

// ---------- Send the link to choose a password again ----------
const sending = ref('')
const listError = ref('')
async function sendLink(member: AdminStaffMember) {
  sending.value = member.id
  listError.value = ''
  try {
    await $fetch(`/api/admin/staff/${member.id}/link`, { method: 'POST' })
    say(`We emailed ${member.email} a link to choose a password.`)
    if (can('audit.view')) refreshActivity()
  } catch (err) {
    listError.value = apiErrorMessage(err)
  } finally {
    sending.value = ''
  }
}

// ---------- Change / remove (each asks first) ----------
type Change = { member: AdminStaffMember; kind: 'role'; role: StaffRole } | { member: AdminStaffMember; kind: 'status' | 'remove' | 'twoStep' }
const pending = ref<Change | null>(null)
const busy = ref(false)
const changeError = ref('')
function ask(change: Change) {
  changeError.value = ''
  pending.value = change
}
function pickRole(member: AdminStaffMember, e: Event) {
  const el = e.target as HTMLSelectElement
  const picked = el.value
  el.value = member.role // The list shows the saved role until the change is confirmed.
  if (isStaffRole(picked) && picked !== member.role) ask({ member, kind: 'role', role: picked })
}
const dialog = computed(() => {
  const p = pending.value
  if (!p) return null
  const who = p.member.email
  if (p.kind === 'role') return { title: 'Change role', confirm: `Make ${STAFF_ROLES[p.role].label}`, danger: false, text: `${who} changes from ${STAFF_ROLES[p.member.role].label} to ${STAFF_ROLES[p.role].label}.`, more: STAFF_ROLES[p.role].description }
  if (p.kind === 'twoStep') return { title: 'Reset two-step login', confirm: 'Reset', danger: true, text: `${who} is logged out, and the authenticator app on their old phone stops working here.`, more: 'At their next login they scan a new QR code after their password. Only do this when you are sure it is really them asking, for example by phone.' }
  if (p.kind === 'remove') return { title: 'Remove from staff', confirm: 'Remove', danger: true, text: `${who} loses all access to the admin area right away.`, more: 'Their staff account is deleted. A customer account with the same email, if there is one, is not touched.' }
  return p.member.status === 'active'
    ? { title: 'Turn off access', confirm: 'Turn off access', danger: true, text: `${who} is logged out and cannot open the admin area until access is turned on again.`, more: 'They stay on this list with their role.' }
    : { title: 'Turn access back on', confirm: 'Turn on access', danger: false, text: `${who} can open the admin area again as ${STAFF_ROLES[p.member.role].label}.`, more: '' }
})
async function apply() {
  const p = pending.value
  if (!p) return
  busy.value = true
  changeError.value = ''
  try {
    if (p.kind === 'remove') await $fetch(`/api/admin/staff/${p.member.id}`, { method: 'DELETE' })
    else await $fetch(`/api/admin/staff/${p.member.id}`, { method: 'PATCH', body: p.kind === 'role' ? { role: p.role } : p.kind === 'twoStep' ? { resetTwoStep: true } : { status: p.member.status === 'active' ? 'disabled' : 'active' } })
    say(p.kind === 'remove' ? `${p.member.email} was removed from staff.` : p.kind === 'role' ? `${p.member.email} is now ${STAFF_ROLES[p.role].label}.` : p.kind === 'twoStep' ? `Two-step login was reset for ${p.member.email}. They set it up again at their next login.` : `Access ${p.member.status === 'active' ? 'turned off' : 'turned on'} for ${p.member.email}.`)
    pending.value = null
    reload()
  } catch (err) {
    changeError.value = apiErrorMessage(err)
  } finally {
    busy.value = false
  }
}

// ---------- Inboxes: which mailboxes one person reads ----------
const inboxMember = ref<AdminStaffMember | null>(null)
const inboxDraft = ref<StaffInboxId[]>([])
const inboxFollowRole = ref(true)
const inboxBusy = ref(false)
const inboxError = ref('')
function editInboxes(member: AdminStaffMember) {
  inboxError.value = ''
  inboxMember.value = member
  inboxFollowRole.value = !member.inboxesCustom
  inboxDraft.value = [...member.inboxes]
}
const shownInboxes = computed(() => (inboxMember.value && inboxFollowRole.value ? defaultInboxes(inboxMember.value.role) : inboxDraft.value))
function toggleInbox(id: StaffInboxId) {
  // Ticking a box starts from what they have now, and turns "follow the role" off.
  if (inboxFollowRole.value) { inboxDraft.value = [...shownInboxes.value]; inboxFollowRole.value = false }
  inboxDraft.value = inboxDraft.value.includes(id) ? inboxDraft.value.filter(i => i !== id) : [...inboxDraft.value, id]
}
const inboxEmails = (ids: readonly StaffInboxId[]) => STAFF_INBOXES.filter(i => ids.includes(i.id)).map(i => i.email)
async function saveInboxes() {
  const m = inboxMember.value
  if (!m) return
  inboxBusy.value = true
  inboxError.value = ''
  try {
    await $fetch(`/api/admin/staff/${m.id}`, { method: 'PATCH', body: { inboxes: inboxFollowRole.value ? null : inboxDraft.value } })
    say(inboxFollowRole.value ? `${m.email} reads the ${STAFF_ROLES[m.role].label} inbox again.` : `Saved the inboxes ${m.email} can read.`)
    inboxMember.value = null
    reload()
  } catch (err) {
    inboxError.value = apiErrorMessage(err)
  } finally {
    inboxBusy.value = false
  }
}

// ---------- What each role may do ----------
const ABILITIES: { label: string; need: StaffPermission }[] = [
  { label: 'See company revenue and MRR', need: 'revenue.view' },
  { label: 'Export payments (CSV)', need: 'revenue.export' },
  { label: 'See customers', need: 'customers.view' },
  { label: "See a customer's payments", need: 'billing.view' },
  { label: 'Change plans, extend trials, cancel', need: 'subscriptions.manage' },
  { label: 'Create and manage discount codes', need: 'discounts.manage' },
  { label: 'Add or take back credits', need: 'credits.adjust' },
  { label: 'Refund payments', need: 'refunds.issue' },
  { label: 'Send a receipt and invoice again', need: 'invoices.resend' },
  { label: 'See Accounting: payouts to the bank, Stripe fees, disputes', need: 'accounting.view' },
  { label: 'Suspend accounts', need: 'customers.suspend' },
  { label: "Read customers' AI articles", need: 'articles.view' },
  { label: "Retry or delete customers' AI articles", need: 'articles.manage' },
  { label: 'See Editor articles (our Learn guides)', need: 'editor.view' },
  { label: 'Write and publish Editor articles', need: 'editor.manage' },
  { label: "See the website's files and page titles", need: 'website.view' },
  { label: 'Upload, rename and delete website files; change page titles and descriptions', need: 'website.manage' },
  { label: 'See AI costs and the budget check', need: 'costs.view' },
  { label: 'See the Marketing report', need: 'marketing.view' },
  { label: 'Enter ad spend', need: 'marketing.manage' },
  { label: 'See System health (failed scans and why)', need: 'health.view' },
  { label: 'Mark a health issue as solved', need: 'health.manage' },
  { label: 'See Security (failed logins, probes and alerts)', need: 'security.view' },
  { label: 'Mark a security alert as reviewed', need: 'security.manage' },
  { label: 'Read the hello@ inbox (sales)', need: 'inbox.hello' },
  { label: 'Read the support@ inbox', need: 'inbox.support' },
  { label: 'Read the billing@ inbox', need: 'inbox.billing' },
  { label: 'Read the partners@ inbox', need: 'inbox.partners' },
  { label: 'Read the careers@ inbox', need: 'inbox.careers' },
  { label: 'Write and send broadcast emails to every registered user', need: 'broadcast.send' },
  { label: 'Manage staff and see this log', need: 'staff.manage' }
]

const field = 'h-10 rounded-full border border-border bg-white px-3.5 text-sm outline-none focus:border-primary'
</script>

<template>
  <div>
    <AdminPageHeader title="Staff & roles" description="Who can open this admin area, and what each person may see and do." />

    <DashCard title="Add a staff member" subtitle="We email them a link to choose their own staff password. They then log in at /admin-login. A staff account is separate from any customer account with the same email.">
      <form class="flex flex-wrap items-end gap-2" novalidate @submit.prevent="add">
        <label class="min-w-56 flex-1 text-xs font-bold text-muted-foreground sm:max-w-sm">Email
          <input v-model="email" type="email" autocomplete="off" maxlength="200" placeholder="name@company.com" class="mt-1 block w-full" :class="field" />
        </label>
        <label class="text-xs font-bold text-muted-foreground">Role
          <select v-model="role" class="mt-1 block font-semibold" :class="field">
            <option v-for="id in STAFF_ROLE_IDS" :key="id" :value="id">{{ STAFF_ROLES[id].label }}</option>
          </select>
        </label>
        <button type="submit" class="inline-flex h-10 items-center gap-2 rounded-full bg-primary px-5 text-sm font-bold text-white hover:brightness-110 disabled:opacity-60" :disabled="adding">
          <span v-if="adding" class="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />Add
        </button>
      </form>
      <p class="mt-2 text-xs text-muted-foreground">{{ STAFF_ROLES[role].label }}: {{ STAFF_ROLES[role].description }}</p>
      <p v-if="addError" role="alert" class="mt-2 rounded-xl bg-rose-50 px-3.5 py-2.5 text-sm font-semibold text-rose-700">{{ addError }}</p>
    </DashCard>

    <h2 class="mb-3 mt-8 text-base font-extrabold tracking-tight">Staff</h2>
    <p v-if="listError" role="alert" class="mb-3 rounded-xl bg-rose-50 px-3.5 py-2.5 text-sm font-semibold text-rose-700">{{ listError }}</p>
    <AdminTable :loading="status === 'pending'" :empty="!members?.length" :error="error ? apiErrorMessage(error) : null">
      <template #head><tr><th>Person</th><th>Role</th><th>Inboxes</th><th>Access</th><th>Two-step</th><th>Last login</th><th>Added</th><th><span class="sr-only">Actions</span></th></tr></template>
      <tr v-for="m in members" :key="m.id">
        <td class="font-semibold">
          {{ m.email }} <AdminBadge v-if="m.id === me?.id" :tone="adminTones.brand" class="ml-1">You</AdminBadge>
          <AdminBadge v-if="!m.passwordSet" :tone="adminTones.warn" class="ml-1" title="They have not chosen a password yet, so they cannot log in.">No password yet</AdminBadge>
        </td>
        <td>
          <span v-if="m.id === me?.id">{{ STAFF_ROLES[m.role].label }}</span>
          <select v-else :value="m.role" class="h-9 rounded-full border border-border bg-white px-3 text-sm font-semibold outline-none focus:border-primary" :aria-label="`Role of ${m.email}`" @change="pickRole(m, $event)">
            <option v-for="id in STAFF_ROLE_IDS" :key="id" :value="id">{{ STAFF_ROLES[id].label }}</option>
          </select>
        </td>
        <td class="max-w-56">
          <span v-if="m.role === 'super_admin'" class="text-xs font-semibold text-muted-foreground">All five</span>
          <template v-else>
            <p class="text-xs font-semibold [overflow-wrap:anywhere]" :class="m.inboxes.length ? '' : 'text-muted-foreground'">{{ m.inboxes.length ? inboxEmails(m.inboxes).join(', ') : 'None' }}</p>
            <p class="text-[11px] text-muted-foreground">{{ m.inboxesCustom ? 'Picked by a super admin' : 'From their role' }}</p>
            <button type="button" class="mt-1 rounded-full border border-border bg-white px-2.5 py-0.5 text-xs font-bold hover:border-primary/50 hover:text-primary" :aria-label="`Choose the inboxes of ${m.email}`" @click="editInboxes(m)">Choose</button>
          </template>
        </td>
        <td><AdminBadge :tone="m.status === 'active' ? adminTones.good : adminTones.off">{{ m.status === 'active' ? 'On' : 'Turned off' }}</AdminBadge></td>
        <td class="whitespace-nowrap">
          <AdminBadge :tone="m.twoStep ? adminTones.good : adminTones.warn" :title="m.twoStep ? 'They log in with a code from an authenticator app.' : 'They set up an authenticator app at their next login.'">{{ m.twoStep ? 'On' : 'At next login' }}</AdminBadge>
          <button v-if="m.twoStep && m.id !== me?.id" type="button" class="ml-1.5 rounded-full border border-border bg-white px-2.5 py-0.5 text-xs font-bold hover:border-rose-300 hover:text-rose-700" :aria-label="`Reset the two-step login of ${m.email}`" @click="ask({ member: m, kind: 'twoStep' })">Reset</button>
        </td>
        <td class="whitespace-nowrap text-muted-foreground">{{ m.lastLoginAt ? fmtDateTime(m.lastLoginAt) : 'Never' }}</td>
        <td class="whitespace-nowrap text-muted-foreground">{{ fmtDate(m.createdAt) }}</td>
        <td class="whitespace-nowrap text-right">
          <template v-if="m.id !== me?.id">
            <button v-if="m.status === 'active'" type="button" class="mr-1.5 rounded-full border border-border bg-white px-2.5 py-1 text-xs font-bold hover:border-primary/50 hover:text-primary disabled:opacity-60" :disabled="sending === m.id" :title="m.passwordSet ? 'Email them a link to choose a new password' : 'Email them the link to choose a password again'" @click="sendLink(m)">{{ sending === m.id ? 'Sending…' : 'Send link' }}</button>
            <button type="button" class="rounded-full border border-border bg-white px-2.5 py-1 text-xs font-bold hover:border-primary/50 hover:text-primary" @click="ask({ member: m, kind: 'status' })">{{ m.status === 'active' ? 'Turn off' : 'Turn on' }}</button>
            <button type="button" class="ml-1.5 rounded-full border border-border bg-white px-2.5 py-1 text-xs font-bold hover:border-rose-300 hover:text-rose-700" @click="ask({ member: m, kind: 'remove' })">Remove</button>
          </template>
          <span v-else class="text-xs text-muted-foreground">Ask another super admin to change your own access</span>
        </td>
      </tr>
    </AdminTable>

    <h2 class="mb-3 mt-8 text-base font-extrabold tracking-tight">What each role may do</h2>
    <div class="overflow-hidden rounded-2xl border border-border bg-white">
      <div class="overflow-x-auto">
        <table class="admin-table w-full text-left text-sm">
          <thead><tr><th>Ability</th><th v-for="id in STAFF_ROLE_IDS" :key="id" class="text-center">{{ STAFF_ROLES[id].label }}</th></tr></thead>
          <tbody>
            <tr v-for="a in ABILITIES" :key="a.need">
              <td class="font-semibold">{{ a.label }}</td>
              <td v-for="id in STAFF_ROLE_IDS" :key="id" class="text-center">
                <AppIcon v-if="staffCan(id, a.need)" name="check" class="mx-auto h-4 w-4 text-emerald-600" />
                <span v-else class="text-muted-foreground" aria-hidden="true">–</span>
                <span class="sr-only">{{ staffCan(id, a.need) ? 'Yes' : 'No' }}</span>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <DashCard v-if="can('audit.view')" class="mt-8" title="Recent admin activity" subtitle="The last 100 changes staff made, newest first.">
      <ul class="divide-y divide-border text-sm">
        <li v-for="a in activity" :key="a.id" class="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5 py-2.5">
          <p class="min-w-0 [overflow-wrap:anywhere]">
            <span class="font-semibold">{{ auditLabel(a.action) }}</span>
            <span v-if="auditDetail(a)" class="text-muted-foreground"> · {{ auditDetail(a) }}</span>
            <NuxtLink v-if="a.targetUserId && !a.action.startsWith('staff.')" :to="`/admin/customers/${a.targetUserId}`" class="ml-1.5 text-xs font-bold text-primary hover:underline">Open customer</NuxtLink>
          </p>
          <p class="shrink-0 text-xs text-muted-foreground">{{ a.actor }} · {{ fmtDateTime(a.createdAt) }}</p>
        </li>
      </ul>
      <p v-if="activity && !activity.length" class="py-6 text-center text-sm text-muted-foreground">Nothing yet. Every change made in the admin area is recorded here.</p>
    </DashCard>

    <AdminDialog v-if="inboxMember" title="Choose inboxes" confirm-label="Save inboxes" :busy="inboxBusy" :error="inboxError" @close="inboxMember = null" @confirm="saveInboxes">
      <p>Which mailboxes <b class="[overflow-wrap:anywhere]">{{ inboxMember.email }}</b> reads in the Inbox. It takes effect on their next page load.</p>
      <label class="flex items-start gap-3 rounded-xl bg-muted/50 px-3.5 py-2.5">
        <input v-model="inboxFollowRole" type="checkbox" class="mt-0.5 h-4 w-4" />
        <span><span class="font-bold">Follow their role</span> ({{ STAFF_ROLES[inboxMember.role].label }}: {{ defaultInboxes(inboxMember.role).length ? inboxEmails(defaultInboxes(inboxMember.role)).join(', ') : 'no inbox' }})</span>
      </label>
      <ul class="space-y-1.5">
        <li v-for="i in STAFF_INBOXES" :key="i.id">
          <label class="flex cursor-pointer items-center gap-3 rounded-xl border border-border px-3.5 py-2 hover:border-primary/50">
            <input type="checkbox" class="h-4 w-4" :checked="shownInboxes.includes(i.id)" @change="toggleInbox(i.id)" />
            <span class="font-semibold">{{ i.email }}</span><span class="text-xs text-muted-foreground">{{ i.label }}</span>
          </label>
        </li>
      </ul>
      <p v-if="!inboxFollowRole && !inboxDraft.length" class="text-xs font-semibold text-amber-800">With none ticked, this person cannot open any inbox.</p>
    </AdminDialog>

    <AdminDialog v-if="pending && dialog" :title="dialog.title" :confirm-label="dialog.confirm" :danger="dialog.danger" :busy="busy" :error="changeError" @close="pending = null" @confirm="apply">
      <p>{{ dialog.text }}</p>
      <p v-if="dialog.more" class="text-muted-foreground">{{ dialog.more }}</p>
    </AdminDialog>
  </div>
</template>
