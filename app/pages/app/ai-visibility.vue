<script setup lang="ts">
definePageMeta({ layout: 'app', middleware: 'auth' })
useSeoMeta({ title: tx('AI Visibility — PostingExpress.ai'), robots: 'noindex' })

const { selected } = useCurrentSite()

// ---------- The numbers of the latest finished scan ----------
// 'loading' shows a placeholder and 'real' the scan. Without a report to read (never scanned, a first scan still
// running, or a report that could not be loaded) the page says which and shows no numbers: see DashNeedsScan.
// An account that does not hold SEO & GEO Scan sees the lock card in place of the page, and no report is asked for.
const lock = useTabLock('ai')
// Writing articles is AI Content's: an account that holds SEO & GEO Scan alone is not sent there from this page.
const { account } = useAuth()
const { scan, fullScan, report: real, scores, mode, blur } = useSiteScan({ full: true, off: !!lock.value })
const { openFixPack } = useFixPack()
/**
 * The scan the AI cards read. A quick scan asks no AI assistant, so after one the cards show the answers of the last
 * full scan (see useSiteScan) instead of going empty until the next full scan, and a line above them says so.
 * The score ring and the readiness checks stay the latest scan's.
 */
const aiScan = computed(() => {
  if (!real.value) return null
  const full = fullScan.value
  return real.value.level === 'lite' && !real.value.visibility && full?.report?.visibility ? full : scan.value
})
const aiReport = computed(() => aiScan.value?.report ?? null)
const v = computed(() => aiReport.value?.visibility ?? null)
/** The day of the full scan the AI cards come from, when that is not the latest scan. Written like on the Reports page. */
const earlierDate = computed(() => aiScan.value && aiScan.value.id !== scan.value?.id
  ? new Date(aiScan.value.createdAt).toLocaleDateString(uiTag(), { day: 'numeric', month: 'short', year: 'numeric' })
  : '')
/**
 * A free-trial report: the server swapped the hidden half of every list for filler text and made-up numbers (see
 * server/services/scan/lock.ts), and this page blurs the same items. The rule follows the scan the AI cards come
 * from, which can be another one than the latest (`blur` is the latest scan's).
 */
const aiLocked = computed(() => !!aiScan.value?.locked)
const aiBlur = (index: number, total: number) => aiLocked.value && index >= visibleCount(total) ? 'locked-blur' : ''
/**
 * Some questions name the business. The headline leaves those out (naming it would flatter the number), while the
 * count under it and each assistant's bar count every question. With such questions in the scan, the page says so.
 */
const hasBranded = computed(() => !!v.value?.questions.some(q => q.branded))
/** The line under the headline: how many of all the answers mention you. */
const countLine = computed(() => {
  const x = v.value
  if (!x) return ''
  const n = { count: x.appearances, total: x.totalAnswers }
  return hasBranded.value
    ? tx('{count} of {total} AI answers mention you when the questions that name your business are counted too.', n)
    : tx('{count} of {total} AI answers', n)
})
const withAi = computed(() => !!scan.value && aiMeasured(scan.value))
const geoChecks = computed(() => (real.value?.checks.geo ?? []).slice(0, 5).map((c, i) => ({ ...c, blur: blur(i, real.value!.checks.geo.length) })))
const asked = computed(() => v.value?.engines ?? [])
/**
 * What the numbers are based on. How many assistants and questions a scan covers follows the plan (see AI_SCAN_LIMITS),
 * so a scan made on a plan says so; one made before that only says when the owner asked fewer than all the assistants.
 */
const byAssistantNote = computed(() => {
  const x = v.value
  if (!x) return ''
  const limits = aiReport.value?.aiLimits
  const bars = hasBranded.value ? tx('These bars count every question, also the ones that name your business.') : ''
  if (limits) {
    // A free-trial report hides the second of two assistants behind a filler name: there the sentence counts them.
    return [aiBasisText(x, aiLocked.value), tx('Your {plan} scan covers {size}.', { plan: PLANS[limits.plan].name, size: aiCheckText(limits, tx) }), bars].filter(Boolean).join(' ')
  }
  // A free-trial report carries a made-up total. Its answers are all still listed (the hidden ones as filler rows),
  // so there the rows are counted instead.
  const total = aiLocked.value ? aiScan.value?.mentions?.length ?? 0 : x.totalAnswers
  return [
    total ? tx('How often each assistant mentioned you, out of {count} answers.', { count: total }) : '',
    asked.value.length < AI_ASSISTANTS_BEFORE_LIMITS ? tx('You chose to ask {asked} of {all} assistants.', { asked: asked.value.length, all: AI_ASSISTANTS_BEFORE_LIMITS }) : '',
    bars
  ].filter(Boolean).join(' ')
})
const realEngines = computed(() => (v.value?.engines ?? []).map((e, i) => {
  const hidden = aiBlur(i, v.value!.engines.length)
  // `silent`: the assistant gave no answer in this scan (it failed, or the scan ran out of time). That is not
  // measured, which is not the same as "0%". A hidden row of a free-trial report also says 0 answers, but it is
  // filler and stays blurred.
  return { ...e, color: platformColors[e.name] || '#6c47ff', blur: hidden, silent: !hidden && e.answers === 0 }
}))

