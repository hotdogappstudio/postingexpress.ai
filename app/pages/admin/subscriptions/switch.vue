<script setup lang="ts">
// Subscriptions → Switch offer. Two jobs: send the notice about the new plans to the customers on an old plan (once,
// on the day the new plans are live), and watch the switches that follow. The follow-ups to the notice go out by
// themselves (every 7 days, and on the last day): the page says how many customers they are for. A switch whose refund could not be made
// is listed first and in red: the customer was charged, and somebody has to refund them by hand.
definePageMeta({ layout: 'admin', middleware: 'staff' })
useSeoMeta({ title: 'Switch offer — PostingExpress.ai Admin', robots: 'noindex, nofollow' })

const { can } = useStaff()
const { say } = useAdminNotice()
const manage = computed(() => can('subscriptions.manage'))

interface Answer { board: AdminSwitchBoard; recipients: AdminPlanNotices | null; followUps: AdminSwitchReminders | null; announcement: AdminPlanAnnouncements | null }
const { data, status: state, error, refresh } = useLazyFetch<Answer>('/api/admin/subscriptions/switch')
const board = computed(() => data.value?.board ?? null)

// The early announcement goes out by itself (server/tasks/billing/planMail.ts): the page says when, how many have
// had it and how many are still due, and lists on request who would get which email. It sends nothing from here.
const hongKong = (iso: string) => new Date(iso).toLocaleString('en', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Asia/Hong_Kong' })
const announcement = ref<AdminPlanAnnouncements | null>(null)
const listingAnnouncement = ref(false)
const announcementFailure = ref('')
async function listAnnouncement() {
  listingAnnouncement.value = true
  announcementFailure.value = ''
  try {
    announcement.value = (await $fetch<Answer>('/api/admin/subscriptions/switch', { query: { announcement: 1 } })).announcement
  } catch (err) {
    announcementFailure.value = apiErrorMessage(err)
  } finally {
    listingAnnouncement.value = false
  }
}

const KINDS: { id: AdminNoticeKind; label: string; says: string }[] = [
  { id: 'paying', label: 'Paying', says: 'Stay on the plan at the same price, or switch and get the unused part of the last payment back.' },
  { id: 'trial', label: 'On a free trial', says: 'The trial goes on. Switch before it ends and the first payment is for the new plans.' },
  { id: 'paying-ending', label: 'Paying, set to end', says: 'The plan still ends on its day. A switch keeps the account running on the new plans.' },
  { id: 'trial-ending', label: 'On a free trial, set to end', says: 'The trial still ends without a charge. A switch keeps the account running on the new plans.' }
]
const kindLabel = (k: AdminNoticeKind) => KINDS.find(x => x.id === k)?.label ?? k
const dueTotal = computed(() => (board.value ? Object.values(board.value.due).reduce((sum, n) => sum + n, 0) : 0))
const lastDay = (iso: string) => new Date(iso).toLocaleDateString('en', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })

// The list of addresses asks Stripe for each customer, so it is only made when somebody wants to read it.
const recipients = ref<AdminPlanNotices | null>(null)
const listing = ref(false)
const failure = ref('')
async function listRecipients() {
  listing.value = true
  failure.value = ''
  try {
    recipients.value = (await $fetch<Answer>('/api/admin/subscriptions/switch', { query: { recipients: 1 } })).recipients
  } catch (err) {
    failure.value = apiErrorMessage(err)
  } finally {
    listing.value = false
  }
}

// Who is due a follow-up today: the same kind of list, and it sends nothing either.
const followUps = ref<AdminSwitchReminders | null>(null)
const listingFollowUps = ref(false)
const followUpFailure = ref('')
async function listFollowUps() {
  listingFollowUps.value = true
  followUpFailure.value = ''
  try {
    followUps.value = (await $fetch<Answer>('/api/admin/subscriptions/switch', { query: { followUps: 1 } })).followUps
  } catch (err) {
    followUpFailure.value = apiErrorMessage(err)
  } finally {
    listingFollowUps.value = false
  }
}

