<script setup lang="ts">
definePageMeta({ layout: 'app', middleware: 'auth' })
useSeoMeta({ title: tx('Settings — PostingExpress.ai'), robots: 'noindex' })

const auth = useAuth()
// The languages the dashboard can be read in. "Your profile" offers them once there is more than one.
const { choices: uiLanguageChoices } = useUiLanguage()
const { account, sites } = auth
const { can, isOwner, member } = useCan()

const notice = ref('')
const error = ref('')
const busy = ref('')
// Which button the message answers. The page is long, so these three boxes show it under their own button; the
// message of any other button is shown at the top.
const answered = ref('')
const CARDS_WITH_ANSWER = ['name', 'prefs', 'password']
const answerOnTop = computed(() => !CARDS_WITH_ANSWER.includes(answered.value))
/** Something typed in a box is not right: nothing was sent. */
function refuse(key: string, message: string) {
  answered.value = key
  notice.value = ''
  error.value = message
}
async function run(key: string, fn: () => Promise<unknown>, done: string) {
  busy.value = key
  answered.value = key
  error.value = ''
  notice.value = ''
  try {
    await fn()
    notice.value = done
    return true
  } catch (err) {
    error.value = apiErrorMessage(err)
    return false
  } finally {
    busy.value = ''
  }
}

const roleLabel = computed(() => tx(ROLES[member.value?.role ?? 'viewer'].label))
const languageHint = computed(() => !SEO_FEATURES_LIVE ? tx('The dashboard and the emails we send you use this language.') : tx('The dashboard and the emails we send you use this language. New scan reports are written in the language of the account owner. The language your articles are written in is set under "Business & preferences".'))

// ---------- Profile ----------
const name = ref(account.value?.name ?? '')
const saveName = () => {
  const parsed = updateAccountSchema.safeParse({ name: name.value })
  if (!parsed.success) return refuse('name', tx(parsed.error.issues[0]!.message))
  return run('name', async () => { await $fetch('/api/account', { method: 'PATCH', body: parsed.data }); await auth.refresh() }, tx('Your name was saved.'))
}
const myPermissions = computed(() => PERMISSION_ITEMS.filter(i => can(i.id)))

// ---------- Email reports ----------
// The person's own switches for the daily, weekly and monthly report (see shared/utils/progressReport.ts). They
// belong to their seat: each team member has their own, whatever their role. Loaded with the page's other requests
// (see `await Promise.all` under Preferences). A link in every report opens the page here (#reports).
const reportsLoad = useFetch<ReportSwitches>('/api/account/reports', { immediate: SEO_FEATURES_LIVE, default: () => ({ ...ALL_REPORTS }) })
const { data: reports } = reportsLoad
const reportChoices: { id: ReportKind; label: string; about: string }[] = [
  { id: 'daily', label: phrase('Daily report'), about: phrase('Every morning at 8:00: the article work of the last 24 hours. Only sent when something was done.') },
  { id: 'weekly', label: phrase('Weekly report'), about: phrase('Every Monday at 8:00: the article work of the last 7 days. That morning it is sent instead of the daily report.') },
  { id: 'monthly', label: phrase('Monthly report'), about: phrase('Once a month, after Autopilot has checked each website again: the result and what to fix.') }
]
const setReport = (kind: ReportKind, on: boolean) => run('report-' + kind, async () => {
  reports.value = await $fetch<ReportSwitches>('/api/account/reports', { method: 'PATCH', body: { ...reports.value, [kind]: on } })
}, on ? tx('You will get this report by email.') : tx('You will no longer get this report by email.'))