/** The competitors the owner named before the scan. Empty for reports made without the survey. */
const namedRivals = computed(() => (v.value?.competitors ?? []).filter(c => c.chosen))
/** Businesses the AI recommended that the owner did not name. */
const aiPicks = computed(() => {
  const all = v.value?.competitors ?? []
  // A free-trial report holds filler names in the hidden half of this list: only the readable half is printed.
  const readable = aiLocked.value ? all.slice(0, visibleCount(all.length)) : all
  return readable.filter(c => !c.chosen && c.mentions > 0).slice(0, 4)
})

/** `pctBlur`: the row's name is real, but its share cannot be worked out on this report, so only the number is blurred. */
interface ShareRow { name: string; pct: number; you: boolean; other?: boolean; blur: string; pctBlur?: string }
/** Splits `total` points across the weights so the whole numbers add up to exactly `total`. */
function split(weights: number[], total: number): number[] {
  const sum = weights.reduce((a, b) => a + b, 0)
  if (!sum) return weights.map(() => 0)
  const raw = weights.map(w => total * w / sum)
  const out = raw.map(Math.floor)
  let left = total - out.reduce((a, b) => a + b, 0)
  for (const i of raw.map((r, i) => [r - Math.floor(r), i] as const).sort((a, b) => b[0] - a[0]).map(p => p[1])) {
    if (left-- <= 0) break
    out[i]!++
  }
  return out
}

/**
 * With named competitors: you and each of them, adding up to 100.
 * Without (older reports): you, the three most recommended businesses and "Others".
 */
const realShare = computed<ShareRow[]>(() => {
  const x = v.value
  if (!x) return []
  const you: ShareRow = { name: selected.value, pct: x.shareOfVoice, you: true, blur: '' }
  const rest = 100 - x.shareOfVoice
  // A free-trial report gives every hidden competitor a made-up number of mentions, so how the rest is split between
  // the competitors cannot be worked out: a share made from the readable ones alone would be too big for each of
  // them. Your own share is real. So there the competitors keep their place and, the readable ones, their name, and
  // every competitor's number says 0 behind a blur. A line under the list says where the numbers are.
  // (The named competitors come first in the list, so their place here is their place in it.)
  // With named competitors the split is between them alone, so it is only unknown when one of them is hidden.
  const readable = visibleCount(x.competitors.length)
  const hides = aiLocked.value && (namedRivals.value.length || x.competitors.length) > readable
  const row = (c: { name: string }, i: number, pct: number): ShareRow => ({
    name: c.name, pct: hides ? 0 : pct, you: false, blur: aiBlur(i, x.competitors.length), pctBlur: hides ? 'locked-blur' : ''
  })
  if (namedRivals.value.length) {
    const weights = namedRivals.value.map(c => c.mentions)
    const pcts = split(weights, x.shareOfVoice || weights.some(w => w > 0) ? rest : 0)
    return [you, ...namedRivals.value.map((c, i) => row(c, i, pcts[i]!))]
  }
  const all = x.competitors.reduce((s, c) => s + c.mentions, 0) || 1
  const rivals = x.competitors.slice(0, 3).map((c, i) => row(c, i, Math.round(rest * c.mentions / all)))
  // Everyone but you. On a free-trial report that is all of the rest, which is true whoever the competitors are.
  const others = Math.max(0, 100 - x.shareOfVoice - rivals.reduce((s, r) => s + r.pct, 0))
  return [you, ...rivals, { name: tx('Others'), pct: others, you: false, other: true, blur: '' }]
})
/** Nobody in the comparison was mentioned in any answer, so there is no share to split. */
const shareEmpty = computed(() => realShare.value.every(s => s.pct === 0))
/** A free-trial report hides some of the competitors, so the page cannot say that none of them came up, nor how big each one's share is. */
const shareHidden = computed(() => realShare.value.some(s => s.blur || s.pctBlur))
const shareTone = (s: ShareRow, i: number) => s.you ? 'bg-primary' : s.other ? 'bg-zinc-200' : ['', 'bg-amber-400', 'bg-sky-400', 'bg-teal-400', 'bg-rose-400'][i]

