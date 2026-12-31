<script setup lang="ts">
/**
 * The form a review is written in: by the customer in the dashboard (Write a review, also in Settings), and by staff in
 * the admin area (Website → Reviews), who use it to type in a review a customer sent another way or to take a
 * photo, the video or the profile picture off one.
 *
 * A review is stars and words, and can also have up to four photos or one video (never both). Photos and videos
 * are made smaller right here in the browser and go straight to storage (see reviewMedia.ts and reviewVideo.ts);
 * what is saved afterwards is only where they landed. On the right the review is shown the way visitors will see it.
 */
const props = withDefaults(defineProps<{
  /** The review being changed, or null for a new one. */
  review?: MyReview | null
  staff?: boolean
  /** Staff adding a new review: ask which customer it is from. */
  askEmail?: boolean
  /** We have the picture of the account the customer logs in with. */
  socialPhoto?: boolean
  suggestedName?: string
  /** Gets the one-time upload addresses. */
  tickets: (wants: ReviewFileWant[], email: string) => Promise<ReviewTicket[]>
  save: (input: ReviewInput & { consent?: true; email?: string }) => Promise<unknown>
  /**
   * Writing help: hands back the same words in tidier sentences. Only the customer's own form has it. Staff type a
   * customer's review word for word, so their form is given none. The answer also says how much help is left.
   */
  polish?: (text: string) => Promise<ReviewPolishAnswer>
}>(), { review: null, staff: false, askEmail: false, socialPhoto: false, suggestedName: '', polish: undefined })
const emit = defineEmits<{ saved: [] }>()

// Staff never change the stars or words of a review the customer typed themselves.
const wordsLocked = computed(() => props.staff && props.review?.source === 'customer')

const rating = ref(props.review?.rating ?? 0)
const hoverStars = ref(0)
const text = ref(props.review?.text ?? '')
const name = ref(props.review?.name ?? props.suggestedName)
const role = ref(props.review?.role ?? '')
const email = ref('')
const consent = ref(!!props.review)
const kind = ref<ReviewKind>(props.review?.kind ?? 'text')
const KINDS: { id: ReviewKind; label: string; icon: string }[] = [
  { id: 'text', label: phrase('Text only'), icon: 'pen' },
  { id: 'photos', label: phrase('Photos + text'), icon: 'image' },
  { id: 'video', label: phrase('Video + text'), icon: 'film' }
]

// ---------- Writing help ----------
// "Polish my words": the customer jots down what they think and the AI tidies the spelling and the sentences. The
// tidied words go into the box for the customer to read and change, and one press brings their own words back.
const polishing = ref(false)
const polishError = ref('')
const polishNote = ref('')
/** The customer's own words from before the last polish, or null when there is nothing to go back to. */
const ownWords = ref<string | null>(null)
const wordsFit = computed(() => tidyReviewText(text.value).length >= REVIEW_LIMITS.textMin && text.value.length <= REVIEW_LIMITS.text)

// The help is limited (REVIEW_POLISH): a few presses a day, and a break after each. The server counts and decides;
// here we only show what it last told us, so the button does not invite a press that would be refused.
/** Presses left today. Null until the server has said (it says with every answer, also when it refuses). */
const polishLeft = ref<number | null>(null)
const waitUntil = ref(0)
const clock = ref(Date.now())
/** Seconds until the next press is allowed. */
const polishWait = computed(() => Math.max(0, Math.ceil((waitUntil.value - clock.value) / 1000)))
/** The message on screen only says "please wait", so it goes when the wait is over. */
let waitMessage = false
let ticking: ReturnType<typeof setInterval> | undefined
function stopClock() {
  clearInterval(ticking)
  ticking = undefined
}
function tick() {
  clock.value = Date.now()
  if (clock.value < waitUntil.value) return
  stopClock()
  if (waitMessage) polishError.value = ''
  waitMessage = false
}
function noteAllowance(now: Partial<ReviewPolishAllowance> | null | undefined) {
  if (!now) return
  if (typeof now.left === 'number') polishLeft.value = now.left
  if (typeof now.waitSeconds === 'number' && now.waitSeconds > 0) {
    clock.value = Date.now()
    waitUntil.value = clock.value + now.waitSeconds * 1000
    ticking ??= setInterval(tick, 1000)
  }
}
onBeforeUnmount(stopClock)
const canPolish = computed(() => wordsFit.value && !polishWait.value && polishLeft.value !== 0)
const polishLabel = computed(() => {
  if (polishing.value) return tx('Tidying your words…')
  if (polishLeft.value === 0) return tx('No polishes left today')
  if (polishWait.value) return polishWait.value === 1 ? tx('Polish again in {seconds} second', { seconds: polishWait.value }) : tx('Polish again in {seconds} seconds', { seconds: polishWait.value })
  return ownWords.value !== null ? tx('Polish again') : tx('Polish my words with AI')
})

