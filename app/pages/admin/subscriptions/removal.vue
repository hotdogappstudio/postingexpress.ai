<script setup lang="ts">
// Subscriptions → Data removal. The Cancellation Policy promises that the data of an account is kept for 90 days
// after its plan ends and then deleted. This page lists the accounts that are due, those that come due within 30
// days, and those a person has to decide about. It is a list to read: nothing on it removes anything, and the
// removal itself is switched off (DATA_REMOVAL_ON in server/utils/standing.ts).
// Nothing is removed before the owner of the account was emailed, 14 days ahead: the page says so, and shows for
// each account when that email went out. The emails are sent by the job, never from this page.
definePageMeta({ layout: 'admin', middleware: 'staff' })
useSeoMeta({ title: 'Data removal — PostingExpress.ai Admin', robots: 'noindex, nofollow' })

const { data, status: state, error } = useLazyFetch<{ board: AdminDataRemovalBoard }>('/api/admin/subscriptions/data-removal')
const board = computed(() => data.value?.board ?? null)

// The days are counted by dates in UTC, so the dates are shown in UTC too.
const day = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString('en', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }) : '–')
const inDays = (n: number) => (n === 1 ? 'in 1 day' : `in ${n} days`)
const accounts = (n: number) => (n === 1 ? '1 account' : `${n} accounts`)
/** What an account that comes due still waits for, under its date. */
const waitsFor = (r: AdminDataRemovalRow, warningDays: number) =>
  r.warn ? `at the earliest: ${warningDays} days after the warning email` : inDays(r.daysLeft)
/** Under "not yet": when the warning email goes out. */
const warningNote = (r: AdminDataRemovalRow, on: boolean, warningDays: number) =>
  !r.warn ? `goes out ${warningDays} days before` : on ? 'goes out with the next run of the job' : 'would go out now: not sent while switched off'

const LEVELS: Record<AdminDataRemovalBoard['level'], string> = {
  work: 'Websites, reports, articles with their pictures, content readings, Brand DNA and keywords, brands, social posts, every connection with its keys, and the team. The login stays, so the person can sign in and start again. The plan, the billing history and everything the books need stay.',
  all: 'Everything the account made, and what says who the person is: the name, the email address and password of the login, the business name, the account picture. The plan, the billing history and everything the books need stay, tied to a login that names nobody.'
}
const HELD: Record<string, { label: string; says: string }> = {
  'no-end-date': { label: 'No end date', says: 'The plan says ended, but the billing history does not say when. Nothing is guessed.' },
  'suspended': { label: 'Suspended', says: 'Staff locked this account. Its data may be needed for a dispute.' },
  'early-cost': { label: 'Early AI cost', says: 'Some of its scans or articles are older than the cost records. Removing them would lower the AI cost of a past month on the Overview.' }
}
const ALONE: Record<string, string> = {
  'no-login': 'the login could not be read',
  'staff': 'a staff member\'s own account',
  'unlimited': 'a testing account without limits',
  'member': 'a member of another account\'s team',
  'test': 'a test account that never paid through Stripe',
  'no-plan': 'never had a plan or a trial',
  'running': 'the plan runs',
  'not-ended': 'nobody ended the plan'
}
</script>

