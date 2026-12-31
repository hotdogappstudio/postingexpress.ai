<script setup lang="ts">
import type { AiPrOpportunity, AiPrState } from '~~/shared/types/aiPr'
import { AI_PR_LIVE, AI_PR_SOURCE_LABEL, AI_PR_STATUSES, AI_PR_STATUS_LABEL, mailtoHref, type AiPrSourceType, type AiPrStatus } from '~~/shared/utils/aiPr'

definePageMeta({ layout: 'app', middleware: 'auth' })
useSeoMeta({ title: tx('AI PR — PostingExpress.ai'), robots: 'noindex' })

// Citation gaps from the website's AI visibility checks, drafts the customer copies, and weekly mention checks.
// Nothing is emailed or posted from PostingExpress.ai: every send is the customer's own.
const { selected } = useCurrentSite()
const { can } = useCan()
const { scan, mode } = useSiteScan({ full: true })
// Customers still see Coming soon. Only the testing account can open the built tab (see AI_PR_LIVE).
const earlyTabs = useEarlyTabs()
const aiPrOpen = computed(() => AI_PR_LIVE || earlyTabs.value)

const { data, error, refresh } = useFetch<AiPrState>('/api/ai-pr', {
  query: { domain: selected },
  server: false,
  watch: false,
  immediate: false
})
// Asked once, from the browser, each time the website changes. It used to be asked while the server drew the page
// and again by the browser a moment later: the first open after a scan saves the pages the assistants cited, and
// two of those at once got in each other's way.
onMounted(() => {
  watch([aiPrOpen, selected], ([isOpen, domain]) => { if (isOpen && domain) refresh() }, { immediate: true })
})
const loadError = computed(() => error.value ? apiErrorMessage(error.value) : '')
const loading = computed(() => aiPrOpen.value && !!selected.value && !data.value && !error.value)

const sourceFilter = ref<'all' | AiPrSourceType>('all')
const statusFilter = ref<'all' | AiPrStatus>('all')
const SOURCE_FILTERS: { id: 'all' | AiPrSourceType; label: string }[] = [
  { id: 'all', label: phrase('All') },
  { id: 'directory', label: AI_PR_SOURCE_LABEL.directory },
  { id: 'listicle', label: AI_PR_SOURCE_LABEL.listicle },
  { id: 'community', label: AI_PR_SOURCE_LABEL.community },
  { id: 'editorial', label: AI_PR_SOURCE_LABEL.editorial }
]
const STATUS_FILTERS: { id: 'all' | AiPrStatus; label: string }[] = [
  { id: 'all', label: phrase('All statuses') },
  ...AI_PR_STATUSES.map(id => ({ id, label: AI_PR_STATUS_LABEL[id] }))
]

const rows = computed(() => {
  const list = data.value?.opportunities ?? []
  return list
    .filter(o => sourceFilter.value === 'all' || o.sourceType === sourceFilter.value)
    .filter(o => statusFilter.value === 'all' || o.status === statusFilter.value)
    .slice()
    .sort((a, b) => b.priorityScore - a.priorityScore)
})

const open = ref<AiPrOpportunity | null>(null)
const draftSubject = ref('')
const draftBody = ref('')
const busy = ref('')
const actionError = ref('')
const notice = ref('')
const mayAct = computed(() => can('pr.send'))

watch(open, (row) => {
  draftSubject.value = row?.draft?.subject ?? ''
  draftBody.value = row?.draft?.body ?? ''
  actionError.value = ''
})

async function prepare(row: AiPrOpportunity) {
  if (!mayAct.value || busy.value) return
  busy.value = 'draft'
  actionError.value = ''
  try {
    await $fetch(`/api/ai-pr/opportunities/${row.id}/draft`, { method: 'POST' })
    await refresh()
    open.value = data.value?.opportunities.find(o => o.id === row.id) ?? row
    notice.value = tx('Draft ready. Copy it and send or post it yourself.')
  } catch (err) {
    actionError.value = apiErrorMessage(err)
  } finally {
    busy.value = ''
  }
}

