<script setup lang="ts">
// The idea of a campaign (pages/app/campaigns/[id].vue): one for each of the four kinds, and one of them is chosen.
// The promotional one stays closed until a person who may approve posts confirms the offer: the AI never makes one up.
const props = defineProps<{
  campaign: Campaign
  base: string
  mayPost: boolean
  /** Is there anything to write about: words of the owner, or the report on the photos? */
  subject: boolean
  busy: string
  run: (key: string, fn: () => Promise<unknown>, done: string) => Promise<boolean>
}>()
const emit = defineEmits<{ typed: [is: boolean] }>()
const { can } = useCan()
const mayConfirm = computed(() => can('posts.approve') && !props.campaign.brand.archived)
const now = useNow()
const job = computed(() => props.campaign.ai.jobs.ideas)
const thinking = computed(() => job.value?.status === 'running')
const offer = computed(() => props.campaign.offer)
/** Over in every country we write for. The server asks the same. */
const ended = computed(() => !!offer.value && offerOver(offer.value.ends, 'TH', now.value))

interface Shown { idea: CampaignIdea; at: number }
const kinds = computed(() => CAMPAIGN_TYPES.map((type) => {
  const at = props.campaign.ideas.findIndex(i => i.type === type.id)
  return { ...type, shown: at < 0 ? null : { idea: props.campaign.ideas[at]!, at } as Shown, closed: type.id === 'promotional' && (!offer.value || ended.value) }
}))
/** Ideas from before the four kinds. */
const older = computed<Shown[]>(() => props.campaign.ideas.flatMap((idea, at) => idea.type ? [] : [{ idea, at }]))
const mayAsk = computed(() => props.mayPost && props.campaign.ai.ready && props.campaign.ai.left.ideas > 0 && props.subject)

const choose = (idea: number | null) => props.run('idea', () => $fetch(props.base, { method: 'PATCH', body: { idea } }), '')
const suggest = (type: CampaignType | null) => {
  if (!type && props.campaign.ideas.length && !confirm(tx('New ideas take the place of these. Continue?'))) return
  return props.run('ideas', () => $fetch(`${props.base}/ideas`, { method: 'POST', body: { type } }), '')
}

// ---------- The offer ----------
const form = reactive({ open: false, text: '', ends: '', confirmed: false })
const openOffer = () => Object.assign(form, { open: true, text: offer.value?.text ?? '', ends: offer.value?.ends ?? '', confirmed: false })
watch(() => form.open, is => emit('typed', is))
async function saveOffer() {
  const body = { text: form.text, ends: form.ends, confirmed: form.confirmed }
  if (await props.run('offer', async () => {
    const parsed = campaignOfferSchema.safeParse(body)
    if (!parsed.success) throw new UploadProblem(tx(parsed.error.issues[0]!.message))
    await $fetch(`${props.base}/offer`, { method: 'PUT', body })
  }, tx('Your offer is confirmed.'))) form.open = false
}
const removeOffer = () => {
  if (confirm(tx('Take this offer back? Promotional posts that are not out yet can then not be approved.'))) return props.run('offer', () => $fetch(`${props.base}/offer`, { method: 'DELETE' }), tx('The offer was taken back.'))
}
/** The last day is a day, not a moment: it is the same in every time zone. */
const day = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString(uiTag(), { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })

const label = 'text-xs font-bold text-muted-foreground'
const field = 'mt-1.5 w-full rounded-xl border border-border bg-white px-3.5 text-sm outline-none focus:border-primary disabled:opacity-70'
const small = 'inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-xs font-bold hover:bg-muted disabled:opacity-60'
const main = 'inline-flex h-9 items-center gap-1.5 rounded-full bg-primary px-4 text-xs font-bold text-white disabled:opacity-50'
const second = 'inline-flex h-11 items-center gap-2 rounded-full border border-border bg-white px-5 text-sm font-bold hover:border-primary hover:text-primary disabled:opacity-60'
const TONES: Record<CampaignType, string> = { introduction: 'bg-violet-100 text-violet-800', educational: 'bg-sky-100 text-sky-800', lifestyle: 'bg-emerald-100 text-emerald-800', promotional: 'bg-amber-100 text-amber-900' }
</script>

