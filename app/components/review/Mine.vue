<script setup lang="ts">
/**
 * Write a review (its own page, and a box in Settings): the logged-in customer's own review of us. One per person.
 * They can write it, change anything about it later (also switch between text only, photos and a video), or delete
 * it. A new review, and any change to one that is on the website, waits for our team before it is shown.
 *
 * The thank-you: when our team approves the first review of an account, 1 extra full scan credit is added to that
 * account. Once per account (see REVIEW_REWARD), which the box says in so many words before anything is written.
 * Read after the page is drawn, so the page does not wait for it.
 */
const { account } = useAuth()
const { data, status, refresh } = useMyReview()
const review = computed(() => data.value.review)
/** The account has not had its thank-you credit yet. */
// The thank-you is a scan credit, so there is none while the SEO parts are switched off (see giveReviewReward).
const gift = computed(() => SEO_FEATURES_LIVE && data.value.reward === 'open')
/** Extra credits can only be spent on a paid plan (see canUseCredits), so a trial is told when it can use this one. */
const creditWaits = computed(() => !!account.value && !canUseCredits(account.value.status, account.value.access))
/**
 * A full scan credit is spent on a full scan, and those are SEO & GEO Scan's: an account that holds AI Content
 * alone keeps the credit until that plan is added (see server/services/scan/quota.ts), and is told so.
 */
const creditNeedsScan = computed(() => !!account.value && account.value.modules.scan === null)

/** Counts saves: the form starts again from what was saved. */
const round = ref(0)
const notice = ref('')
const error = ref('')
const deleting = ref(false)

const tickets = async (wants: ReviewFileWant[]) =>
  (await $fetch<{ tickets: ReviewTicket[] }>('/api/reviews/media', { method: 'POST', body: { files: wants } })).tickets
const save = (input: ReviewInput & { consent?: true }) => $fetch('/api/reviews/mine', { method: 'PUT', body: input })
/** Writing help: the same words back in tidier sentences. Nothing is saved until the customer sends the review. */
const polish = (text: string) => $fetch<ReviewPolishAnswer>('/api/reviews/polish', { method: 'POST', body: { text } })

async function saved() {
  error.value = ''
  await refresh()
  round.value++
  notice.value = review.value?.status === 'published'
    ? tx('Your review was saved.')
    : gift.value
      ? tx('Thank you! Your review was sent. Once our team has approved it, it shows on our website and your extra full scan credit is added to your account.')
      : tx('Thank you! Your review was sent. It shows on our website once our team has approved it.')
}

async function remove() {
  if (!confirm(tx('Delete your review? Its photos and video are deleted too, and it leaves our website at once. This cannot be undone.'))) return
  deleting.value = true
  error.value = ''
  notice.value = ''
  try {
    await $fetch('/api/reviews/mine', { method: 'DELETE' })
    await refresh()
    round.value++
    notice.value = tx('Your review was deleted.')
  } catch (err) {
    error.value = apiErrorMessage(err)
  } finally {
    deleting.value = false
  }
}
</script>

<template>
  <DashCard id="review" :title="tx('Leave a review')" :subtitle="tx('Tell other business owners how PostingExpress.ai works for you. It takes about two minutes.')">
    <p v-if="notice" role="status" class="mb-4 rounded-xl bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-800">{{ notice }}</p>
    <p v-if="error" role="alert" class="mb-4 rounded-xl bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-600">{{ error }}</p>

    <p v-if="status === 'idle' || status === 'pending'" class="text-sm text-muted-foreground">{{ tx('Loading…') }}</p>
    <p v-else-if="status === 'error'" class="text-sm text-muted-foreground">
      {{ tx('Your review could not be loaded.') }} <button type="button" class="font-bold text-primary hover:underline" @click="refresh()">{{ tx('Try again') }}</button>
    </p>
    <template v-else>
      <!-- The thank-you credit and its rule, for as long as the account has not had it. -->
      <div v-if="gift" class="mb-5 flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3.5 text-amber-950">
        <span class="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-full bg-amber-400 text-white"><AppIcon name="star" class="h-4 w-4" filled /></span>
        <div class="min-w-0 text-sm">
          <p class="font-extrabold">{{ tx('Our thank-you: 1 extra full scan credit') }}</p>
          <p class="mt-1 leading-relaxed">{{ tx('It is added to your account when our team approves your review.') }}<template v-if="creditNeedsScan">{{ ' ' + tx('You can use it once {module} is part of your plan.', { module: MODULES.scan.name }) }}</template><template v-else-if="creditWaits">{{ ' ' + tx('You can use it once your paid plan has started.') }}</template></p>
          <p class="mt-1 text-xs leading-relaxed text-amber-950/75">{{ tx(REVIEW_REWARD_RULE) }}</p>
        </div>
      </div>
      <p v-if="review && !notice" class="mb-5 rounded-xl px-4 py-3 text-sm font-semibold" :class="review.status === 'published' ? 'bg-emerald-50 text-emerald-800' : 'bg-secondary text-foreground'">
        <template v-if="review.status === 'published'">{{ tx('Your review is on our website. Thank you!') }} <NuxtLinkLocale :to="`/customer-stories#review-${review.id}`" class="underline underline-offset-2">{{ tx('See it') }}</NuxtLinkLocale><template v-if="SEO_FEATURES_LIVE && !gift">{{ ' ' + tx('Your account\'s extra full scan credit has been added.') }}</template></template>
        <template v-else-if="review.status === 'pending'">{{ gift ? tx('Your review is with our team. It shows on our website once they have approved it, and your extra full scan credit is added then. You can still change it below.') : tx('Your review is with our team. It shows on our website once they have approved it. You can still change it below.') }}</template>
        <template v-else>{{ tx('Your review is not shown on our website at the moment. You can change it below and send it again.') }}</template>
        <template v-if="review.source === 'staff'">{{ ' ' + tx('Our team typed it in from the message you sent us: change anything that is not right.') }}</template>
      </p>
      <LazyReviewForm :key="`${round}-${review?.id ?? 'new'}`" :review="review" :social-photo="data.socialPhoto" :suggested-name="account?.name ?? ''" :tickets="tickets" :save="save" :polish="polish" @saved="saved">
        <template #actions="{ busy }">
          <button v-if="review" type="button" class="inline-flex h-11 items-center gap-2 rounded-full border border-border px-5 text-sm font-bold text-rose-600 transition hover:border-rose-300 hover:bg-rose-50 disabled:opacity-60" :disabled="busy || deleting" @click="remove">
            <AppIcon name="trash" class="h-4 w-4" />{{ deleting ? tx('Deleting…') : tx('Delete my review') }}
          </button>
        </template>
      </LazyReviewForm>
    </template>
  </DashCard>
</template>