// ---------- Websites ----------
// Adding a website opens the same box as everywhere else (layouts/app.vue), which also asks where the business is.
const addSiteOpen = useState('addSiteOpen', () => false)
const siteLeft = computed(() => (account.value?.siteLimit ?? 0) - sites.value.length)
const setSite = (s: Site, patch: { autopilot?: boolean, autoPublish?: boolean }) => run('site-' + s.id, () => auth.updateSite(s.id, patch),
  patch.autopilot !== undefined
    ? (patch.autopilot ? tx('Autopilot is on for {domain}.', { domain: s.domain }) : tx('Autopilot is paused for {domain}.', { domain: s.domain }))
    // This page does not know whether the website's blog is connected, so the sentence names the condition.
    : patch.autoPublish ? tx('Articles for {domain} now publish by themselves on their date, as long as a blog is connected.', { domain: s.domain }) : tx('Articles for {domain} now wait for your approval.', { domain: s.domain }))
// The scan routine: how often Autopilot starts a quick refresh for a website by itself (see
// shared/utils/scanRoutine.ts). The server says whether it can be chosen here (`scanRoutineOpen`), and only an
// account that holds SEO & GEO Scan has it.
const scanSize = computed(() => account.value?.modules.scan ?? null)
const routineOpen = computed(() => SEO_FEATURES_LIVE && !!auth.me.value?.scanRoutineOpen && !!scanSize.value)
const planPaid = computed(() => !!account.value && isPaidPlan(account.value.status, account.value.access))
/** The line under the box: what a run costs the customer, and, for a routine that is on, what still keeps it from running. */
function routineHint(s: Site) {
  const cost = tx('Each run uses 1 of the {limit} quick refreshes your plan has every 30 days.', { limit: scanSize.value ? SCAN_QUOTAS[scanSize.value].lite : 0 })
  if (s.scanRoutine === 'off') return cost
  if (!s.autopilot) return cost + ' ' + tx('It only runs while Autopilot is on for this website.')
  return planPaid.value ? cost : cost + ' ' + tx('It starts when your paid plan starts.')
}
// How many of its quick refreshes the account has used (a count of its own scans: free). Asked only where the routine
// can be chosen. A routine that is on and running starts nothing while they are used up, and the website's row says so.
const scanUsageLoad = useFetch<ScanUsage>('/api/scans/usage', { immediate: routineOpen.value })
const refreshesUsedUp = computed(() => {
  const lite = scanUsageLoad.data.value?.lite
  return !!lite && lite.used >= lite.limit
})
const routineWaits = (s: Site) => s.scanRoutine !== 'off' && s.autopilot && planPaid.value && refreshesUsedUp.value
async function setRoutine(s: Site, box: HTMLSelectElement) {
  const routine = cleanScanRoutine(box.value)
  const days = SCAN_ROUTINES[routine].days
  const saved = await run('routine-' + s.id, () => auth.setSiteRoutine(s.id, routine),
    !days
      ? tx('The scan routine is off for {domain}.', { domain: s.domain })
      // Switching it on starts the count from today: the first quick refresh comes one interval later.
      : s.scanRoutine === 'off' ? tx('The scan routine is on for {domain}. The first quick refresh starts in {days} days.', { domain: s.domain, days }) : tx('The scan routine for {domain} was changed.', { domain: s.domain }))
  // Nothing was saved: the box goes back to what is saved.
  if (!saved) box.value = s.scanRoutine
}
const removeSite = (id: string, domain: string) => {
  // Removing a website deletes everything saved for it except its scan reports (the database removes them with the
  // website), and it cannot be undone, so the question says so. Nothing is taken off the customer's own blog.
  if (!confirm(tx('Remove {domain}? Its articles, blog connection, Brand DNA and social posts are deleted from your account for good. Articles already on your blog and its scan reports stay.', { domain }))) return
  return run('rm-' + id, async () => { await $fetch(`/api/sites/${id}`, { method: 'DELETE' }); await auth.refresh() }, tx('{domain} was removed.', { domain }))
}

// Google, the blog and the other channels are connected on the Integrations page (pages/app/apps.vue), not here.