const asking = ref(false)
const sending = ref(false)
const sent = ref<AdminPlanNotices | null>(null)
async function send() {
  sending.value = true
  failure.value = ''
  try {
    const res = await $fetch<{ result: AdminPlanNotices; board: AdminSwitchBoard }>('/api/admin/subscriptions/switch-notice', { method: 'POST', body: { expect: dueTotal.value } })
    sent.value = res.result
    recipients.value = null
    say(res.result.failed ? `Sent ${res.result.sent}. ${res.result.failed} could not be sent: press Send again for those.` : `Sent to ${res.result.sent} customers.`)
    await refresh()
  } catch (err) {
    failure.value = apiErrorMessage(err)
  } finally {
    sending.value = false
    asking.value = false
  }
}

const STATUS: Record<AdminSwitchRow['status'], { label: string; tone: string }> = {
  done: { label: 'Done', tone: 'bg-emerald-100 text-emerald-700' },
  refund_owed: { label: 'Refund owed', tone: 'bg-rose-100 text-rose-700' },
  failed: { label: 'Not made', tone: 'bg-zinc-100 text-zinc-700' },
  started: { label: 'In progress', tone: 'bg-amber-100 text-amber-800' },
  stuck: { label: 'Stopped halfway', tone: 'bg-rose-100 text-rose-700' }
}
const needsPerson = (s: AdminSwitchRow) => s.status === 'refund_owed' || s.status === 'stuck'
// The ones that need a person come first.
const switches = computed(() => [...(board.value?.switches ?? [])].sort((a, b) => Number(needsPerson(b)) - Number(needsPerson(a))))
const owed = computed(() => switches.value.filter(s => s.status === 'refund_owed'))
const stuck = computed(() => switches.value.filter(s => s.status === 'stuck'))
</script>