/** The websites AI quoted most in its answers about you. */
const realSources = computed(() => {
  const counts = new Map<string, number>()
  // In a free-trial report only the readable half of the answers carries its links: the card says so under the list.
  for (const m of aiScan.value?.mentions ?? []) {
    for (const u of m.citedUrls) {
      try {
        const host = new URL(u).hostname.replace(/^www\./, '')
        counts.set(host, (counts.get(host) ?? 0) + 1)
      } catch { /* a cited link we can't read is skipped */ }
    }
  }
  const own = selected.value.replace(/^www\./, '')
  return [...counts].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([domain, cited]) => ({ domain, cited, type: domain.endsWith(own) ? tx('Your website') : tx('Cited source') }))
})

/**
 * One box of the "Questions we asked" table:
 *   'yes'     the assistant mentioned you at least once;
 *   'no'      it answered and did not;
 *   'none'    it gave no answer to this question (it failed, or the scan ran out of time): a grey dash, not a cross;
 *   'hidden'  a free-trial report does not show it: blurred.
 */
type AnswerBox = 'yes' | 'no' | 'none' | 'hidden'
/** Each question, with which assistants mentioned you at least once. */
const realQuestions = computed(() => {
  const x = v.value
  if (!x) return []
  // The answers on hand. The filler rows of a free-trial report are not answers. Missing when the list did not come
  // or is empty (a scan from before the answers were kept): then nothing is said about who gave no answer.
  const all = aiScan.value?.mentions
  const answers = all?.length ? all.filter(m => !m.locked) : undefined
  const locked = aiLocked.value
  // Every question is asked this many times first; a further time only when those answers disagree.
  const firstRuns = Array.from({ length: x.runsPerQuestion }, (_, n) => n + 1)
  return x.questions.map((q, i) => {
    const rows = (answers ?? []).filter(m => m.question === q.text)
    return {
      q: q.text, branded: q.branded, rate: q.mentionRate, blur: aiBlur(i, x.questions.length),
      /** No assistant answered this question, so there is no share to show: a dash, not "0%". */
      unanswered: !!answers && !locked && !rows.length && !q.mentionRate,
      boxes: x.engines.map((e, j): AnswerBox => {
        // A hidden assistant of a free-trial report: its column is blurred like its heading.
        if (aiBlur(j, x.engines.length)) return 'hidden'
        const mine = rows.filter(m => m.engine === e.id)
        if (mine.some(m => m.mentioned)) return 'yes'
        // A free-trial report hides about half of the answers. A cross is only shown when it is sure: no answer
        // to this question mentions you (its share is a real number), or every first answer of this assistant is
        // on hand and none does. Otherwise the hidden answer may be the one that mentions you.
        if (locked) return !q.mentionRate || firstRuns.every(n => mine.some(m => m.run === n)) ? 'no' : 'hidden'
        return answers && !mine.length ? 'none' : 'no'
      })
    }
  })
})

const realSentiment = computed(() => {
  const s = v.value?.sentiment
  if (!s) return []
  const n = s.positive + s.neutral + s.negative
  const pct = (x: number) => n ? Math.round(x / n * 100) : 0
  return [
    { label: phrase('Positive'), pct: pct(s.positive), tone: 'bg-emerald-500' },
    { label: phrase('Neutral'), pct: pct(s.neutral), tone: 'bg-zinc-300' },
    { label: phrase('Negative'), pct: pct(s.negative), tone: 'bg-rose-400' }
  ]
})

/** Why the AI assistants have no answers for this scan, in the scan's own words. */
const aiNotice = computed(() => {
  const r = real.value
  if (r?.level === 'lite') return tx(AI_NOT_ASKED_NOTICE)
  return r?.notices.find(n => /AI assistants|AI checks/.test(n)) ?? tx('The AI assistants could not be asked in your latest scan.')
})
/** The scan was meant to ask the AI assistants and could not: said in red. A scan that does not ask them by design is not a failure. */
const aiNoticeFailed = computed(() => !!real.value && real.value.level !== 'lite' && !real.value.notices.includes(AI_NOT_ASKED_NOTICE))