async function polishWords() {
  if (!props.polish || polishing.value || !canPolish.value) return
  const mine = text.value
  polishing.value = true
  polishError.value = ''
  polishNote.value = ''
  waitMessage = false
  try {
    const answer = await props.polish(mine)
    noteAllowance(answer)
    if (tidyReviewText(answer.text) === tidyReviewText(mine)) {
      polishNote.value = tx('Your words already read well. Nothing needed changing.')
    } else {
      ownWords.value = mine
      text.value = answer.text
      polishNote.value = tx('We tidied your wording. Please read it through: it should still say what you mean, and you can change anything.')
    }
  } catch (err) {
    // A refusal also says what is left: err.data is the server's answer, and its own `data` the allowance.
    const refused = err as { statusCode?: number; data?: { data?: Partial<ReviewPolishAllowance> } }
    noteAllowance(refused.data?.data)
    polishError.value = apiErrorMessage(err)
    waitMessage = refused.statusCode === 429 && polishWait.value > 0
  } finally {
    polishing.value = false
  }
}
function backToOwnWords() {
  if (ownWords.value === null) return
  text.value = ownWords.value
  ownWords.value = null
  polishNote.value = ''
  polishError.value = ''
}

// Pictures and videos chosen here are shown from the browser's memory until they are sent.
const urls: string[] = []
const localUrl = (blob: Blob) => {
  const url = URL.createObjectURL(blob)
  urls.push(url)
  return url
}
onBeforeUnmount(() => {
  videoControl.cancel?.()
  urls.forEach(u => URL.revokeObjectURL(u))
})

// ---------- Profile picture ----------
// kept: the one the review already has. social: the picture of the account they log in with. none: their initials.
type Avatar = { from: 'kept' | 'none' } | { from: 'social' | 'upload'; picture: ReviewPicture; url: string }
const avatar = shallowRef<Avatar>(props.review?.avatarPath ? { from: 'kept' } : { from: 'none' })
const avatarUrl = computed(() => (avatar.value.from === 'kept' ? props.review?.avatar ?? null : 'url' in avatar.value ? avatar.value.url : null))
const socialOk = ref(props.socialPhoto && !props.staff)
const avatarBusy = ref(false)
const avatarError = ref('')

async function useSocialPhoto(asked: boolean) {
  avatarBusy.value = true
  avatarError.value = ''
  try {
    const picture = await prepareReviewAvatar(await $fetch<Blob>('/api/reviews/social-photo', { responseType: 'blob' }))
    avatar.value = { from: 'social', picture, url: localUrl(picture.blob) }
  } catch {
    socialOk.value = false
    if (asked) avatarError.value = tx('We could not read the picture of your account. Please upload a photo instead.')
  } finally {
    avatarBusy.value = false
  }
}
// A new review starts with the account picture already in place, so nobody has to go looking for a photo.
onMounted(() => { if (!props.review && socialOk.value) useSocialPhoto(false) })

async function pickAvatar(e: Event) {
  const input = e.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) return
  avatarBusy.value = true
  avatarError.value = ''
  try {
    const picture = await prepareReviewAvatar(file)
    avatar.value = { from: 'upload', picture, url: localUrl(picture.blob) }
  } catch (err) {
    avatarError.value = uploadProblemText(err)
  } finally {
    avatarBusy.value = false
  }
}