async function saveDraft() {
  if (!open.value || !mayAct.value) return
  busy.value = 'save'
  actionError.value = ''
  try {
    await $fetch(`/api/ai-pr/opportunities/${open.value.id}`, { method: 'PATCH', body: { subject: draftSubject.value, body: draftBody.value } })
    await refresh()
    notice.value = tx('Draft saved.')
  } catch (err) {
    actionError.value = apiErrorMessage(err)
  } finally {
    busy.value = ''
  }
}

async function setStatus(status: AiPrStatus) {
  if (!open.value || !mayAct.value) return
  busy.value = status
  actionError.value = ''
  try {
    if (open.value.draft && (draftSubject.value !== open.value.draft.subject || draftBody.value !== open.value.draft.body)) {
      await $fetch(`/api/ai-pr/opportunities/${open.value.id}`, { method: 'PATCH', body: { subject: draftSubject.value, body: draftBody.value } })
    }
    await $fetch(`/api/ai-pr/opportunities/${open.value.id}`, { method: 'PATCH', body: { status, approved: status === 'sent' } })
    await refresh()
    open.value = data.value?.opportunities.find(o => o.id === open.value!.id) ?? null
    notice.value = status === 'sent' ? tx('Marked as sent. We will check the page for your brand and a backlink.') : tx('Opportunity updated.')
  } catch (err) {
    actionError.value = apiErrorMessage(err)
  } finally {
    busy.value = ''
  }
}

async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text)
    notice.value = tx('Copied.')
  } catch {
    actionError.value = tx('Could not copy. Select the text and copy it yourself.')
  }
}

function openMail() {
  const row = open.value
  if (!row?.contactEmail) return
  window.location.href = mailtoHref(row.contactEmail, draftSubject.value, draftBody.value)
}

async function checkNow() {
  if (!mayAct.value || busy.value) return
  busy.value = 'verify'
  actionError.value = ''
  try {
    await $fetch('/api/ai-pr/verify', { method: 'POST', body: { domain: selected.value } })
    await refresh()
    notice.value = tx('Checked the pages you marked as sent.')
  } catch (err) {
    actionError.value = apiErrorMessage(err)
  } finally {
    busy.value = ''
  }
}

const typeLabel = (t: AiPrSourceType) => tx(AI_PR_SOURCE_LABEL[t])
const statusLabel = (s: AiPrStatus) => tx(AI_PR_STATUS_LABEL[s])
</script>