// ---------- Preferences ----------
// The page's requests start at the same time and are waited for once (see `await Promise.all` below).
const savedLoad = useFetch<AccountSettings>('/api/settings', {
  default: () => ({
    businessName: '', industry: '', country: '', language: 'en', timezone: 'UTC', brandVoice: '', autopilotDefault: true,
    reportRecipients: [], notifications: { scanDone: true, rankingDrops: true, newReviews: true, paymentAlerts: true }
  })
})
const { data: saved } = savedLoad
// The activity list (shown at the bottom of the page) is asked for here, so all the requests travel together.
const activityLoad = useFetch<ActivityItem[]>('/api/settings/activity', { default: () => [], immediate: can('activity.view') })
const { data: activity } = activityLoad
await Promise.all([savedLoad, activityLoad, reportsLoad])
// The form starts from what is saved, so it is filled only after the answer is in.
const prefs = reactive<AccountSettings>(JSON.parse(JSON.stringify(saved.value)) as AccountSettings)
prefs.language = articleLanguageCode(prefs.language)
const recipients = ref(prefs.reportRecipients.join(', '))
// The time zones this browser knows, and the saved one even when this browser does not list it (an older name of
// the same place, say), so opening the page never changes it.
const timezones = computed(() => {
  let known: string[] = []
  try { known = Intl.supportedValuesOf('timeZone').filter(t => t !== 'UTC') } catch { /* An old browser: UTC and the saved one. */ }
  return ['UTC', ...(prefs.timezone !== 'UTC' && !known.includes(prefs.timezone) ? [prefs.timezone] : []), ...known]
})
// The first time the owner opens the dashboard, the time zone of their browser is saved for the account (see
// layouts/app.vue). When that happens while this page is open, the box shows it too, so "Save preferences" does
// not put UTC back.
const timeZoneFilled = useState<string | null>('timeZoneFilled', () => null)
watch(timeZoneFilled, (zone) => {
  if (zone && prefs.timezone === 'UTC') prefs.timezone = zone
}, { immediate: true })
const canEditPrefs = computed(() => can('settings.edit'))
// `prefs.notifications` has no boxes on the page: no such emails are sent yet. The saved values still travel with
// the form unchanged, because the server expects them.
function savePrefs() {
  const list = recipients.value.split(/[\s,;]+/).filter(Boolean)
  const parsed = settingsSchema.safeParse({ ...prefs, reportRecipients: list })
  if (!parsed.success) return refuse('prefs', tx(parsed.error.issues[0]!.message))
  return run('prefs', async () => {
    const updated = await $fetch<AccountSettings>('/api/settings', { method: 'PATCH', body: parsed.data })
    Object.assign(prefs, updated, { language: articleLanguageCode(updated.language) })
  }, tx('Your preferences were saved.'))
}

// ---------- Security ----------
const currentPassword = ref('')
const newPassword = ref('')
const confirmPassword = ref('')
const showPassword = ref(false)
// People who only log in with Google, Facebook, LINE... have no password yet, so there is no current one to ask for.
const hasPassword = computed(() => auth.me.value?.hasPassword ?? true)
async function changePassword() {
  if (hasPassword.value && !currentPassword.value) return refuse('password', tx('Please enter your current password.'))
  const parsed = changePasswordSchema.safeParse({ password: newPassword.value, current: hasPassword.value ? currentPassword.value : undefined })
  if (!parsed.success) return refuse('password', tx(parsed.error.issues[0]!.message))
  if (newPassword.value !== confirmPassword.value) return refuse('password', tx("The two passwords don't match. Please type the same password twice."))
  if (await run('password', () => $fetch('/api/account/password', { method: 'POST', body: parsed.data }), tx('Your password was changed.'))) {
    currentPassword.value = ''
    newPassword.value = ''
    confirmPassword.value = ''
    if (auth.me.value) auth.me.value.hasPassword = true
  }
}
async function signOutEverywhere() {
  if (!confirm(tx('Sign out of every device, including this one?'))) return
  await $fetch('/api/account/signout-all', { method: 'POST' }).catch(() => {})
  auth.me.value = null
  await navigateTo('/login')
}

