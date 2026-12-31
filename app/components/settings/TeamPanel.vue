<script setup lang="ts">
// Super admin only: seats, invites, roles and permissions.
const auth = useAuth()
const { account } = auth

const { data: team, refresh } = useFetch<TeamState>('/api/team', {
  key: 'team', server: false, lazy: true,
  default: () => ({ seatLimit: account.value?.seatLimit ?? 1, seatsUsed: 1, members: [], plans: [] })
})

const seatsFull = computed(() => !!team.value && team.value.seatsUsed >= team.value.seatLimit)
const fmtDate = (d: string | null) => d ? new Date(d).toLocaleDateString(uiTag(), { day: 'numeric', month: 'short' }) : ''

const notice = ref('')
const error = ref('')
const busy = ref('')
async function run<T>(key: string, fn: () => Promise<T>, done = ''): Promise<T | undefined> {
  busy.value = key
  error.value = ''
  notice.value = ''
  try {
    const result = await fn()
    if (done) notice.value = done
    await refresh()
    await auth.refresh()
    return result
  } catch (err) {
    error.value = apiErrorMessage(err)
  } finally {
    busy.value = ''
  }
}

// ---------- Invite ----------
const inviteOpen = ref(false)
const invite = reactive<{ email: string; role: MemberRoleId; permissions: Permission[] }>({ email: '', role: 'viewer', permissions: [] })
const pickRole = (role: MemberRoleId) => {
  invite.role = role
  if (role !== 'custom') invite.permissions = [...ROLES[role].permissions]
}
const setInvitePerms = (p: Permission[]) => { invite.permissions = p; invite.role = roleFor(p) }
const link = ref<{ email: string; url: string; expires: string | null } | null>(null)
const copied = ref(false)
/** The person just invited and the plans that had no seat left for them: they are invited without those (a heads-up, not a failure). */
const noSeat = ref<{ email: string; plans: ModuleId[] } | null>(null)

async function sendInvite() {
  const parsed = inviteSchema.safeParse(invite)
  if (!parsed.success) { error.value = tx(parsed.error.issues[0]!.message); return }
  noSeat.value = null
  const res = await run('invite', () => $fetch<InviteResult>('/api/team', { method: 'POST', body: parsed.data }))
  if (!res) return
  link.value = { email: res.member.email, url: res.link, expires: res.member.inviteExpiresAt }
  if (res.noSeat.length) noSeat.value = { email: res.member.email, plans: res.noSeat }
  notice.value = tx('Seat saved for {email}. Send them the link below.', { email: res.member.email })
  invite.email = ''
  inviteOpen.value = false
}

async function newLink(m: TeamMember) {
  const res = await run('link-' + m.id, () => $fetch<InviteResult>(`/api/team/${m.id}/link`, { method: 'POST' }))
  if (res) link.value = { email: res.member.email, url: res.link, expires: res.member.inviteExpiresAt }
}

async function copyLink() {
  if (!link.value) return
  await navigator.clipboard?.writeText(link.value.url).catch(() => {})
  copied.value = true
  setTimeout(() => { copied.value = false }, 2000)
}

// ---------- Members ----------
const editing = ref('')
// The permissions nothing uses yet have no tick box (see UNUSED_PERMISSIONS in shared/utils/permissions.ts). The
// draft starts from everything the member has, so the hidden ones stay in it and are saved again as they were.
const draft = ref<Permission[]>([])
const edit = (m: TeamMember) => {
  editing.value = editing.value === m.id ? '' : m.id
  draft.value = [...m.permissions]
}
/** How many of a member's permissions have a tick box: the number on the "Permissions" button. */
const shownCount = (m: TeamMember) => m.permissions.filter(permissionInUse).length
/**
 * What is sent when the ticks are saved: the draft, with its hidden values. When the ticks make up a preset role,
 * that role's hidden permissions are added, so a person made an "Admin" by ticking every box has the same as one
 * given the role in the box above.
 */