<template>
  <div>
    <DashPageHeader hub="pr" :description="tx('AI assistants trust reviews, comparisons, top lists and community threads such as Reddit far more than press releases. AI PR finds the pages they already quote that leave your brand out, and drafts the message for you to send to get mentioned there.')" :loading="loading" :bare="!aiPrOpen || !data?.opportunities.length">
      <template #actions>
        <button v-if="aiPrOpen && mayAct && data?.opportunities.some(o => o.status === 'sent')" type="button" class="inline-flex h-10 items-center rounded-full border border-border bg-white px-4 text-sm font-bold hover:bg-muted" :disabled="!!busy" @click="checkNow">
          {{ busy === 'verify' ? tx('Checking…') : tx('Check sent pages') }}
        </button>
      </template>
    </DashPageHeader>

    <DashCard v-if="!aiPrOpen">
      <DashNeedsData icon="news" :title="tx('Coming soon')" :text="tx('This tool is not open yet. When it is, you will see which media the AI assistants quote and how to get featured there.')">
        <NuxtLink to="/app" class="inline-flex h-10 items-center gap-1.5 rounded-full bg-primary px-5 text-sm font-bold text-white shadow-pop hover:brightness-110"><AppIcon name="home" class="h-4 w-4" />{{ tx('Go to Home') }}</NuxtLink>
      </DashNeedsData>
    </DashCard>

    <template v-else>
    <p v-if="notice" class="mb-4 rounded-xl bg-emerald-50 px-3 py-2 text-sm text-emerald-900">{{ notice }}</p>
    <p v-if="loadError" role="alert" class="mb-4 rounded-xl bg-rose-50 px-3 py-2 text-sm font-semibold text-rose-700">{{ loadError }}</p>
    <p v-if="actionError && !open" role="alert" class="mb-4 rounded-xl bg-rose-50 px-3 py-2 text-sm font-semibold text-rose-700">{{ actionError }}</p>

    <DashCard v-if="loading">
      <p class="text-sm text-muted-foreground">{{ tx('Loading…') }}</p>
    </DashCard>
    <DashCard v-else-if="!loadError && (mode === 'none' || mode === 'error' || (scan && !data?.hasAiCheck && !data?.opportunities.length))">
      <DashNeedsScan
        v-if="mode !== 'real' || !data?.hasAiCheck"
        icon="news"
        :title="tx('Run a full scan first')"
        :text="tx('AI PR reads the pages ChatGPT, Gemini and the other assistants cited in your AI visibility check. A quick refresh does not ask them.')"
      >
        <NuxtLink to="/app" class="inline-flex h-10 items-center gap-1.5 rounded-full bg-primary px-5 text-sm font-bold text-white shadow-pop hover:brightness-110">{{ tx('Go to Home') }}</NuxtLink>
      </DashNeedsScan>
    </DashCard>

    <template v-else-if="data && !loadError">
      <div id="overview" class="mb-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <DashStat :label="tx('Citation gaps found')" :value="data.summary.gaps" icon="search" />
        <DashStat :label="tx('Drafts ready')" :value="data.summary.draftsReady" icon="pen" tone="bg-rose-100 text-rose-700" />
        <DashStat :label="tx('Mentions earned')" :value="data.summary.mentionsEarned" icon="sparkle" tone="bg-fuchsia-100 text-fuchsia-700" />
        <DashStat :label="tx('Backlinks verified')" :value="data.summary.backlinksVerified" icon="link" tone="bg-emerald-100 text-emerald-700" />
      </div>

      <p class="mb-4 text-xs text-muted-foreground">
        {{ tx('This month: {gaps} gaps, {kits} directory kits, {drafts} drafts. Tracking {tracked} pages.', {
          gaps: data.quotas.gaps.limit == null ? tx('unlimited') : `${data.quotas.gaps.used}/${data.quotas.gaps.limit}`,
          kits: data.quotas.directoryKits.limit == null ? tx('unlimited') : `${data.quotas.directoryKits.used}/${data.quotas.directoryKits.limit}`,
          drafts: `${data.quotas.drafts.used}/${data.quotas.drafts.limit}`,
          tracked: `${data.quotas.tracked.used}/${data.quotas.tracked.limit}`
        }) }}
        {{ tx('You copy every draft and send or post it yourself. PostingExpress.ai never emails a site or posts to a forum for you.') }}
      </p>

      <DashCard id="opportunities" :title="tx('Opportunities')" :subtitle="tx('Pages AI assistants cited where your brand is not mentioned yet, highest priority first.')">
        <div class="mb-4 flex flex-wrap gap-2">
          <button v-for="f in SOURCE_FILTERS" :key="f.id" type="button" class="inline-flex h-8 items-center rounded-full px-3.5 text-xs font-bold" :class="sourceFilter === f.id ? 'bg-foreground text-background' : 'bg-muted text-muted-foreground hover:text-foreground'" @click="sourceFilter = f.id">{{ tx(f.label) }}</button>
        </div>
        <div class="mb-4 flex flex-wrap gap-2">
          <button v-for="f in STATUS_FILTERS" :key="f.id" type="button" class="inline-flex h-8 items-center rounded-full px-3.5 text-xs font-bold" :class="statusFilter === f.id ? 'bg-foreground text-background' : 'bg-muted text-muted-foreground hover:text-foreground'" @click="statusFilter = f.id">{{ tx(f.label) }}</button>
        </div>

        <DashNeedsData v-if="!data.opportunities.length" icon="news" :title="tx('No citation gaps yet')" :text="tx('When a full scan finds pages that AI cites for your competitors, and your brand is not on them, they show up here.')" />
        <p v-else-if="!rows.length" class="rounded-2xl bg-muted/40 p-5 text-center text-sm text-muted-foreground">{{ tx('No opportunities match these filters.') }}</p>
        <div v-else class="overflow-x-auto">
          <table class="w-full min-w-[640px] text-left text-sm">
            <thead class="text-xs font-bold text-muted-foreground">
              <tr>
                <th class="pb-2 pr-3">{{ tx('Page') }}</th>
                <th class="pb-2 pr-3">{{ tx('Type') }}</th>
                <th class="pb-2 pr-3">{{ tx('Priority') }}</th>
                <th class="pb-2 pr-3">{{ tx('Cited') }}</th>
                <th class="pb-2">{{ tx('Status') }}</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="row in rows" :key="row.id" class="cursor-pointer border-t border-border hover:bg-muted/40" @click="open = row">
                <td class="py-3 pr-3">
                  <p class="font-bold [overflow-wrap:anywhere]">{{ row.domain }}</p>
                  <p class="text-xs text-muted-foreground [overflow-wrap:anywhere]">{{ row.url }}</p>
                </td>
                <td class="py-3 pr-3">{{ typeLabel(row.sourceType) }}</td>
                <td class="py-3 pr-3 font-extrabold">{{ row.priorityScore }}</td>
                <td class="py-3 pr-3">{{ row.citationCount }}</td>
                <td class="py-3">{{ statusLabel(row.status) }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </DashCard>
    </template>

    <div v-if="open" class="fixed inset-0 z-40 flex justify-end bg-black/30" @click.self="open = null">
      <aside class="flex h-full w-full max-w-lg flex-col overflow-y-auto bg-white shadow-soft" role="dialog" :aria-label="tx('Opportunity')">
        <header class="flex items-start justify-between gap-3 border-b border-border p-5">
          <div class="min-w-0">
            <p class="text-xs font-bold text-muted-foreground">{{ typeLabel(open.sourceType) }} · {{ statusLabel(open.status) }}</p>
            <h2 class="text-lg font-extrabold [overflow-wrap:anywhere]">{{ open.domain }}</h2>
            <a :href="open.url" target="_blank" rel="noopener" class="text-xs text-primary [overflow-wrap:anywhere]">{{ open.url }}</a>
          </div>
          <button type="button" class="grid h-9 w-9 place-items-center rounded-full hover:bg-muted" :aria-label="tx('Close')" @click="open = null"><AppIcon name="x" class="h-4 w-4" /></button>
        </header>
        <div class="space-y-4 p-5">
          <p v-if="actionError" role="alert" class="rounded-xl bg-rose-50 px-3 py-2 text-sm font-semibold text-rose-700">{{ actionError }}</p>
          <div>
            <p class="text-xs font-bold text-muted-foreground">{{ tx('AI assistants citing this page') }}</p>
            <p class="text-sm">{{ open.enginesCiting.join(', ') || tx('None recorded') }}</p>
          </div>
          <div>
            <p class="text-xs font-bold text-muted-foreground">{{ tx('Competitors on this page') }}</p>
            <p class="text-sm">{{ open.competitorsFound.join(', ') || tx('None named in the AI answers') }}</p>
          </div>
          <div>
            <p class="text-xs font-bold text-muted-foreground">{{ tx('Contact') }}</p>
            <p v-if="open.contactEmail" class="text-sm">{{ open.contactName ? `${open.contactName} · ${open.contactEmail}` : open.contactEmail }}</p>
            <p v-else-if="open.submissionUrl" class="text-sm"><a :href="open.submissionUrl" target="_blank" rel="noopener" class="text-primary">{{ open.submissionUrl }}</a></p>
            <p v-else class="text-sm text-muted-foreground">{{ open.draft ? tx('No public email found. Copy the draft and use the site\'s own contact form.') : tx('Prepare a draft and we will look for a public email or submission page.') }}</p>
          </div>
          <p v-if="open.lastCheck" class="text-xs text-muted-foreground">
            {{ open.lastCheck.brandMentioned ? tx('Last check: your brand is on the page.') : tx('Last check: your brand was not found on the page.') }}
            {{ open.lastCheck.hasBacklink ? tx('A backlink was found ({rel}).', { rel: open.lastCheck.linkRel || 'dofollow' }) : tx('No backlink found yet.') }}
          </p>

          <div v-if="open.draft" class="space-y-2">
            <label class="block text-xs font-bold text-muted-foreground">{{ tx('Subject') }}
              <input v-model="draftSubject" class="mt-1 h-10 w-full rounded-xl border border-border px-3 text-sm" :disabled="!mayAct">
            </label>
            <label class="block text-xs font-bold text-muted-foreground">{{ tx('Draft') }}
              <textarea v-model="draftBody" rows="12" class="mt-1 w-full rounded-xl border border-border px-3 py-2 text-sm" :disabled="!mayAct" />
            </label>
            <p class="text-xs text-muted-foreground">{{ tx('Written in {language} from your Brand DNA. Edit it before you send.', { language: open.draft.language }) }}</p>
          </div>

          <div class="flex flex-wrap gap-2">
            <button v-if="mayAct" type="button" class="inline-flex h-10 items-center rounded-full bg-primary px-4 text-sm font-bold text-white shadow-pop hover:brightness-110 disabled:opacity-60" :disabled="!!busy" @click="prepare(open)">
              {{ busy === 'draft' ? tx('Preparing…') : open.draft ? tx('Prepare again') : tx('Prepare outreach') }}
            </button>
            <button v-if="open.draft" type="button" class="inline-flex h-10 items-center gap-1.5 rounded-full border border-border px-4 text-sm font-bold hover:bg-muted" @click="copyText([draftSubject, draftBody].filter(Boolean).join('\n\n'))">
              <AppIcon name="copy" class="h-4 w-4" />{{ tx('Copy draft') }}
            </button>
            <button v-if="open.draft && open.contactEmail" type="button" class="inline-flex h-10 items-center gap-1.5 rounded-full border border-border px-4 text-sm font-bold hover:bg-muted" @click="openMail">
              <AppIcon name="mail" class="h-4 w-4" />{{ tx('Copy and open email') }}
            </button>
            <button v-if="open.draft && mayAct" type="button" class="inline-flex h-10 items-center rounded-full border border-border px-4 text-sm font-bold hover:bg-muted" :disabled="!!busy" @click="saveDraft">{{ tx('Save draft') }}</button>
          </div>
          <div v-if="mayAct" class="flex flex-wrap gap-2">
            <button v-if="open.status !== 'sent' && open.status !== 'listed'" type="button" class="inline-flex h-10 items-center rounded-full bg-foreground px-4 text-sm font-bold text-background" :disabled="!!busy" @click="setStatus('sent')">{{ tx('Mark as sent') }}</button>
            <button v-if="open.status !== 'dismissed'" type="button" class="inline-flex h-10 items-center rounded-full border border-border px-4 text-sm font-bold hover:bg-muted" :disabled="!!busy" @click="setStatus('dismissed')">{{ tx('Dismiss') }}</button>
            <button v-if="open.status === 'dismissed'" type="button" class="inline-flex h-10 items-center rounded-full border border-border px-4 text-sm font-bold hover:bg-muted" :disabled="!!busy" @click="setStatus('open')">{{ tx('Reopen') }}</button>
          </div>
          <p v-if="!mayAct" class="text-xs text-muted-foreground">{{ tx('You can look at these opportunities. Ask the account owner for permission to prepare outreach.') }}</p>
        </div>
      </aside>
    </div>
    </template>
  </div>
</template>