<template>
  <div>
    <AdminPageHeader title="Data removal" description="The Cancellation Policy: “Your account data and reports are kept for 90 days in case you come back, then deleted.” This page lists whose data is due. It is a list to read: nothing here removes anything." />

    <AdminSubscriptionTabs />

    <p v-if="error" role="alert" class="mb-4 rounded-xl bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-700">{{ apiErrorMessage(error) }}</p>
    <p v-else-if="!board" class="text-sm text-muted-foreground">{{ state === 'pending' ? 'Loading…' : '' }}</p>

    <template v-if="board">
      <p v-if="!board.on" class="mb-4 rounded-xl bg-amber-50 px-3.5 py-2.5 text-sm font-semibold text-amber-900">
        Data removal is switched off. Nothing is removed, whatever this page lists. It is switched on in the code, by the owner, after reading this list. No warning email goes out either.
      </p>
      <p v-else role="alert" class="mb-4 rounded-xl bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-700">
        Data removal is switched on. The accounts listed as due are removed by the next run of the job, and that cannot be undone. The same run emails the owners whose warning is due.
      </p>
      <p v-if="board.cut" role="alert" class="mb-4 rounded-xl bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-700">
        There are more ended accounts than this page reads in one go ({{ board.ended.toLocaleString('en') }}). The lists below are not complete.
      </p>

      <DashCard title="What would be removed" :subtitle="`An account is due ${board.keptDays} days after its plan or trial ended, counted by dates (UTC). Coming back starts the count again.`">
        <p class="text-sm"><b>{{ board.level === 'work' ? 'The account’s work.' : 'The account’s work and the person.' }}</b> {{ LEVELS[board.level] }}</p>
        <p class="mt-3 text-sm">
          <b>An email goes out {{ board.warningDays }} days before.</b> It tells the owner of the account on which day the data is deleted, what is deleted, and how to keep everything: start a plan before that day. Nothing is removed without it: an account whose email has not gone out, or went out fewer than {{ board.warningDays }} days ago, is not due, however long ago its plan ended. The emails are sent by the same job as the removal, so none goes out while data removal is switched off. Accounts that are held or left alone are never emailed.
        </p>
        <p class="mt-3 text-sm text-muted-foreground">
          <b class="text-foreground">{{ board.ended.toLocaleString('en') }}</b> {{ board.ended === 1 ? 'account has' : 'accounts have' }} a plan that ended:
          <b class="text-foreground">{{ board.due.length }}</b> due today,
          <b class="text-foreground">{{ board.soon.length }}</b> due within {{ board.aheadDays }} days,
          <b class="text-foreground">{{ board.held.length }}</b> held for a person to decide,
          <b class="text-foreground">{{ board.waiting.toLocaleString('en') }}</b> ended too recently to be listed,
          <b class="text-foreground">{{ board.removed.toLocaleString('en') }}</b> already removed.
        </p>
        <p v-if="board.leftAlone.length" class="mt-2 text-sm text-muted-foreground">
          Never removed, whatever the dates say: <template v-for="(a, i) in board.leftAlone" :key="a.reason">{{ i ? ', ' : '' }}{{ accounts(a.accounts) }} ({{ ALONE[a.reason] ?? a.reason }})</template>.
        </p>
        <p class="mt-2 text-sm text-muted-foreground">
          <b class="text-foreground">{{ board.neverHadPlan.toLocaleString('en') }}</b> {{ board.neverHadPlan === 1 ? 'account' : 'accounts' }} signed up and never had a plan or a trial. The policy is about cancelling, so these are left alone.
        </p>
      </DashCard>

      <h2 class="mb-3 mt-8 text-lg font-extrabold">Due today</h2>
      <AdminTable :loading="false" :empty="!board.due.length" :error="null" empty-text="No account is due today.">
        <template #head>
          <tr><th>Account</th><th>Plan ended</th><th>Warning email</th><th>Due since</th><th class="num">Websites</th><th class="num">Reports</th><th class="num">Articles</th><th class="num">Pictures</th><th class="num">Connections</th><th class="num">Team</th></tr>
        </template>
        <tr v-for="r in board.due" :key="r.accountId">
          <td class="max-w-56"><NuxtLink :to="`/admin/customers/${r.accountId}`" class="block truncate font-bold hover:text-primary">{{ r.email || r.accountId }}</NuxtLink></td>
          <td class="whitespace-nowrap">{{ day(r.endedAt) }}</td>
          <td class="whitespace-nowrap">{{ day(r.warnedAt) }}</td>
          <td class="whitespace-nowrap">{{ day(r.removeOn) }}</td>
          <td class="num">{{ r.counts.websites }}</td>
          <td class="num">{{ r.counts.reports }}</td>
          <td class="num">{{ r.counts.articles }}</td>
          <td class="num">{{ r.counts.files }}</td>
          <td class="num">{{ r.counts.connections }}</td>
          <td class="num">{{ r.counts.people }}</td>
        </tr>
      </AdminTable>

      <h2 class="mb-1 mt-8 text-lg font-extrabold">Due in the next {{ board.aheadDays }} days</h2>
      <p class="mb-3 text-sm text-muted-foreground">With the day the data may really go: {{ board.keptDays }} days after the plan ended, and never sooner than {{ board.warningDays }} days after the warning email. An account whose {{ board.keptDays }} days are over and whose email has not gone out yet, or went out fewer than {{ board.warningDays }} days ago, is listed here too.</p>
      <AdminTable :loading="false" :empty="!board.soon.length" :error="null" :empty-text="`No account comes due in the next ${board.aheadDays} days.`">
        <template #head>
          <tr><th>Account</th><th>Plan ended</th><th>Warning email</th><th>Due on</th><th class="num">Websites</th><th class="num">Reports</th><th class="num">Articles</th><th class="num">Pictures</th><th class="num">Connections</th><th class="num">Team</th></tr>
        </template>
        <tr v-for="r in board.soon" :key="r.accountId">
          <td class="max-w-56"><NuxtLink :to="`/admin/customers/${r.accountId}`" class="block truncate font-bold hover:text-primary">{{ r.email || r.accountId }}</NuxtLink></td>
          <td class="whitespace-nowrap">{{ day(r.endedAt) }}</td>
          <td class="whitespace-nowrap">
            <template v-if="r.warnedAt">{{ day(r.warnedAt) }}</template>
            <template v-else>not yet<span class="block text-xs text-muted-foreground">{{ warningNote(r, board.on, board.warningDays) }}</span></template>
          </td>
          <td class="whitespace-nowrap">{{ day(r.removeOn) }}<span class="block text-xs text-muted-foreground">{{ waitsFor(r, board.warningDays) }}</span></td>
          <td class="num">{{ r.counts.websites }}</td>
          <td class="num">{{ r.counts.reports }}</td>
          <td class="num">{{ r.counts.articles }}</td>
          <td class="num">{{ r.counts.files }}</td>
          <td class="num">{{ r.counts.connections }}</td>
          <td class="num">{{ r.counts.people }}</td>
        </tr>
      </AdminTable>

      <template v-if="board.held.length">
        <h2 class="mb-1 mt-8 text-lg font-extrabold">Held for a person to decide</h2>
        <p class="mb-3 text-sm text-muted-foreground">The dates say due, but these are never removed by the job until somebody decides.</p>
        <AdminTable :loading="false" :empty="false" :error="null" empty-text="">
          <template #head>
            <tr><th>Account</th><th>Plan ended</th><th>Why it is held</th></tr>
          </template>
          <tr v-for="h in board.held" :key="h.accountId">
            <td class="max-w-56"><NuxtLink :to="`/admin/customers/${h.accountId}`" class="block truncate font-bold hover:text-primary">{{ h.email || h.accountId }}</NuxtLink></td>
            <td class="whitespace-nowrap">{{ day(h.endedAt) }}</td>
            <td>
              <AdminBadge tone="bg-amber-100 text-amber-800">{{ HELD[h.reason]?.label ?? h.reason }}</AdminBadge>
              <span class="mt-0.5 block text-xs text-muted-foreground">{{ HELD[h.reason]?.says }}<template v-if="h.reason === 'early-cost'"> Here: {{ adminCost(h.earlyCostUsd) }}.</template></span>
            </td>
          </tr>
        </AdminTable>
      </template>
    </template>
  </div>
</template>