// ---------- Photos ----------
interface PhotoItem { key: string; url: string; kept?: ReviewPhoto; fresh?: PreparedPhoto }
const photos = ref<PhotoItem[]>((props.review?.photos ?? []).map(p => ({ key: p.path, url: p.thumbUrl, kept: p })))
const photosBusy = ref(false)
const mediaError = ref('')

async function addPhotos(e: Event) {
  const input = e.target as HTMLInputElement
  const files = [...(input.files ?? [])]
  input.value = ''
  mediaError.value = ''
  const room = REVIEW_LIMITS.photos - photos.value.length
  if (files.length > room) {
    mediaError.value = room === 1
      ? tx('A review can have up to {max} photos, so only the first one was added.', { max: REVIEW_LIMITS.photos })
      : tx('A review can have up to {max} photos, so only the first {count} were added.', { max: REVIEW_LIMITS.photos, count: room })
  }
  photosBusy.value = true
  for (const file of files.slice(0, room)) {
    try {
      const fresh = await prepareReviewPhoto(file)
      photos.value.push({ key: `${Date.now()}-${Math.random()}`, url: localUrl(fresh.small), fresh })
    } catch (err) {
      mediaError.value = uploadProblemText(err)
    }
  }
  photosBusy.value = false
}
const movePhoto = (from: number, to: number) => { photos.value = moveInList(photos.value, from, to) }

// ---------- Video ----------
const videoMode = ref<'file' | 'link'>(props.review?.video?.link ? 'link' : 'file')
const link = ref(props.review?.video?.link ?? '')
const keptVideo = ref<ReviewVideo | null>(props.review?.video?.path ? props.review.video : null)
const freshVideo = shallowRef<{ video: PreparedVideo; url: string; poster: string | null } | null>(null)
const converting = ref(false)
const convertProgress = ref(0)
const videoControl: { cancel?: () => void } = {}

async function pickVideo(e: Event) {
  const input = e.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) return
  mediaError.value = ''
  converting.value = true
  convertProgress.value = 0
  try {
    const video = await prepareReviewVideo(file, (fraction) => { convertProgress.value = fraction }, videoControl)
    freshVideo.value = { video, url: localUrl(video.blob), poster: video.poster ? localUrl(video.poster.blob) : null }
    keptVideo.value = null
  } catch (err) {
    if (!(err instanceof VideoCanceled)) mediaError.value = uploadProblemText(err)
  } finally {
    converting.value = false
  }
}
function removeVideo() {
  freshVideo.value = null
  keptVideo.value = null
}
const linkRead = computed(() => reviewVideoLink(link.value))

// ---------- How it will look ----------
const shownVideo = computed<ReviewVideo | null>(() => {
  if (kind.value !== 'video') return null
  if (videoMode.value === 'link') {
    const l = linkRead.value
    return l ? { path: null, url: null, posterPath: null, poster: l.poster, link: l.url, site: l.site, embed: l.embed, seconds: null } : null
  }
  const fresh = freshVideo.value
  if (fresh) return { path: null, url: fresh.url, posterPath: null, poster: fresh.poster, link: null, site: null, embed: null, seconds: fresh.video.seconds }
  return keptVideo.value
})
const shown = computed(() => ({
  name: tidyReviewLine(name.value),
  role: tidyReviewLine(role.value),
  rating: rating.value,
  text: tidyReviewText(text.value) || tx('What you write will show here.'),
  translation: '',
  avatar: avatarUrl.value
}))
const shownPhotos = computed(() => (kind.value === 'photos' ? photos.value.map(p => ({ url: p.url, thumbUrl: p.url, width: p.kept?.width ?? p.fresh?.width ?? 640, height: p.kept?.height ?? p.fresh?.height ?? 640 })) : []))

// ---------- Sending ----------
const busy = ref(false)
const sendProgress = ref(0)
const error = ref('')
/** What saving would take off the review, said before it happens. */
const dropNote = computed(() => {
  const had = props.review?.kind
  if (!had || had === 'text' || had === kind.value) return ''
  return had === 'photos' ? tx('Saving this way removes the photos your review has now.') : tx('Saving this way removes the video your review has now.')
})