<template>
  <div>
    <AdminPageHeader title="Switch offer" description="Customers on Explore, Growth or Accelerate as one plan can move to the new plans. Send them the notice once, then watch the switches here." />

    <AdminSubscriptionTabs />

    <p v-if="error" role="alert" class="mb-4 rounded-xl bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-700">{{ apiErrorMessage(error) }}</p>
    <p v-else-if="!board" class="text-sm text-muted-foreground">{{ state === 'pending' ? 'Loading…' : '' }}</p>

    <template v-if="board">
      <p v-if="owed.length" role="alert" class="mb-4 rounded-xl bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-700">
        {{ owed.length === 1 ? '1 customer was charged for the new plans but did not get the refund.' : `${owed.length} customers were charged for the new plans but did not get their refund.` }}
        Refund them on their customer page (Payments → Refund), the amount in the "Owed" column below.
      </p>
      <p v-if="stuck.length" role="alert" class="mb-4 rounded-xl bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-700">
        {{ stuck.length === 1 ? '1 switch stopped halfway.' : `${stuck.length} switches stopped halfway.` }}
        Open the customer: if they are on the new plans and were charged, check that the refund in the "Refunded" column was made, and refund it by hand if it was not.
      </p>

      <DashCard title="The early announcement" subtitle="“Coming on …: SEO & GEO Scan and AI Content as separate plans, at lower prices”. It goes out by itself, once to everybody, before the new plans start: customers on an old plan read what it means for them, everybody else with a login reads the news and the prices.">
        <p v-if="board.announcement.blocker" class="rounded-xl bg-amber-50 px-3.5 py-2.5 text-sm font-semibold text-amber-900">It is not going out right now. {{ board.announcement.blocker }}</p>
        <p v-else class="rounded-xl bg-emerald-50 px-3.5 py-2.5 text-sm font-semibold text-emerald-800">It is going out: the job looks every minute, and goes on until the new plans are released.</p>
        <p class="mt-3 text-sm text-muted-foreground">
          It goes out from <b class="text-foreground">{{ hongKong(board.announcement.from) }}</b> (Hong Kong time).
          <b class="text-foreground">{{ board.announcement.sent }}</b> {{ board.announcement.sent === 1 ? 'account has' : 'accounts have' }} had it.
          Still due: <b class="text-foreground">{{ board.announcement.customersDue }}</b> {{ board.announcement.customersDue === 1 ? 'customer' : 'customers' }} on an old plan and <b class="text-foreground">{{ board.announcement.othersDue }}</b> {{ board.announcement.othersDue === 1 ? 'person' : 'people' }} without a plan.
          Someone who joins before the release gets it within minutes. Left out: test accounts that do not pay through Stripe, and anybody who unsubscribed from our news or whose address bounced (a customer on an old plan always gets it).
        </p>
        <p v-if="announcementFailure" role="alert" class="mt-3 rounded-xl bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-700">{{ announcementFailure }}</p>
        <div v-if="manage" class="mt-4">
          <button type="button" class="inline-flex h-10 items-center rounded-full border border-border bg-white px-4 text-sm font-bold hover:border-primary/50 hover:text-primary disabled:opacity-50" :disabled="listingAnnouncement" @click="listAnnouncement">{{ listingAnnouncement ? 'Listing…' : 'List who is still due it (sends nothing)' }}</button>
        </div>
        <div v-if="announcement" class="mt-4">
          <p class="text-sm font-bold">Would go to {{ announcement.emails.length }} of {{ announcement.customers + announcement.others }}<span v-if="announcement.failed" class="text-rose-700"> · {{ announcement.failed }} have no address we can read</span></p>
          <div class="mt-2 max-h-80 overflow-auto rounded-xl border border-border">
            <table class="w-full min-w-[480px] text-sm">
              <thead><tr class="text-left text-[11px] uppercase tracking-wide text-muted-foreground"><th class="px-3 py-2">Email</th><th class="px-3 py-2">Plan</th><th class="px-3 py-2">Which email</th><th class="px-3 py-2">Language</th></tr></thead>
              <tbody>
                <tr v-for="m in announcement.emails" :key="m.to" class="border-t border-border"><td class="px-3 py-1.5 font-semibold">{{ m.to }}</td><td class="px-3 py-1.5">{{ m.plan ?? '–' }}</td><td class="px-3 py-1.5">{{ m.kind === 'no-plan' ? 'No plan: the news and the prices' : kindLabel(m.kind) }}</td><td class="px-3 py-1.5 text-muted-foreground">{{ m.language }}</td></tr>
              </tbody>
            </table>
          </div>
        </div>
      </DashCard>

      <div class="mt-6" />
      <DashCard title="The notice email" subtitle="“[Action required] Important notice: new module plans start on …”. Each customer gets it once, in their language, with the paragraph that fits them.">
        <p v-if="board.blocker" class="rounded-xl bg-amber-50 px-3.5 py-2.5 text-sm font-semibold text-amber-900">It cannot be sent yet. {{ board.blocker }}</p>
        <p class="mt-3 text-sm text-muted-foreground">It goes out by itself from <b class="text-foreground">{{ hongKong(board.noticeFrom) }}</b> (Hong Kong time), once the new plans are released. People without a plan get a short email with a button to the price cards at the same time. The button below sends the notice at once.</p>

        <div class="mt-3 grid gap-3 sm:grid-cols-2">
          <div v-for="k in KINDS" :key="k.id" class="rounded-2xl border border-border p-3.5">
            <p class="flex items-baseline justify-between gap-2"><span class="text-sm font-bold">{{ k.label }}</span><span class="text-xl font-extrabold tabular-nums">{{ board.due[k.id] }}</span></p>
            <p class="mt-1 text-xs text-muted-foreground">{{ k.says }}</p>
          </div>
        </div>
        <p class="mt-3 text-sm text-muted-foreground">
          <b class="text-foreground">{{ dueTotal }}</b> {{ dueTotal === 1 ? 'customer has' : 'customers have' }} not had the notice yet, <b class="text-foreground">{{ board.notified }}</b> already {{ board.notified === 1 ? 'has' : 'have' }}.
          Sent today, the last day to switch would be <b class="text-foreground">{{ lastDay(board.deadline) }}</b> (30 days). Test accounts that do not pay through Stripe are never sent it.
        </p>

        <p v-if="failure" role="alert" class="mt-3 rounded-xl bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-700">{{ failure }}</p>

        <div v-if="manage" class="mt-4 flex flex-wrap items-center gap-2">
          <button type="button" class="inline-flex h-10 items-center rounded-full border border-border bg-white px-4 text-sm font-bold hover:border-primary/50 hover:text-primary disabled:opacity-50" :disabled="listing || !dueTotal" @click="listRecipients">{{ listing ? 'Listing…' : 'List who gets it (sends nothing)' }}</button>
          <template v-if="!board.blocker && dueTotal">
            <button v-if="!asking" type="button" class="inline-flex h-10 items-center rounded-full bg-primary px-5 text-sm font-bold text-white hover:brightness-110" @click="asking = true">Send the notice to {{ dueTotal }} {{ dueTotal === 1 ? 'customer' : 'customers' }}</button>
            <template v-else>
              <span class="text-sm font-semibold">This starts their 30 days and cannot be taken back.</span>
              <button type="button" class="inline-flex h-10 items-center rounded-full bg-rose-600 px-5 text-sm font-bold text-white hover:brightness-110 disabled:opacity-50" :disabled="sending" @click="send">{{ sending ? 'Sending…' : `Yes, send ${dueTotal} ${dueTotal === 1 ? 'email' : 'emails'} now` }}</button>
              <button type="button" class="inline-flex h-10 items-center rounded-full border border-border bg-white px-4 text-sm font-bold" :disabled="sending" @click="asking = false">Not now</button>
            </template>
          </template>
        </div>

        <template v-for="run in [sent, recipients]" :key="run?.dryRun ? 'list' : 'sent'">
          <div v-if="run" class="mt-4">
            <p class="text-sm font-bold">{{ run.dryRun ? `Would go to ${run.emails.length} of ${run.due}` : `Sent to ${run.sent} of ${run.due}` }}<span v-if="run.failed" class="text-rose-700"> · {{ run.failed }} {{ run.dryRun ? 'have no address we can read' : 'could not be sent' }}</span></p>
            <div class="mt-2 max-h-80 overflow-auto rounded-xl border border-border">
              <table class="w-full min-w-[480px] text-sm">
                <thead><tr class="text-left text-[11px] uppercase tracking-wide text-muted-foreground"><th class="px-3 py-2">Email</th><th class="px-3 py-2">Plan</th><th class="px-3 py-2">Paragraph</th><th class="px-3 py-2">Language</th></tr></thead>
                <tbody>
                  <tr v-for="m in run.emails" :key="m.to" class="border-t border-border"><td class="px-3 py-1.5 font-semibold">{{ m.to }}</td><td class="px-3 py-1.5">{{ m.plan }}</td><td class="px-3 py-1.5">{{ kindLabel(m.kind) }}</td><td class="px-3 py-1.5 text-muted-foreground">{{ m.language }}</td></tr>
                </tbody>
              </table>
            </div>
          </div>
        </template>
      </DashCard>

      <div class="mt-6">
        <DashCard title="The follow-up emails" subtitle="“[Action required] Reminder: you can switch to the new plans until …”. They go out by themselves: every 7 days (day 7, 14, 21 and 28 after the notice), and one very last time on the last day.">
          <p v-if="board.followUps.blocker" class="rounded-xl bg-amber-50 px-3.5 py-2.5 text-sm font-semibold text-amber-900">None is sent yet. {{ board.followUps.blocker }}</p>
          <p class="mt-3 text-sm text-muted-foreground">
            <b class="text-foreground">{{ board.followUps.waiting }}</b> {{ board.followUps.waiting === 1 ? 'customer has' : 'customers have' }} had the notice and not acted yet<template v-if="!board.followUps.blocker">, <b class="text-foreground">{{ board.followUps.dueNow }}</b> {{ board.followUps.dueNow === 1 ? 'is' : 'are' }} due a follow-up today</template>.
            A customer who switched, whose plan ended or whose plan is set to end is left alone. Nobody gets the same follow-up twice.
          </p>
          <p v-if="followUpFailure" role="alert" class="mt-3 rounded-xl bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-700">{{ followUpFailure }}</p>
          <div v-if="manage && !board.followUps.blocker" class="mt-4">
            <button type="button" class="inline-flex h-10 items-center rounded-full border border-border bg-white px-4 text-sm font-bold hover:border-primary/50 hover:text-primary disabled:opacity-50" :disabled="listingFollowUps || !board.followUps.dueNow" @click="listFollowUps">{{ listingFollowUps ? 'Listing…' : 'List who is due one today (sends nothing)' }}</button>
          </div>
          <div v-if="followUps" class="mt-4">
            <p class="text-sm font-bold">Would go to {{ followUps.emails.length }} of {{ followUps.due }}<span v-if="followUps.failed" class="text-rose-700"> · {{ followUps.failed }} have no address we can read</span></p>
            <div class="mt-2 max-h-80 overflow-auto rounded-xl border border-border">
              <table class="w-full min-w-[560px] text-sm">
                <thead><tr class="text-left text-[11px] uppercase tracking-wide text-muted-foreground"><th class="px-3 py-2">Email</th><th class="px-3 py-2">Plan</th><th class="px-3 py-2">Follow-up</th><th class="px-3 py-2">Last day to switch</th><th class="px-3 py-2">Language</th></tr></thead>
                <tbody>
                  <tr v-for="m in followUps.emails" :key="m.to" class="border-t border-border"><td class="px-3 py-1.5 font-semibold">{{ m.to }}</td><td class="px-3 py-1.5">{{ m.plan }}</td><td class="px-3 py-1.5">{{ m.last ? 'The very last one' : `Day ${m.day}` }}</td><td class="px-3 py-1.5">{{ lastDay(m.deadline) }}</td><td class="px-3 py-1.5 text-muted-foreground">{{ m.language }}</td></tr>
                </tbody>
              </table>
            </div>
          </div>
        </DashCard>
      </div>

      <h2 class="mb-3 mt-8 text-lg font-extrabold">Switches</h2>
      <AdminTable :loading="false" :empty="!switches.length" :error="null" empty-text="Nobody has switched yet.">
        <template #head>
          <tr><th>Customer</th><th>When</th><th>From</th><th>To</th><th class="num">Charged</th><th class="num">Refunded</th><th class="num">Owed</th><th>Status</th></tr>
        </template>
        <tr v-for="s in switches" :key="s.id" :class="needsPerson(s) ? 'bg-rose-50' : ''">
          <td class="max-w-56"><NuxtLink :to="`/admin/customers/${s.accountId}`" class="block truncate font-bold hover:text-primary">{{ s.email || s.accountId }}</NuxtLink></td>
          <td class="whitespace-nowrap">{{ fmtDate(s.agreedAt) }}</td>
          <td class="whitespace-nowrap">{{ s.from }}<span v-if="s.trial" class="text-xs text-muted-foreground"> · trial</span></td>
          <td class="min-w-40">{{ s.to }}</td>
          <td class="num">{{ s.chargedCents === null ? '–' : adminUsd(s.chargedCents) }}</td>
          <td class="num">{{ adminUsd(s.refundedCents) }}<span v-if="s.refundCents !== s.refundedCents" class="block text-xs text-muted-foreground">of {{ adminUsd(s.refundCents) }}</span></td>
          <td class="num font-bold" :class="s.status === 'refund_owed' ? 'text-rose-700' : 'text-muted-foreground'">{{ s.status === 'refund_owed' ? adminUsd(s.refundCents - s.refundedCents) : '–' }}</td>
          <td><AdminBadge :tone="STATUS[s.status].tone">{{ STATUS[s.status].label }}</AdminBadge><span v-if="s.error" class="mt-0.5 block max-w-56 text-xs text-muted-foreground">{{ s.error }}</span></td>
        </tr>
      </AdminTable>
    </template>
  </div>
</template>