// ---------- Activity (loaded above, together with the preferences) ----------
const fmtWhen = (d: string) => new Date(d).toLocaleString(uiTag(), { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })
</script>

<template>
  <div v-if="account && member">
    <DashPageHeader hub="settings" :description="SEO_FEATURES_LIVE ? tx('Manage your profile, team, websites and preferences. Your plan and payment are in Plan & billing.') : tx('Manage your profile, team and preferences. Your plan and payment are in Plan & billing.')" />

    <p v-if="notice && answerOnTop" role="status" class="mb-4 rounded-xl bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-800">{{ notice }}</p>
    <p v-if="error && answerOnTop" role="alert" class="mb-4 rounded-xl bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-600">{{ error }}</p>

    <div class="space-y-6">
      <!-- Profile -->
      <DashCard id="profile" :title="tx('Your profile')" :subtitle="tx('How you appear to your team.')">
        <form class="flex max-w-md flex-wrap items-end gap-3" novalidate @submit.prevent="saveName">
          <label class="min-w-48 flex-1">
            <span class="text-xs font-bold text-muted-foreground">{{ tx('Your name') }}</span>
            <input v-model="name" type="text" autocomplete="name" class="mt-1.5 h-11 w-full rounded-xl border border-border bg-cream/50 px-3.5 text-sm outline-none focus:border-primary" />
          </label>
          <button type="submit" :disabled="!!busy" class="inline-flex h-11 items-center gap-2 rounded-full bg-primary px-5 text-sm font-bold text-white disabled:opacity-60">
            <span v-if="busy === 'name'" class="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />{{ tx('Save') }}
          </button>
        </form>
        <DashCardAnswer v-if="answered === 'name'" :notice="notice" :error="error" />
        <!-- The language this person reads the website and their emails in. Each team member picks their own for the
             dashboard. New scan reports are written in the account owner's language (one company language). -->
        <label v-if="uiLanguageChoices.length > 1" class="mt-4 block max-w-md">
          <span class="text-xs font-bold text-muted-foreground">{{ tx('Language of the website') }}</span>
          <UiLanguageSelect class="mt-1.5 block h-11 w-full" />
          <span class="mt-1.5 block text-xs text-muted-foreground">{{ languageHint }}</span>
        </label>
        <!-- The reports this person gets by email. Theirs alone: each team member has their own switches. -->
        <div v-if="SEO_FEATURES_LIVE" id="reports" class="mt-5 max-w-md scroll-mt-24">
          <p class="text-xs font-bold text-muted-foreground">{{ tx('Email reports') }}</p>
          <ul class="mt-1.5 divide-y divide-border rounded-xl border border-border">
            <li v-for="r in reportChoices" :key="r.id" class="flex items-center justify-between gap-4 px-3.5 py-3">
              <span class="min-w-0">
                <span class="block text-sm font-bold">{{ tx(r.label) }}</span>
                <span class="mt-0.5 block text-xs text-muted-foreground">{{ tx(r.about) }}</span>
              </span>
              <button type="button" role="switch" :aria-checked="reports[r.id]" :disabled="!!busy" class="relative h-6 w-11 shrink-0 rounded-full transition disabled:opacity-60" :class="reports[r.id] ? 'bg-primary' : 'bg-zinc-300'" :aria-label="tx(r.label)" @click="setReport(r.id, !reports[r.id])">
                <span class="absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all" :class="reports[r.id] ? 'left-[22px]' : 'left-0.5'" />
              </button>
            </li>
          </ul>
          <span class="mt-1.5 block text-xs text-muted-foreground">{{ tx('These switches are yours alone: each person on the team has their own. The reports arrive at 8:00 in the time zone of this account ({zone}).', { zone: prefs.timezone }) }}</span>
        </div>
        <p class="mt-3 text-sm text-muted-foreground">{{ account.email }} · <span class="rounded-full bg-secondary px-2 py-0.5 text-xs font-bold text-primary">{{ roleLabel }}</span></p>
        <details v-if="!isOwner" class="mt-3 text-sm">
          <summary class="cursor-pointer font-bold text-primary">{{ tx('What I can do ({count})', { count: myPermissions.length }) }}</summary>
          <ul class="mt-2 list-disc space-y-1 pl-5 text-muted-foreground">
            <li v-for="p in myPermissions" :key="p.id">{{ tx(p.label) }}</li>
            <li v-if="!myPermissions.length">{{ SEO_FEATURES_LIVE ? tx('You can view the dashboard and reports. Ask the account owner if you need more.') : tx('You can look at everything. Ask the account owner if you need more.') }}</li>
          </ul>
        </details>
      </DashCard>

      <!-- Team -->
      <DashCard id="team" :title="tx('Team & seats')" :subtitle="tx('Share this account. The super admin decides what each person can do.')">
        <SettingsTeamPanel v-if="isOwner" />
        <div v-else class="flex items-start gap-3 rounded-2xl bg-muted/50 p-4 text-sm">
          <AppIcon name="lock" class="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
          <p>{{ tx('Only the super admin can invite people and change what they can do. This account uses {used} of {limit} seats.', { used: auth.me.value?.seatsUsed ?? '', limit: account.seatLimit }) }}</p>
        </div>
      </DashCard>

      <!-- Websites -->
      <DashCard v-if="SEO_FEATURES_LIVE" id="websites" :title="tx('Websites')" :subtitle="tx('{count} of {limit} websites on your {plan} plan.', { count: sites.length, limit: account.siteLimit, plan: account.planName })">
        <ul class="divide-y divide-border">
          <li v-for="s in sites" :key="s.id" class="flex flex-wrap items-center justify-between gap-3 py-2.5">
            <span class="flex min-w-0 flex-1 items-center gap-2.5 text-sm font-semibold">
              <span class="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-emerald-500 text-sm font-extrabold uppercase text-white">{{ s.domain.slice(0, 1) }}</span>
              <span class="truncate">{{ s.domain }}</span>
            </span>
            <label class="flex items-center gap-2 text-xs font-bold" :class="s.autopilot ? 'text-emerald-700' : 'text-muted-foreground'">
              <input type="checkbox" class="h-4 w-4 rounded accent-emerald-600" :checked="s.autopilot" :disabled="!can('autopilot.toggle') || !!busy" @change="setSite(s, { autopilot: ($event.target as HTMLInputElement).checked })">
              {{ tx('Autopilot') }}
            </label>
            <!-- The scan routine, beside the Autopilot switch it belongs to. Just released, so it carries "Beta". -->
            <div v-if="routineOpen" class="flex max-w-72 flex-col gap-1">
              <label class="flex items-center gap-2 text-xs font-bold text-muted-foreground">
                {{ tx('Scan routine') }}
                <span class="rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-700">{{ tx('Beta') }}</span>
                <select class="h-8 rounded-full border border-border bg-white px-2.5 text-xs font-bold text-foreground outline-none focus:border-primary disabled:opacity-60" :value="s.scanRoutine" :disabled="!can('autopilot.toggle') || !!busy" @change="setRoutine(s, $event.target as HTMLSelectElement)">
                  <!-- `selected` is for the page as the server sends it (see "New articles" below). -->
                  <option v-for="r in SCAN_ROUTINE_CHOICES" :key="r.id" :value="r.id" :selected="s.scanRoutine === r.id">{{ tx(r.label) }}</option>
                </select>
              </label>
              <span class="text-[11px] leading-snug text-muted-foreground">{{ routineHint(s) }}</span>
              <!-- A heads-up, not a failure: amber (see .cursor/rules/red-notices.mdc). A quick refresh is free again
                   30 days after it ran (QUOTA_WINDOW_DAYS), not on the first of the month. -->
              <span v-if="routineWaits(s)" class="text-[11px] font-semibold leading-snug text-amber-700">{{ tx('Your quick refreshes are used up. The routine waits and starts again when a quick refresh is free: each one is free again {days} days after it ran.', { days: QUOTA_WINDOW_DAYS }) }}</span>
            </div>
            <label class="flex items-center gap-2 text-xs font-bold text-muted-foreground">
              {{ tx('New articles') }}
              <select class="h-8 rounded-full border border-border bg-white px-2.5 text-xs font-bold text-foreground outline-none focus:border-primary disabled:opacity-60" :value="s.autoPublish ? 'auto' : 'approve'" :disabled="!can('autopilot.toggle') || !!busy" @change="setSite(s, { autoPublish: ($event.target as HTMLSelectElement).value === 'auto' })">
                <!-- `selected` is for the page as the server sends it: a box only follows `value` once the browser has taken over. -->
                <option value="approve" :selected="!s.autoPublish">{{ tx('wait for my approval') }}</option>
                <option value="auto" :selected="s.autoPublish">{{ tx('publish on their date') }}</option>
              </select>
            </label>
            <button v-if="can('sites.remove')" type="button" :disabled="!!busy" class="inline-flex h-8 items-center rounded-full px-3 text-xs font-bold text-rose-600 hover:bg-rose-50 disabled:opacity-60" @click="removeSite(s.id, s.domain)">{{ tx('Remove') }}</button>
          </li>
          <li v-if="!sites.length" class="py-2.5 text-sm text-muted-foreground">{{ tx('No websites yet.') }}</li>
        </ul>
        <button v-if="can('sites.add')" type="button" :disabled="!!busy || siteLeft <= 0" class="mt-4 inline-flex h-11 items-center gap-1.5 rounded-full bg-primary px-5 text-sm font-bold text-white disabled:opacity-50" @click="addSiteOpen = true"><AppIcon name="plus" class="h-4 w-4" />{{ tx('Add website') }}</button>
        <TextParts v-if="can('sites.add') && siteLeft <= 0" tag="p" class="mt-2 text-xs text-amber-800" :text="tx('All websites on your plan are in use. {link} to add more.')"><template #link><NuxtLink to="/app/billing" class="font-bold underline">{{ tx('Change plan') }}</NuxtLink></template></TextParts>
        <p v-if="!can('sites.add') && !can('sites.remove')" class="mt-3 text-xs text-muted-foreground">{{ tx('You can look at these websites. Ask the account owner if you need to add or remove one.') }}</p>
      </DashCard>

      <!-- Preferences -->
      <DashCard id="preferences" :title="tx('Business & preferences')" :subtitle="SEO_FEATURES_LIVE ? tx('Used for your reports and content.') : tx('About your business as a whole. Each brand has its own page under Brands.')">
        <form novalidate @submit.prevent="savePrefs">
          <fieldset :disabled="!canEditPrefs" class="space-y-5 disabled:opacity-70">
            <div class="grid gap-3 sm:grid-cols-2">
              <label class="block"><span class="text-xs font-bold text-muted-foreground">{{ tx('Business name') }}</span>
                <input v-model="prefs.businessName" type="text" class="mt-1.5 h-11 w-full rounded-xl border border-border bg-cream/50 px-3.5 text-sm outline-none focus:border-primary" /></label>
              <label class="block"><span class="text-xs font-bold text-muted-foreground">{{ tx('Industry') }}</span>
                <input v-model="prefs.industry" type="text" :placeholder="tx('e.g. Florist')" class="mt-1.5 h-11 w-full rounded-xl border border-border bg-cream/50 px-3.5 text-sm outline-none focus:border-primary" /></label>
              <label class="block"><span class="text-xs font-bold text-muted-foreground">{{ tx('Country your business serves') }}</span>
                <CountrySelect v-model="prefs.country" class="mt-1.5" :label="tx('Country your business serves')" /></label>
              <label v-if="SEO_FEATURES_LIVE" class="block"><span class="text-xs font-bold text-muted-foreground">{{ tx('Language for new content') }}</span>
                <select v-model="prefs.language" class="mt-1.5 h-11 w-full rounded-xl border border-border bg-cream/50 px-3 text-sm outline-none focus:border-primary">
                  <option v-for="l in languages" :key="l.code" :value="l.code">{{ l.native }}<template v-if="tx(l.english) !== l.native"> ({{ tx(l.english) }})</template></option>
                </select></label>
              <label class="block"><span class="text-xs font-bold text-muted-foreground">{{ tx('Time zone') }}</span>
                <select v-model="prefs.timezone" class="mt-1.5 h-11 w-full rounded-xl border border-border bg-cream/50 px-3 text-sm outline-none focus:border-primary">
                  <option v-for="t in timezones" :key="t" :value="t">{{ t }}</option>
                </select></label>
              <label v-if="SEO_FEATURES_LIVE" class="block"><span class="text-xs font-bold text-muted-foreground">{{ tx('Send reports to (comma separated)') }}</span>
                <input v-model="recipients" type="text" placeholder="you@example.com, boss@example.com" class="mt-1.5 h-11 w-full rounded-xl border border-border bg-cream/50 px-3.5 text-sm outline-none focus:border-primary" /></label>
            </div>
            <!-- The voice belongs to each brand now (Brands → Voice). -->
            <label v-if="SEO_FEATURES_LIVE" class="block"><span class="text-xs font-bold text-muted-foreground">{{ tx('Brand voice for AI writing') }}</span>
              <textarea v-model="prefs.brandVoice" rows="3" maxlength="600" :placeholder="tx('Friendly and simple. Never use the word cheap.')" class="mt-1.5 w-full rounded-xl border border-border bg-cream/50 px-3.5 py-2.5 text-sm outline-none focus:border-primary" /></label>

            <div v-if="SEO_FEATURES_LIVE" class="max-w-xl">
              <p class="text-sm font-extrabold">{{ tx('Autopilot') }}</p>
              <label class="mt-2.5 flex cursor-pointer items-center gap-2.5 text-sm"><input v-model="prefs.autopilotDefault" type="checkbox" class="h-4 w-4 rounded accent-[#6c47ff]" />{{ tx('Start Autopilot on for new websites') }}</label>
              <p class="mt-2.5 text-xs text-muted-foreground">{{ tx('Articles for a new website wait for your approval before they are published.') }}</p>
              <TextParts tag="p" class="mt-2 text-xs text-muted-foreground" :text="tx('Change each website\'s choice in {link}. Autopilot checks each website again once a month, emails you the result, and fills your article calendar.')"><template #link><a href="#websites" class="font-bold underline">{{ tx('Websites') }}</a></template></TextParts>
            </div>
          </fieldset>
          <div class="mt-5 flex items-center gap-3">
            <button type="submit" :disabled="!!busy || !canEditPrefs" class="inline-flex h-11 items-center gap-2 rounded-full bg-primary px-6 text-sm font-bold text-white disabled:opacity-50">
              <span v-if="busy === 'prefs'" class="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />{{ tx('Save preferences') }}
            </button>
            <span v-if="!canEditPrefs" class="text-xs text-muted-foreground">{{ tx('Ask the account owner if these need to change.') }}</span>
          </div>
        </form>
        <DashCardAnswer v-if="answered === 'prefs'" :notice="notice" :error="error" />
      </DashCard>

      <!-- Security -->
      <DashCard id="security" :title="tx('Security')" :subtitle="tx('Your own login.')">
        <form class="flex max-w-md flex-wrap items-end gap-3" novalidate @submit.prevent="changePassword">
          <label v-if="hasPassword" class="w-full">
            <span class="text-xs font-bold text-muted-foreground">{{ tx('Current password') }}</span>
            <div class="mt-1.5 flex h-11 items-center gap-2 rounded-xl border border-border bg-cream/50 px-3.5 focus-within:border-primary">
              <input v-model="currentPassword" :type="showPassword ? 'text' : 'password'" autocomplete="current-password" class="h-full w-full bg-transparent text-sm outline-none" />
            </div>
            <span class="mt-1.5 block text-xs text-muted-foreground">{{ tx('Forgot it? Log out, then use "Forgot password?" on the login page.') }}</span>
          </label>
          <label class="min-w-48 flex-1">
            <span class="text-xs font-bold text-muted-foreground">{{ tx('New password') }}</span>
            <div class="mt-1.5 flex h-11 items-center gap-2 rounded-xl border border-border bg-cream/50 px-3.5 focus-within:border-primary">
              <input v-model="newPassword" :type="showPassword ? 'text' : 'password'" autocomplete="new-password" :placeholder="tx('8+ characters, letters and numbers')" class="h-full w-full bg-transparent text-sm outline-none" />
              <button type="button" class="shrink-0 text-muted-foreground hover:text-foreground" :aria-label="showPassword ? tx('Hide password') : tx('Show password')" @click="showPassword = !showPassword"><AppIcon :name="showPassword ? 'eyeOff' : 'eye'" class="h-4 w-4" /></button>
            </div>
            <span class="mt-1.5 block text-xs text-muted-foreground">{{ tx('At least 8 characters, with at least one letter and one number.') }}</span>
          </label>
          <label class="w-full">
            <span class="text-xs font-bold text-muted-foreground">{{ tx('Confirm new password') }}</span>
            <div class="mt-1.5 flex h-11 items-center gap-2 rounded-xl border border-border bg-cream/50 px-3.5 focus-within:border-primary">
              <input v-model="confirmPassword" :type="showPassword ? 'text' : 'password'" autocomplete="new-password" :placeholder="tx('Type it again')" class="h-full w-full bg-transparent text-sm outline-none" />
            </div>
          </label>
          <button type="submit" :disabled="!!busy" class="inline-flex h-11 items-center gap-2 rounded-full bg-zinc-900 px-5 text-sm font-bold text-white disabled:opacity-60">
            <span v-if="busy === 'password'" class="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />{{ tx('Change password') }}
          </button>
        </form>
        <DashCardAnswer v-if="answered === 'password'" :notice="notice" :error="error" />
        <button type="button" class="mt-4 inline-flex h-10 items-center gap-2 rounded-full border border-border px-4 text-sm font-bold hover:bg-muted" @click="signOutEverywhere"><AppIcon name="logout" class="h-4 w-4" />{{ tx('Sign out of all devices') }}</button>
      </DashCard>

      <!-- Leave a review: the customer's own review of us, shown on the public Reviews page once staff approve it -->
      <ReviewMine />

      <!-- Activity -->
      <DashCard id="activity" :title="tx('Activity')" :subtitle="tx('Who changed what, newest first.')">
        <div v-if="!can('activity.view')" class="flex items-start gap-3 rounded-2xl bg-muted/50 p-4 text-sm">
          <AppIcon name="lock" class="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
          <p>{{ tx('Ask the account owner to let you see the activity log.') }}</p>
        </div>
        <ul v-else-if="activity.length" class="divide-y divide-border text-sm">
          <li v-for="a in activity" :key="a.id" class="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5 py-2.5">
            <span><b class="font-bold">{{ a.actor }}</b> <span class="text-muted-foreground">{{ a.detail || a.action }}</span></span>
            <span class="text-xs text-muted-foreground">{{ fmtWhen(a.createdAt) }}</span>
          </li>
        </ul>
        <p v-else class="text-sm text-muted-foreground">{{ SEO_FEATURES_LIVE ? tx('Nothing yet. Changes to your team, plan, websites and connections will show up here.') : tx('Nothing yet. Changes to your team, plan and brands will show up here.') }}</p>
      </DashCard>
    </div>
  </div>
</template>