const platformColors: Record<string, string> = { ChatGPT: '#10a37f', Gemini: '#4285f4', Perplexity: '#20808d', DeepSeek: '#4d6bfe', 'Meta AI': '#0064e0', Grok: '#18181b' }
</script>

<template>
  <DashModuleLocked v-if="lock" :module="lock" hub="ai" />
  <div v-else>
    <DashPageHeader hub="ai" :bare="!(real && scores)" :loading="mode === 'loading'" :description="tx('See how often AI assistants such as ChatGPT, Gemini and Perplexity recommend you, which questions you show up for, and what they say about you.')">
      <template #actions>
        <button type="button" class="inline-flex h-10 items-center gap-1.5 rounded-full border border-border bg-white px-4 text-sm font-bold hover:bg-muted" @click="openFixPack('geo')"><AppIcon name="bolt" class="h-4 w-4" />{{ tx('Fixes for AI') }}</button>
        <NuxtLink v-if="account?.modules.content !== null" to="/app/content#write" class="inline-flex h-10 items-center gap-1.5 rounded-full bg-primary px-4 text-sm font-bold text-white shadow-pop hover:brightness-110"><AppIcon name="sparkle" class="h-4 w-4" />{{ tx('Write AI-ready content') }}</NuxtLink>
      </template>
    </DashPageHeader>

    <DashCard v-if="mode === 'loading'" :title="tx('Loading your results…')" :subtitle="tx('Getting the numbers from your latest scan.')" />

    <template v-else-if="real && scores">
      <!-- After a quick scan the AI cards show the answers of the last full scan: this line says which scan that is. -->
      <p v-if="earlierDate" class="mb-4 rounded-xl bg-secondary/60 px-3.5 py-2.5 text-xs text-secondary-foreground">{{ tx('These AI answers are from your full scan of {date}. Your latest quick scan did not ask the AI assistants.', { date: earlierDate }) }}</p>
      <div id="overview" class="grid scroll-mt-24 gap-6 xl:grid-cols-3">
        <DashCard :title="withAi ? tx('AI visibility score') : tx('AI readiness score')" :subtitle="`${tx('How ready your website is for AI assistants, out of 100.')}${withAi ? '' : ` ${tx(AI_READINESS_NOTE)}`}`">
          <div class="flex items-center gap-5">
            <DashRing :value="scores.geo" :size="120" :label="tx('out of 100')" />
            <div class="space-y-2 text-sm">
              <template v-if="v">
                <TextParts tag="p" class="text-muted-foreground" :text="tx('{rate} of answers mention you')"><template #rate><b class="text-lg text-foreground">{{ v.mentionRate }}%</b></template></TextParts>
                <p v-if="hasBranded" class="text-xs text-muted-foreground">{{ tx('Counted on the questions that do not name your business.') }}</p>
                <!-- A free-trial report carries made-up numbers here, blurred like the same tile of the report (the fourth of five). -->
                <p class="text-xs text-muted-foreground" :class="aiBlur(3, 5)">{{ countLine }}</p>
              </template>
              <p v-else class="text-xs text-muted-foreground">{{ tx('Mentions: not measured yet') }}</p>
              <span class="inline-block rounded-full px-2.5 py-0.5 text-[11px] font-bold" :class="scoreBand(scores.geo).badge">{{ tx(scoreBand(scores.geo).label) }}</span>
            </div>
          </div>
        </DashCard>

        <DashCard v-if="v" class="xl:col-span-2" :title="tx('By AI assistant')" :subtitle="byAssistantNote">
          <ul class="space-y-3.5">
            <li v-for="e in realEngines" :key="e.id" :class="e.blur">
              <div class="flex items-center justify-between text-sm">
                <span class="flex items-center gap-2 font-bold"><span class="h-2.5 w-2.5 rounded-full" :style="{ background: e.color }" />{{ e.name }}</span>
                <!-- An assistant that gave no answer was not measured: no "Not yet", no 0% and no bar. -->
                <span v-if="e.silent" class="text-xs font-bold text-muted-foreground">{{ tx('No answer in this scan') }}</span>
                <span v-else class="flex items-center gap-2"><span class="text-xs font-bold" :class="e.mentionRate > 0 ? 'text-emerald-600' : 'text-rose-600'">{{ e.mentionRate > 0 ? tx('Mentions you') : tx('Not yet') }}</span><b>{{ e.mentionRate }}%</b></span>
              </div>
              <div v-if="!e.silent" class="mt-1.5 h-2.5 overflow-hidden rounded-full bg-muted"><div class="h-full rounded-full" :style="{ width: `${e.mentionRate}%`, background: e.color }" /></div>
            </li>
          </ul>
        </DashCard>
        <DashAiLocked v-else-if="scan?.locked" class="xl:col-span-2" :action="tx('See plans')" @subscribe="navigateTo('/app/billing')" />
        <DashCard v-else class="xl:col-span-2" :title="tx('AI assistants')" :subtitle="tx('Whether AI assistants such as ChatGPT, Gemini and Perplexity mention you.')">
          <p class="text-sm" :class="aiNoticeFailed ? 'font-semibold text-rose-600' : 'text-muted-foreground'">{{ aiNotice }}</p>
          <p class="mt-2 text-sm text-muted-foreground">{{ tx('Until then, the checks below show how ready your website is for them.') }}</p>
        </DashCard>
      </div>

      <div v-if="v" class="mt-6 grid gap-6 xl:grid-cols-2">
        <DashCard id="competitors" :title="tx('Share of voice')" :subtitle="namedRivals.length ? tx('Out of every 100 times AI named you or one of the competitors you picked, how many were you?') : tx('Out of every 100 times AI named a business in your niche, how many were you?')">
          <!-- A free-trial report: the bar shows your share, and the rest stays grey (see realShare). -->
          <div class="flex h-4 overflow-hidden rounded-full" :class="(shareEmpty || shareHidden) && 'bg-zinc-100'">
            <div v-for="(s, i) in realShare" :key="s.name" class="h-full" :class="shareTone(s, i)" :style="{ width: `${s.pct}%` }" />
          </div>
          <ul class="mt-4 space-y-2">
            <li v-for="(s, i) in realShare" :key="s.name" class="flex items-center gap-2.5 text-sm" :class="s.blur">
              <span class="h-2.5 w-2.5 rounded-full" :class="shareTone(s, i)" />
              <span class="flex-1 truncate" :class="s.you && 'font-extrabold'">{{ s.name }}<span v-if="s.you" class="ml-1.5 rounded-full bg-secondary px-2 py-0.5 text-[10px] font-bold text-primary">{{ tx('You') }}</span></span>
              <b :class="s.pctBlur">{{ s.pct }}%</b>
            </li>
          </ul>
          <p v-if="shareHidden" class="mt-3 text-xs text-muted-foreground">{{ tx('In the full report, after your first payment.') }}</p>
          <p v-if="namedRivals.length && shareEmpty && !shareHidden" class="mt-3 rounded-xl bg-muted/50 px-3.5 py-2.5 text-xs text-muted-foreground">{{ tx('Neither you nor the competitors you named came up in the AI answers, so there is no share to show yet.') }}</p>
          <TextParts v-if="aiPicks.length" tag="p" class="mt-4 text-xs text-muted-foreground" :text="tx('{label} {list}. Not what you expected? Run a new scan with different competitors.')">
            <template #label><b class="text-foreground">{{ tx('AI also recommended:') }}</b></template>
            <template #list>{{ aiPicks.map(c => `${c.name} ×${c.mentions}`).join(', ') }}</template>
          </TextParts>
        </DashCard>

        <DashCard id="drivers" :title="tx('What AI reads about you')" :subtitle="tx('The websites AI assistants quoted most in their answers.')">
          <ul v-if="realSources.length" class="divide-y divide-border">
            <li v-for="s in realSources" :key="s.domain" class="flex items-center gap-3 py-2.5 first:pt-0">
              <span class="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-muted text-[11px] font-extrabold uppercase">{{ s.domain.slice(0, 2) }}</span>
              <div class="min-w-0 flex-1"><p class="truncate text-sm font-bold">{{ s.domain }}</p><p class="text-xs text-muted-foreground">{{ s.type }}</p></div>
              <span class="text-xs font-bold text-muted-foreground">{{ tx('cited {count}×', { count: s.cited }) }}</span>
            </li>
          </ul>
          <p v-else class="text-sm text-muted-foreground">{{ tx('The assistants didn\'t quote any websites in their answers.') }}</p>
          <!-- A free-trial report only carries the links of the readable half of the answers, so the list is not the whole count. -->
          <p v-if="aiLocked" class="mt-3 text-xs text-muted-foreground">{{ tx('This list only counts the readable half of the answers.') }}</p>
        </DashCard>
      </div>

      <DashCard v-if="v" id="prompts" class="mt-6" :title="tx('Questions we asked')" :subtitle="tx('Questions your customers might ask AI, and which assistants mentioned you.')">
        <div class="-mx-5 overflow-x-auto sm:-mx-6">
          <table class="w-full min-w-[640px] text-sm">
            <thead class="text-left text-xs font-bold text-muted-foreground">
              <tr class="border-b border-border">
                <th class="px-5 py-2 sm:px-6">{{ tx('Question') }}</th>
                <th v-for="e in realEngines" :key="e.id" class="px-2 py-2 text-center" :class="e.blur">{{ e.name }}</th>
                <th class="px-5 py-2 text-right sm:px-6">{{ tx('Mentioned') }}</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="q in realQuestions" :key="q.q" class="border-b border-border/60 last:border-0" :class="q.blur">
                <!-- A question that names the business gets the same small tag as on the report page. -->
                <td class="px-5 py-3 font-semibold sm:px-6">{{ q.q }} <span v-if="q.branded" class="ml-1 rounded-full bg-zinc-100 px-1.5 text-[10px] font-bold text-zinc-600">{{ tx('brand') }}</span></td>
                <td v-for="(box, i) in q.boxes" :key="i" class="px-2 py-3 text-center" :class="box === 'hidden' && 'locked-blur'">
                  <!-- No answer to this question from this assistant: a grey dash, because a cross would say it left you out. -->
                  <span v-if="box === 'none'" class="font-bold text-zinc-400" :title="tx('No answer in this scan')">–</span>
                  <span v-else class="inline-grid h-6 w-6 place-items-center rounded-full" :class="box === 'yes' ? 'bg-emerald-100 text-emerald-700' : 'bg-muted text-muted-foreground/60'"><AppIcon :name="box === 'yes' ? 'check' : 'x'" class="h-3.5 w-3.5" /></span>
                </td>
                <td class="px-5 py-3 text-right text-xs font-bold sm:px-6" :class="q.rate ? '' : 'text-muted-foreground'">{{ q.unanswered ? '–' : `${q.rate}%` }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </DashCard>

      <div class="mt-6 grid gap-6 xl:grid-cols-3">
        <DashCard v-if="v" id="perception" :title="tx('Perception')" :subtitle="tx('The tone AI used when it talked about you.')">
          <!-- A free-trial report carries made-up numbers here, blurred like the same tile of the report (the last of five). -->
          <ul class="space-y-3" :class="aiBlur(4, 5)">
            <li v-for="s in realSentiment" :key="s.label">
              <div class="flex justify-between text-sm font-semibold"><span>{{ tx(s.label) }}</span><span>{{ s.pct }}%</span></div>
              <div class="mt-1.5 h-2 overflow-hidden rounded-full bg-muted"><div class="h-full rounded-full" :class="s.tone" :style="{ width: `${s.pct}%` }" /></div>
            </li>
          </ul>
        </DashCard>
        <DashCard :title="tx('How ready is your website for AI?')" :subtitle="tx('From your latest scan.')">
          <ul class="space-y-2">
            <li v-for="c in geoChecks" :key="c.id" class="flex items-center justify-between gap-3 text-sm" :class="c.blur">
              <span class="truncate">{{ tx(c.name) }}</span>
              <span class="shrink-0 text-xs font-bold" :class="c.unmeasured ? 'text-muted-foreground' : c.status === 'good' ? 'text-emerald-600' : c.status === 'fair' ? 'text-amber-700' : 'text-rose-600'">{{ c.unmeasured ? tx('Not measured') : `${c.score}/10` }}</span>
            </li>
          </ul>
        </DashCard>
      </div>
    </template>

    <!-- No report to read: never scanned, a first scan still running, or the report could not be loaded. The card
         says which. No numbers are shown. -->
    <DashCard v-else>
      <DashNeedsScan icon="sparkle" :title="tx('We have not asked the AI assistants about {site} yet', { site: selected })" :text="tx('A full scan asks ChatGPT, Gemini, Perplexity and others about your business, then shows how often they mention you.')" />
    </DashCard>
  </div>
</template>