<template>
  <DashCard :title="tx('4. The idea')" :subtitle="tx('Optional. Choose one of four kinds. Without one, the posts follow what you wrote above.')">
    <p v-if="job?.status === 'failed'" role="alert" class="mb-3 text-sm font-semibold text-rose-600">{{ tx(job.error ?? 'Something went wrong while the AI was working. Please try again.') }}</p>
    <p v-if="thinking" class="flex items-center gap-3 text-sm text-muted-foreground"><span class="h-5 w-5 shrink-0 animate-spin rounded-full border-2 border-primary/30 border-t-primary" aria-hidden="true" />{{ tx('Thinking of ideas… This takes about half a minute.') }}</p>
    <template v-else>
      <div role="radiogroup" :aria-label="tx('4. The idea')" class="grid gap-3 md:grid-cols-2">
        <section v-for="k in kinds" :key="k.id" class="flex flex-col rounded-2xl border p-4 text-sm [overflow-wrap:anywhere]" :class="k.shown && campaign.idea === k.shown.at ? 'border-primary bg-secondary' : 'border-border bg-white'">
          <h3><span class="inline-block rounded-full px-2.5 py-0.5 text-[11px] font-bold" :class="TONES[k.id]">{{ tx(k.label) }}</span></h3>

          <template v-if="k.id === 'promotional'">
            <form v-if="form.open" class="mt-3 space-y-3 rounded-xl bg-muted/40 p-3" novalidate @submit.prevent="saveOffer">
              <label class="block"><span :class="label">{{ tx('What is the offer?') }}</span>
                <textarea v-model="form.text" rows="3" :maxlength="MAX_OFFER" :disabled="!!busy" :placeholder="tx('e.g. Buy two candles and get the third one free, in our shop only.')" :class="field" class="py-2.5" /></label>
              <label class="block"><span :class="label">{{ tx('Last day') }} {{ tx('(optional)') }}</span>
                <input v-model="form.ends" type="date" :disabled="!!busy" :class="field" class="h-11"></label>
              <label class="flex items-start gap-2.5"><input v-model="form.confirmed" type="checkbox" :disabled="!!busy" class="mt-0.5 h-4 w-4 shrink-0 accent-primary"><span class="font-semibold">{{ tx('This offer is real, and we will keep to it.') }}</span></label>
              <div class="flex flex-wrap gap-2">
                <button type="submit" :disabled="!!busy || !form.confirmed" :class="main">{{ busy === 'offer' ? tx('Saving…') : tx('Confirm the offer') }}</button>
                <button type="button" :disabled="!!busy" :class="small" class="text-muted-foreground" @click="form.open = false">{{ tx('Cancel') }}</button>
              </div>
            </form>
            <div v-else-if="offer" class="mt-3 rounded-xl px-3 py-2.5" :class="ended ? 'bg-rose-50' : 'bg-amber-50'">
              <p class="whitespace-pre-line font-semibold">{{ offer.text }}</p>
              <p v-if="ended" role="alert" class="mt-0.5 text-xs font-semibold text-rose-700">{{ tx('This offer ended on {day}.', { day: day(offer.ends!) }) }}</p>
              <p v-else class="mt-0.5 text-xs text-amber-900">{{ offer.ends ? tx('Confirmed. Last day: {day}', { day: day(offer.ends) }) : tx('Confirmed. No last day.') }}</p>
              <div v-if="mayConfirm" class="-ml-3 mt-1 flex flex-wrap">
                <button type="button" :disabled="!!busy" :class="small" @click="openOffer">{{ tx('Change the offer') }}</button>
                <button type="button" :disabled="!!busy" :class="small" class="text-muted-foreground" @click="removeOffer">{{ tx('Take it back') }}</button>
              </div>
            </div>
            <template v-else>
              <p class="mt-3 text-muted-foreground">{{ tx('This kind needs an offer that you confirm. The AI never makes one up.') }}</p>
              <p v-if="mayConfirm" class="mt-3"><button type="button" :disabled="!!busy" :class="main" @click="openOffer">{{ tx('Add your offer') }}</button></p>
              <p v-else class="mt-2 text-xs text-muted-foreground">{{ tx('Someone who may approve posts has to confirm it.') }}</p>
            </template>
          </template>

          <label v-if="k.shown" class="mt-3 flex flex-1 flex-col" :class="k.closed || !mayPost ? 'opacity-60' : 'cursor-pointer'">
            <span class="flex items-start gap-2 font-bold"><input type="radio" name="idea" class="mt-0.5 h-4 w-4 shrink-0 accent-primary" :disabled="k.closed || !mayPost || !!busy" :checked="campaign.idea === k.shown.at" @change="choose(k.shown.at)">{{ k.shown.idea.title }}</span>
            <span class="mt-2">{{ k.shown.idea.angle }}</span>
            <span class="mt-2 text-xs text-muted-foreground">{{ k.shown.idea.why }}</span>
            <span v-if="k.shown.idea.facts.length" class="mt-2 text-xs text-muted-foreground"><span class="font-semibold text-foreground">{{ tx('Uses from your facts') }}</span>: {{ k.shown.idea.facts.join(' · ') }}</span>
          </label>
          <p v-else-if="k.id !== 'promotional'" class="mt-3 flex-1 text-muted-foreground">{{ tx(k.about) }}</p>
          <p v-if="k.shown && k.id === 'educational'" class="mt-2 text-xs text-amber-800">{{ tx('This kind may use common knowledge. Check that it is right before you approve it.') }}</p>

          <p v-if="mayPost && campaign.ai.ready && !k.closed && !form.open && (k.shown || campaign.ideas.length || k.id === 'promotional')" class="-ml-3 mt-2">
            <button type="button" :disabled="!!busy || !mayAsk" :class="small" @click="suggest(k.id)"><AppIcon :name="k.shown ? 'refresh' : 'sparkle'" class="h-3.5 w-3.5" />{{ k.shown ? tx('Another one') : tx('Suggest one') }}</button>
          </p>
        </section>

        <label v-for="o in older" :key="o.at" class="flex cursor-pointer flex-col rounded-2xl border p-4 text-sm [overflow-wrap:anywhere]" :class="campaign.idea === o.at ? 'border-primary bg-secondary' : 'border-border bg-white'">
          <span class="flex items-start gap-2 font-bold"><input type="radio" name="idea" class="mt-0.5 h-4 w-4 shrink-0 accent-primary" :disabled="!mayPost || !!busy" :checked="campaign.idea === o.at" @change="choose(o.at)">{{ o.idea.title }}</span>
          <span class="mt-2">{{ o.idea.angle }}</span>
        </label>
      </div>
      <div v-if="mayPost" class="mt-4 flex flex-wrap items-center gap-2">
        <button v-if="campaign.ai.ready" type="button" :disabled="!!busy || !mayAsk" :class="second" @click="suggest(null)"><AppIcon name="sparkle" class="h-4 w-4" />{{ campaign.ideas.length ? tx('Suggest other ideas') : tx('Suggest ideas') }}</button>
        <button v-if="campaign.idea !== null" type="button" :disabled="!!busy" class="inline-flex h-11 items-center rounded-full px-4 text-sm font-bold text-muted-foreground hover:bg-muted" @click="choose(null)">{{ tx('Use no idea') }}</button>
      </div>
    </template>
  </DashCard>
</template>