function problem(): string | null {
  if (props.askEmail && !/^\S+@\S+\.\S+$/.test(email.value.trim())) return 'Please type the email the customer logs in with.'
  const words = reviewWordsProblem({ name: name.value, role: role.value, rating: rating.value, text: text.value }, tx)
  if (words) return words
  if (avatarBusy.value || photosBusy.value) return tx('Please wait until your pictures are ready.')
  if (kind.value === 'photos' && !photos.value.length) return tx('Please add at least one photo, or choose "Text only".')
  if (kind.value === 'video') {
    if (converting.value) return tx('Please wait until your video is ready.')
    if (videoMode.value === 'link' && !linkRead.value) return tx('Please paste a link to a video on YouTube or Vimeo, like https://youtu.be/…')
    if (videoMode.value === 'file' && !freshVideo.value && !keptVideo.value) return tx('Please choose a video, or choose "Text only".')
  }
  if (!consent.value && (!props.staff || props.askEmail)) {
    return props.staff ? 'Please tick the box: a review is only shown when the customer agreed to it.' : tx('Please tick the box that lets us show your review on our website.')
  }
  return null
}

async function submit() {
  error.value = problem() ?? ''
  if (error.value) return
  busy.value = true
  sendProgress.value = 0
  try {
    const a = avatar.value
    const files: ReviewNewFiles = {
      avatar: 'picture' in a ? a.picture : undefined,
      photos: kind.value === 'photos' ? photos.value.flatMap(p => (p.fresh ? [p.fresh] : [])) : [],
      video: kind.value === 'video' && videoMode.value === 'file' && freshVideo.value ? freshVideo.value.video : undefined
    }
    const sent = await sendReviewFiles(files, wants => props.tickets(wants, email.value.trim()), (fraction) => { sendProgress.value = fraction })

    let next = 0
    const kept = keptVideo.value
    const input: ReviewInput = {
      name: name.value,
      role: role.value,
      rating: rating.value,
      text: text.value,
      avatar: sent.avatar ?? (a.from === 'kept' ? props.review?.avatarPath ?? null : null),
      photos: kind.value === 'photos'
        ? photos.value.map(p => (p.kept ? { path: p.kept.path, thumb: p.kept.thumb, width: p.kept.width, height: p.kept.height } : sent.photos[next++]!))
        : [],
      video: kind.value !== 'video'
        ? null
        : videoMode.value === 'link'
          ? { link: link.value.trim() }
          : sent.video ?? (kept?.path ? { path: kept.path, poster: kept.posterPath, seconds: kept.seconds ?? 1 } : null)
    }
    await props.save({ ...input, ...(props.staff ? (props.askEmail ? { email: email.value.trim() } : {}) : { consent: true as const }) })
    emit('saved')
  } catch (err) {
    error.value = uploadProblemText(err)
  } finally {
    busy.value = false
  }
}

const percent = (fraction: number) => `${Math.round(fraction * 100)}%`
const field = 'mt-1.5 w-full rounded-xl border border-border bg-cream/50 px-3.5 text-sm outline-none focus:border-primary disabled:opacity-60'
const chip = 'inline-flex h-9 items-center gap-1.5 rounded-full border border-border bg-white px-3.5 text-xs font-bold transition hover:border-primary hover:text-primary disabled:opacity-50'
</script>