const permissionsToSave = (): Permission[] => [...new Set([...draft.value, ...ROLES[roleFor(draft.value)].permissions])]
const savePermissions = (m: TeamMember) =>
  run('perm-' + m.id, () => $fetch(`/api/team/${m.id}`, { method: 'PATCH', body: { permissions: permissionsToSave() } }), tx('Saved what {email} can do.', { email: m.email }))
    .then(() => { editing.value = '' })
const setRole = async (m: TeamMember, role: MemberRoleId) => {
  const res = await run('role-' + m.id, () => $fetch<TeamMember>(`/api/team/${m.id}`, { method: 'PATCH', body: { role, permissions: role === 'custom' ? m.permissions : undefined } }), tx('{email} is now {role}.', { email: m.email, role: tx(ROLES[role].label) }))
  if (res && editing.value === m.id) draft.value = [...res.permissions]
}
const setStatus = (m: TeamMember, status: 'active' | 'disabled') =>
  run('status-' + m.id, () => $fetch(`/api/team/${m.id}`, { method: 'PATCH', body: { status } }), status === 'disabled' ? tx('{email} can no longer log in. Their seat is free.', { email: m.email }) : tx('{email} can log in again.', { email: m.email }))
const remove = (m: TeamMember) => {
  if (!confirm(m.status === 'invited' ? tx('Cancel the invite for {email}?', { email: m.email }) : tx('Remove {email}? Their login will be deleted.', { email: m.email }))) return
  return run('remove-' + m.id, () => $fetch(`/api/team/${m.id}`, { method: 'DELETE' }), tx('{email} was removed.', { email: m.email }))
}

// ---------- Seats per plan ----------
// On an account sold in separate plans each plan has as many seats as its own size, and the owner ticks who uses
// it (the rules: shared/utils/planCover.ts). `team.plans` is empty on a plan sold before them: no tick boxes.
const plans = computed(() => team.value?.plans ?? [])
const planFull = (p: TeamState['plans'][number]) => p.used >= p.limit
/** A box that cannot be ticked: the person is turned off, or every seat of the plan is taken. Unticking is always open. */
const cannotTick = (m: TeamMember, p: TeamState['plans'][number]) => !m.seats[p.module] && (m.status === 'disabled' || planFull(p))
/** Goes up after every try, so a box the server refused is drawn again as it really is. */
const seatDrawn = ref(0)
const setSeat = (m: TeamMember, module: ModuleId, use: boolean) => {
  noSeat.value = null
  return run(`seat-${m.id}-${module}`, () => $fetch(`/api/team/${m.id}`, { method: 'PATCH', body: { use: { [module]: use } } }),
    use ? tx('{email} can now use {plan}.', { email: m.email, plan: MODULES[module].name }) : tx('{email} no longer uses {plan}. That seat is free.', { email: m.email, plan: MODULES[module].name }))
    .finally(() => { seatDrawn.value++ })
}

const statusTone = (s: TeamMember['status']) => s === 'active' ? 'bg-emerald-100 text-emerald-700' : s === 'invited' ? 'bg-amber-100 text-amber-800' : 'bg-zinc-200 text-zinc-600'
const statusText = (s: TeamMember['status']) => s === 'active' ? tx('Active') : s === 'invited' ? tx('Invite sent') : tx('Turned off')
</script>