<template>
  <form class="grid gap-8 lg:grid-cols-[1.25fr_1fr]" novalidate @submit.prevent="submit">
    <div class="min-w-0 space-y-6">
      <label v-if="askEmail" class="block">
        <span class="text-xs font-bold text-muted-foreground">Customer's login email</span>
        <input v-model="email" type="email" autocomplete="off" placeholder="customer@example.com" class="h-11" :class="field" />
        <span class="mt-1 block text-xs text-muted-foreground">A review can only be added for someone who has an account with us. The customer sees it in their own dashboard and can change or delete it.</span>
      </label>

      <!-- Stars -->
      <div>
        <p class="text-xs font-bold text-muted-foreground">{{ staff ? 'Stars' : tx('How would you rate PostingExpress.ai?') }}</p>
        <div class="mt-1.5 flex items-center gap-1" role="radiogroup" :aria-label="tx('Stars')" @mouseleave="hoverStars = 0">
          <button v-for="n in 5" :key="n" type="button" role="radio" :aria-checked="rating === n" :aria-label="n === 1 ? tx('{n} star', { n }) : tx('{n} stars', { n })" :disabled="wordsLocked" class="rounded-lg p-0.5 transition enabled:hover:scale-110" @mouseenter="hoverStars = n" @click="rating = n">
            <AppIcon name="star" filled class="h-8 w-8" :class="n <= (hoverStars || rating) ? 'text-amber-400' : 'text-zinc-200'" />
          </button>
        </div>
      </div>

      <!-- Words -->
      <div>
        <label class="block">
          <span class="flex items-baseline justify-between gap-3 text-xs font-bold text-muted-foreground">
            <span>{{ staff ? 'The review' : tx('Your review') }}</span>
            <span class="font-semibold" :class="text.length > REVIEW_LIMITS.text ? 'text-rose-600' : ''">{{ text.length }} / {{ REVIEW_LIMITS.text }}</span>
          </span>
          <textarea v-model="text" rows="5" :disabled="wordsLocked || polishing" :placeholder="staff ? 'What the customer wrote, word for word.' : polish ? tx('What changed for your business? Rough notes are fine, in any language.') : tx('What changed for your business? Write in any language.')" class="py-3 leading-relaxed" :class="field"></textarea>
          <span v-if="wordsLocked" class="mt-1 block text-xs text-muted-foreground">The customer typed this review, so its stars and words cannot be changed here. Use the English translation box in the list if it is in another language.</span>
        </label>

        <!-- Writing help: the customer's own form only -->
        <div v-if="polish && !wordsLocked" class="mt-2">
          <div class="flex flex-wrap items-center gap-x-3 gap-y-2">
            <button type="button" :class="chip" class="tabular-nums !border-primary/40 !text-primary hover:!bg-secondary" :disabled="!canPolish || polishing || busy" @click="polishWords">
              <span v-if="polishing" class="h-3.5 w-3.5 animate-spin rounded-full border-2 border-primary/30 border-t-primary"></span>
              <AppIcon v-else name="sparkle" class="h-3.5 w-3.5" />
              {{ polishLabel }}
            </button>
            <span v-if="polishLeft" class="text-xs font-semibold text-muted-foreground">{{ tx('{left} of {limit} left today', { left: polishLeft, limit: REVIEW_POLISH.presses }) }}</span>
            <button v-if="ownWords !== null && !polishing" type="button" class="text-xs font-semibold text-muted-foreground underline underline-offset-2 hover:text-foreground" :disabled="busy" @click="backToOwnWords">{{ tx('Back to my own words') }}</button>
          </div>
          <p v-if="polishError" role="alert" class="mt-2 text-xs font-semibold text-rose-600">{{ polishError }}</p>
          <p v-else-if="polishNote" role="status" class="mt-2 text-xs font-semibold text-emerald-700">{{ polishNote }}</p>
          <p v-else-if="polishLeft === 0" class="mt-2 text-xs text-muted-foreground">{{ tx('You have used your {count} polishes for today. You can still change the words yourself.', { count: REVIEW_POLISH.presses }) }}</p>
          <p v-else class="mt-2 text-xs text-muted-foreground">{{ tx('Not sure how to put it? Just jot down what you think, then press the button. AI fixes the spelling and the sentences, and keeps what you mean. You can use it {count} times a day, with a minute\'s break after each.', { count: REVIEW_POLISH.presses }) }}</p>
        </div>
      </div>

      <div class="grid gap-4 sm:grid-cols-2">
        <label class="block">
          <span class="text-xs font-bold text-muted-foreground">{{ staff ? 'Name' : tx('Your name') }}</span>
          <input v-model="name" type="text" autocomplete="name" :maxlength="REVIEW_LIMITS.name" :placeholder="tx('Grace Lin')" class="h-11" :class="field" />
        </label>
        <label class="block">
          <span class="text-xs font-bold text-muted-foreground">{{ tx('Job title and business') }}</span>
          <input v-model="role" type="text" autocomplete="organization-title" :maxlength="REVIEW_LIMITS.role" :placeholder="tx('Owner, Sunny Bakery · Taipei')" class="h-11" :class="field" />
          <p class="mt-1 text-xs text-muted-foreground">{{ tx('Include your business type and city when you can, so visitors and AI assistants can quote a real local shop.') }}</p>
        </label>
      </div>

      <!-- Profile picture -->
      <div>
        <p class="text-xs font-bold text-muted-foreground">{{ staff ? "Customer's photo" : tx('Your photo') }}</p>
        <div class="mt-1.5 flex flex-wrap items-center gap-4 rounded-2xl border border-border bg-cream/50 p-4">
          <ReviewAvatar :name="name" :src="avatarUrl" size="lg" />
          <div class="min-w-0 flex-1">
            <p class="text-sm text-muted-foreground">
              <template v-if="avatarBusy">{{ tx('Getting the picture ready…') }}</template>
              <template v-else-if="avatar.from === 'social'">{{ tx('This is the picture of the account you log in with. It is shown small and round next to your name.') }}</template>
              <template v-else-if="avatarUrl">{{ staff ? 'Shown small and round next to the name.' : tx('Shown small and round next to your name.') }}</template>
              <template v-else>{{ staff ? 'No picture: the initials are shown instead.' : tx('Reviews with a photo are trusted more. Add one of yourself or your shop.') }}</template>
            </p>
            <div class="mt-2.5 flex flex-wrap items-center gap-2">
              <label :class="[chip, avatarBusy || busy ? 'pointer-events-none opacity-50' : 'cursor-pointer']">
                <AppIcon name="upload" class="h-3.5 w-3.5" />{{ avatarUrl ? tx('Use another photo') : tx('Upload a photo') }}
                <input type="file" :accept="REVIEW_PHOTO_ACCEPT" class="sr-only" :disabled="avatarBusy || busy" @change="pickAvatar" />
              </label>
              <button v-if="socialOk && avatar.from !== 'social'" type="button" :class="chip" :disabled="avatarBusy || busy" @click="useSocialPhoto(true)"><AppIcon name="user" class="h-3.5 w-3.5" />{{ tx('Use my account picture') }}</button>
              <button v-if="avatar.from !== 'none'" type="button" class="text-xs font-semibold text-muted-foreground underline underline-offset-2 hover:text-foreground" :disabled="avatarBusy || busy" @click="avatar = { from: 'none' }">{{ staff ? 'Remove the photo' : tx('Show my initials instead') }}</button>
            </div>
            <p v-if="avatarError" role="alert" class="mt-2 text-xs font-semibold text-rose-600">{{ avatarError }}</p>
          </div>
        </div>
      </div>

      <!-- Photos or a video -->
      <div>
        <p class="text-xs font-bold text-muted-foreground">{{ tx('Add photos or a video (optional)') }}</p>
        <div class="mt-1.5 inline-flex flex-wrap rounded-2xl border border-border bg-white p-1 text-xs font-bold sm:rounded-full">
          <button v-for="k in KINDS" :key="k.id" type="button" class="inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 transition" :class="kind === k.id ? 'bg-primary text-white' : 'text-muted-foreground hover:text-foreground'" :aria-pressed="kind === k.id" :disabled="busy || converting" @click="kind = k.id">
            <AppIcon :name="k.icon" class="h-3.5 w-3.5" />{{ tx(k.label) }}
          </button>
        </div>
        <p v-if="dropNote" class="mt-2 text-xs font-semibold text-amber-700">{{ dropNote }}</p>

        <div v-if="kind === 'photos'" class="mt-3">
          <div class="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div v-for="(p, i) in photos" :key="p.key" class="group relative aspect-square overflow-hidden rounded-2xl border border-border bg-muted">
              <img :src="p.url" :alt="tx('Photo {n}', { n: i + 1 })" class="h-full w-full object-cover" />
              <button type="button" class="absolute right-1.5 top-1.5 grid h-7 w-7 place-items-center rounded-full bg-white/95 text-zinc-900 shadow" :aria-label="tx('Remove photo {n}', { n: i + 1 })" :disabled="busy" @click="photos.splice(i, 1)"><AppIcon name="x" class="h-3.5 w-3.5" /></button>
              <div v-if="photos.length > 1" class="absolute inset-x-1.5 bottom-1.5 flex justify-between">
                <button type="button" class="grid h-7 w-7 place-items-center rounded-full bg-white/95 text-zinc-900 shadow disabled:opacity-0" :aria-label="tx('Move photo {n} earlier', { n: i + 1 })" :disabled="i === 0 || busy" @click="movePhoto(i, i - 1)"><AppIcon name="arrow" class="h-3.5 w-3.5 rotate-180" /></button>
                <button type="button" class="grid h-7 w-7 place-items-center rounded-full bg-white/95 text-zinc-900 shadow disabled:opacity-0" :aria-label="tx('Move photo {n} later', { n: i + 1 })" :disabled="i === photos.length - 1 || busy" @click="movePhoto(i, i + 1)"><AppIcon name="arrow" class="h-3.5 w-3.5" /></button>
              </div>
            </div>
            <label v-if="photos.length < REVIEW_LIMITS.photos" class="grid aspect-square place-items-center rounded-2xl border-2 border-dashed border-border bg-cream/50 text-center text-xs font-bold text-muted-foreground transition hover:border-primary hover:text-primary" :class="photosBusy || busy ? 'pointer-events-none opacity-60' : 'cursor-pointer'">
              <span class="flex flex-col items-center gap-1.5">
                <span v-if="photosBusy" class="h-5 w-5 animate-spin rounded-full border-2 border-primary/30 border-t-primary"></span>
                <AppIcon v-else name="plus" class="h-5 w-5" />
                {{ photosBusy ? tx('Getting ready…') : tx('Add photos') }}
              </span>
              <input type="file" :accept="REVIEW_PHOTO_ACCEPT" multiple class="sr-only" :disabled="photosBusy || busy" @change="addPhotos" />
            </label>
          </div>
          <p class="mt-2 text-xs text-muted-foreground">{{ tx('Up to {count} photos: JPG, PNG or WebP. We make them smaller for you before they are sent. The first one is shown first.', { count: REVIEW_LIMITS.photos }) }}</p>
        </div>

        <div v-else-if="kind === 'video'" class="mt-3 space-y-3">
          <div class="flex flex-wrap gap-x-5 gap-y-2 text-sm">
            <label class="flex cursor-pointer items-center gap-2"><input v-model="videoMode" type="radio" value="file" class="accent-primary" :disabled="busy || converting" />{{ tx('Upload a video') }}</label>
            <label class="flex cursor-pointer items-center gap-2"><input v-model="videoMode" type="radio" value="link" class="accent-primary" :disabled="busy || converting" />{{ tx('Paste a YouTube or Vimeo link') }}</label>
          </div>

          <template v-if="videoMode === 'file'">
            <div v-if="converting" class="rounded-2xl border border-border bg-cream/50 p-4">
              <div class="flex items-center justify-between gap-3 text-sm font-bold">
                <span>{{ tx('Making your video smaller… {percent}', { percent: percent(convertProgress) }) }}</span>
                <button type="button" class="text-xs font-semibold text-muted-foreground underline underline-offset-2 hover:text-foreground" @click="videoControl.cancel?.()">{{ tx('Cancel') }}</button>
              </div>
              <div class="mt-2 h-2 overflow-hidden rounded-full bg-zinc-200" role="progressbar" aria-valuemin="0" aria-valuemax="100" :aria-valuenow="Math.round(convertProgress * 100)"><div class="h-full rounded-full bg-primary transition-[width]" :style="{ width: percent(convertProgress) }"></div></div>
              <p class="mt-2 text-xs text-muted-foreground">{{ tx('This happens on your own device and can take a minute or two. Please keep this page open.') }}</p>
            </div>
            <div v-else class="flex flex-wrap items-center gap-2">
              <label :class="[chip, busy ? 'pointer-events-none opacity-50' : 'cursor-pointer']">
                <AppIcon name="film" class="h-3.5 w-3.5" />{{ freshVideo || keptVideo ? tx('Choose another video') : tx('Choose a video') }}
                <input type="file" accept="video/*" class="sr-only" :disabled="busy" @change="pickVideo" />
              </label>
              <button v-if="freshVideo || keptVideo" type="button" class="text-xs font-semibold text-muted-foreground underline underline-offset-2 hover:text-foreground" :disabled="busy" @click="removeVideo">{{ tx('Remove the video') }}</button>
              <span v-if="freshVideo" class="text-xs font-semibold text-emerald-700">
                <template v-if="freshVideo.video.shrunk">{{ tx('Ready: {length}, {size} (it was {before})', { length: videoLengthText(freshVideo.video.seconds), size: fileSizeText(freshVideo.video.blob.size), before: fileSizeText(freshVideo.video.originalBytes) }) }}</template>
                <template v-else>{{ tx('Ready: {length}, {size}', { length: videoLengthText(freshVideo.video.seconds), size: fileSizeText(freshVideo.video.blob.size) }) }}</template>
              </span>
            </div>
            <p class="text-xs text-muted-foreground">{{ tx('Up to {minutes} minutes. Film it on your phone like a short message to another shop owner. We make it smaller on your device before it is sent, so it plays smoothly for everyone.', { minutes: REVIEW_LIMITS.videoSeconds / 60 }) }}</p>
          </template>
          <label v-else class="block">
            <input v-model="link" type="url" inputmode="url" placeholder="https://youtu.be/…" class="h-11" :class="field" :disabled="busy" />
            <span v-if="link.trim() && !linkRead" class="mt-1 block text-xs font-semibold text-rose-600">{{ tx('This does not look like a link to a video on YouTube or Vimeo.') }}</span>
            <span v-else class="mt-1 block text-xs text-muted-foreground">{{ tx('The video stays on YouTube or Vimeo and plays on our Reviews page.') }}</span>
          </label>
        </div>
        <p v-if="mediaError" role="alert" class="mt-2 text-xs font-semibold text-rose-600">{{ mediaError }}</p>
      </div>

      <label v-if="!staff || askEmail" class="flex cursor-pointer items-start gap-2.5 text-sm">
        <input v-model="consent" type="checkbox" class="mt-0.5 h-4 w-4 shrink-0 accent-primary" />
        <span v-if="staff">The customer agreed that we show this review, with their name and photo, on our website.</span>
        <span v-else>{{ kind === 'text' ? tx('I agree that PostingExpress.ai shows this review on its website, with my name, job title and photo.') : kind === 'photos' ? tx('I agree that PostingExpress.ai shows this review on its website, with my name, job title and photo and these photos.') : tx('I agree that PostingExpress.ai shows this review on its website, with my name, job title and photo and this video.') }}</span>
      </label>

      <p v-if="!staff && review?.status === 'published'" class="rounded-xl bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-800">{{ tx('Your review is on our website now. If you change it, it comes off until our team has looked at the new version.') }}</p>
      <p v-if="error" role="alert" class="rounded-xl bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-600">{{ error }}</p>

      <div class="flex flex-wrap items-center gap-3">
        <button type="submit" :disabled="busy || converting || polishing" class="inline-flex h-11 items-center gap-2 rounded-full bg-primary px-6 text-sm font-bold text-white disabled:opacity-60">
          <span v-if="busy" class="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white"></span>
          {{ busy ? (sendProgress > 0 && sendProgress < 1 ? tx('Sending… {percent}', { percent: percent(sendProgress) }) : tx('Saving…')) : review ? tx('Save changes') : staff ? 'Add the review' : tx('Send my review') }}
        </button>
        <slot name="actions" :busy="busy" />
      </div>
      <div v-if="busy && sendProgress > 0 && sendProgress < 1" class="h-2 overflow-hidden rounded-full bg-zinc-200" role="progressbar" aria-valuemin="0" aria-valuemax="100" :aria-valuenow="Math.round(sendProgress * 100)"><div class="h-full rounded-full bg-primary transition-[width]" :style="{ width: percent(sendProgress) }"></div></div>
    </div>

    <!-- The review as visitors will see it -->
    <div class="min-w-0">
      <p class="text-xs font-bold text-muted-foreground">{{ tx('How it will look on our website') }}</p>
      <ReviewCard :review="shown" class="mt-1.5 lg:sticky lg:top-24">
        <ReviewPhotos v-if="shownPhotos.length" :photos="shownPhotos" :name="shown.name" class="mt-4" />
        <ReviewVideo v-else-if="shownVideo" :video="shownVideo" :name="shown.name" class="mt-4" />
      </ReviewCard>
    </div>
  </form>
</template>