<template>
  <div>
    <p v-if="notice" class="mb-4 rounded-xl bg-emerald-50 px-3.5 py-2.5 text-sm font-medium text-emerald-800">{{ notice }}</p>
    <p v-if="error" class="mb-4 rounded-xl bg-rose-50 px-3.5 py-2.5 text-sm font-medium text-rose-600">{{ error }}</p>

    <div class="flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-muted/50 p-4">
      <div class="min-w-48 flex-1">
        <TextParts tag="p" class="text-sm font-bold" :text="team.seatLimit > 1 ? tx('{used} of {limit} seats used {plan}', { used: team.seatsUsed, limit: team.seatLimit }) : tx('{used} of {limit} seat used {plan}', { used: team.seatsUsed, limit: team.seatLimit })"><template #plan><span class="font-medium text-muted-foreground">{{ tx('on the {plan} plan', { plan: account?.planName ?? '' }) }}</span></template></TextParts>
        <div class="mt-2 h-2 overflow-hidden rounded-full bg-white">
          <div class="h-full rounded-full" :class="seatsFull ? 'bg-amber-400' : 'bg-primary'" :style="{ width: `${Math.min(100, team.seatsUsed / team.seatLimit * 100)}%` }" />
        </div>
        <p class="mt-1.5 text-xs text-muted-foreground">{{ SEO_FEATURES_LIVE ? tx('Explore 1 seat · Growth 3 seats · Accelerate 6 seats. Turned-off people do not use a seat.') : tx('Turned-off people do not use a seat.') }}</p>
      </div>
      <div class="flex gap-2">
        <NuxtLink v-if="seatsFull" to="/app/billing" class="inline-flex h-10 items-center rounded-full border border-border px-4 text-sm font-bold hover:bg-white">{{ tx('Upgrade for more seats') }}</NuxtLink>
        <button type="button" :disabled="seatsFull" class="inline-flex h-10 items-center gap-1.5 rounded-full bg-primary px-4 text-sm font-bold text-white shadow-pop hover:brightness-110 disabled:opacity-50" @click="inviteOpen = !inviteOpen">
          <AppIcon name="plus" class="h-4 w-4" />{{ tx('Invite a person') }}
        </button>
      </div>
    </div>

    <!-- An account sold in separate plans: the seats of each plan, counted on their own. -->
    <div v-if="plans.length" class="mt-3 rounded-2xl border border-border p-4" data-plan-seats>
      <p class="text-sm font-bold">{{ tx('Seats in each plan') }}</p>
      <p class="mt-0.5 text-xs text-muted-foreground">{{ tx('Each plan has its own seats. Tick the plans a person uses in the list below. You always have a seat in every plan, and you can change the others any time.') }}</p>
      <ul class="mt-3 grid gap-2 sm:grid-cols-3">
        <li v-for="p in plans" :key="p.module" class="rounded-xl bg-muted/50 px-3 py-2">
          <p class="text-xs font-bold">{{ MODULES[p.module].name }}</p>
          <p class="text-xs" :class="planFull(p) ? 'font-semibold text-amber-800' : 'text-muted-foreground'">{{ p.limit === 1 ? tx('{used} of {limit} seat', { used: p.used, limit: p.limit }) : tx('{used} of {limit} seats', { used: p.used, limit: p.limit }) }}</p>
        </li>
      </ul>
    </div>

    <!-- Invited without a plan that had no seat left: the invite went through, so this is a heads-up. -->
    <div v-if="noSeat" role="status" class="mt-4 rounded-2xl bg-amber-50 px-3.5 py-2.5 text-sm text-amber-900" data-no-seat-notice>
      <p v-for="module in noSeat.plans" :key="module">{{ tx('{email} is invited without {plan}: every seat of that plan is taken. Untick another person for it, or move that plan up a size, then tick it for {email}.', { email: noSeat.email, plan: MODULES[module].name }) }}</p>
    </div>

    <form v-if="inviteOpen" class="mt-4 rounded-2xl border border-border p-4" novalidate @submit.prevent="sendInvite">
      <div class="grid gap-3 sm:grid-cols-2">
        <label class="block">
          <span class="text-xs font-bold text-muted-foreground">{{ tx('Their email') }}</span>
          <input v-model="invite.email" type="email" placeholder="teammate@example.com" class="mt-1.5 h-11 w-full rounded-xl border border-border bg-cream/50 px-3.5 text-sm outline-none focus:border-primary" />
        </label>
        <label class="block">
          <span class="text-xs font-bold text-muted-foreground">{{ tx('Role') }}</span>
          <select :value="invite.role" class="mt-1.5 h-11 w-full rounded-xl border border-border bg-cream/50 px-3 text-sm outline-none focus:border-primary" @change="pickRole(($event.target as HTMLSelectElement).value as MemberRoleId)">
            <option v-for="r in MEMBER_ROLES" :key="r" :value="r">{{ tx(ROLES[r].label) }} — {{ tx(ROLES[r].blurb) }}</option>
          </select>
        </label>
      </div>
      <p class="mb-2 mt-4 text-xs font-bold text-muted-foreground">{{ SEO_FEATURES_LIVE ? tx('What they can do (everyone can see the dashboard and reports)') : tx('What they can do (everyone can look at everything)') }}</p>
      <SettingsPermissionPicker :model-value="invite.permissions" @update:model-value="setInvitePerms" />
      <div class="mt-4 flex gap-2">
        <button type="submit" :disabled="!!busy" class="inline-flex h-10 items-center gap-2 rounded-full bg-primary px-5 text-sm font-bold text-white disabled:opacity-60">
          <span v-if="busy === 'invite'" class="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />{{ tx('Create invite link') }}
        </button>
        <button type="button" class="inline-flex h-10 items-center rounded-full border border-border px-4 text-sm font-bold hover:bg-muted" @click="inviteOpen = false">{{ tx('Cancel') }}</button>
      </div>
    </form>

    <div v-if="link" class="mt-4 rounded-2xl border border-primary/30 bg-secondary/50 p-4">
      <p class="text-sm font-bold">{{ tx('Invite link for {email}', { email: link.email }) }}</p>
      <p class="mt-0.5 text-xs text-muted-foreground">{{ link.expires ? tx('Send it to them yourself. It works once and expires on {date}. They choose their own password.', { date: fmtDate(link.expires) }) : tx('Send it to them yourself. It works once. They choose their own password.') }}</p>
      <div class="mt-2.5 flex gap-2">
        <input :value="link.url" readonly :aria-label="tx('Invite link')" class="h-10 min-w-0 flex-1 rounded-xl border border-border bg-white px-3 text-xs outline-none" @focus="($event.target as HTMLInputElement).select()" />
        <button type="button" class="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full bg-zinc-900 px-4 text-sm font-bold text-white" @click="copyLink"><AppIcon :name="copied ? 'check' : 'link'" class="h-4 w-4" />{{ copied ? tx('Copied') : tx('Copy') }}</button>
      </div>
    </div>

    <ul class="mt-5 divide-y divide-border">
      <li v-for="m in team.members" :key="m.id" class="py-3.5">
        <div class="flex flex-wrap items-center gap-3">
          <span class="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-secondary text-sm font-extrabold uppercase text-primary">{{ (m.name || m.email).slice(0, 1) }}</span>
          <div class="min-w-0 flex-1">
            <p class="flex flex-wrap items-center gap-2 text-sm font-bold">
              <span class="truncate">{{ m.name || m.email }}</span>
              <span class="rounded-full px-2 py-0.5 text-[10px] font-bold" :class="statusTone(m.status)">{{ statusText(m.status) }}</span>
            </p>
            <p v-if="m.name" class="truncate text-xs text-muted-foreground">{{ m.email }}</p>
            <p v-else-if="m.status === 'invited' && m.inviteExpiresAt" class="text-xs text-muted-foreground">{{ tx('Link expires {date}', { date: fmtDate(m.inviteExpiresAt) }) }}</p>
          </div>

          <span v-if="m.role === 'owner'" class="rounded-full bg-primary px-3 py-1 text-xs font-bold text-white">{{ tx('Super admin') }}</span>
          <div v-else class="flex flex-wrap items-center gap-2">
            <select :value="m.role" :disabled="!!busy" class="h-9 rounded-full border border-border bg-white px-3 text-xs font-bold outline-none focus:border-primary" :aria-label="tx('Role for {email}', { email: m.email })" @change="setRole(m, ($event.target as HTMLSelectElement).value as MemberRoleId)">
              <option v-for="r in MEMBER_ROLES" :key="r" :value="r">{{ tx(ROLES[r].label) }}</option>
            </select>
            <button type="button" class="inline-flex h-9 items-center rounded-full border border-border px-3 text-xs font-bold hover:bg-muted" @click="edit(m)">{{ editing === m.id ? tx('Close') : tx('Permissions ({count})', { count: shownCount(m) }) }}</button>
            <button v-if="m.status === 'invited'" type="button" :disabled="!!busy" class="inline-flex h-9 items-center rounded-full border border-border px-3 text-xs font-bold hover:bg-muted disabled:opacity-60" @click="newLink(m)">{{ tx('New link') }}</button>
            <button v-if="m.status === 'active'" type="button" :disabled="!!busy" class="inline-flex h-9 items-center rounded-full border border-border px-3 text-xs font-bold hover:bg-muted disabled:opacity-60" @click="setStatus(m, 'disabled')">{{ tx('Turn off') }}</button>
            <button v-if="m.status === 'disabled'" type="button" :disabled="!!busy" class="inline-flex h-9 items-center rounded-full border border-border px-3 text-xs font-bold hover:bg-muted disabled:opacity-60" @click="setStatus(m, 'active')">{{ tx('Turn on') }}</button>
            <button type="button" :disabled="!!busy" class="inline-flex h-9 items-center rounded-full px-3 text-xs font-bold text-rose-600 hover:bg-rose-50 disabled:opacity-60" @click="remove(m)">{{ tx('Remove') }}</button>
          </div>
        </div>

        <!-- The plans this person uses. The owner has every plan and cannot be unticked. -->
        <div v-if="plans.length" class="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1.5 pl-[3.25rem]" :data-member-plans="m.id">
          <span class="text-xs font-bold text-muted-foreground">{{ tx('Plans this person uses') }}</span>
          <label v-for="p in plans" :key="p.module" class="inline-flex items-center gap-1.5 text-xs font-semibold" :class="m.role === 'owner' || cannotTick(m, p) ? 'text-muted-foreground' : ''" :title="m.role === 'owner' ? tx('The account owner always has a seat in every plan.') : m.status === 'disabled' ? tx('This person is turned off. Turn them on first, then give them a seat.') : cannotTick(m, p) ? tx('Every seat of {plan} is taken. Untick another person first, or move up a size.', { plan: MODULES[p.module].name }) : undefined">
            <input :key="seatDrawn" type="checkbox" class="h-4 w-4 rounded border-border accent-primary" :checked="m.seats[p.module]" :disabled="m.role === 'owner' || !!busy || cannotTick(m, p)" @change="setSeat(m, p.module, ($event.target as HTMLInputElement).checked)">
            {{ MODULES[p.module].name }}
          </label>
        </div>

        <div v-if="editing === m.id && m.role !== 'owner'" class="mt-3 rounded-2xl bg-muted/40 p-3.5">
          <SettingsPermissionPicker v-model="draft" />
          <div class="mt-3 flex items-center gap-3">
            <button type="button" :disabled="!!busy" class="inline-flex h-9 items-center gap-2 rounded-full bg-primary px-4 text-xs font-bold text-white disabled:opacity-60" @click="savePermissions(m)">
              <span v-if="busy === 'perm-' + m.id" class="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white/40 border-t-white" />{{ tx('Save permissions') }}
            </button>
            <span class="text-xs text-muted-foreground">{{ tx('Saved as: {role}', { role: tx(ROLES[roleFor(draft)].label) }) }}</span>
          </div>
        </div>
      </li>
    </ul>
    <p v-if="team.members.length <= 1" class="mt-2 text-sm text-muted-foreground">{{ tx('It is just you for now. Invite a person to share this account.') }}</p>
  </div>
</template>
