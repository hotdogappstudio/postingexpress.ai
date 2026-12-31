/**
 * For the pages that show posts with their OK and their time: Approvals, the calendar and a campaign's page.
 */

/** The time now, the same on the server and in the first drawing, then kept up to date every half minute. */
export function useNow() {
  const now = useState('post-now', () => Date.now())
  let timer: ReturnType<typeof setInterval> | undefined
  onMounted(() => {
    now.value = Date.now()
    timer = setInterval(() => { now.value = Date.now() }, 30_000)
  })
  onBeforeUnmount(() => clearInterval(timer))
  return now
}

/** Days and times by the reader's own clock. For the browser only: the server does not know their time zone. */
export const usePostTime = () => ({
  when: (iso: string) => new Date(iso).toLocaleString(uiTag(), { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }),
  hour: (iso: string) => new Date(iso).toLocaleTimeString(uiTag(), { hour: '2-digit', minute: '2-digit' })
})

/** Runs one change at a time, loads the page's posts again, and keeps what to say about it. */
export function usePostRun(refresh: () => Promise<unknown>) {
  const busy = ref('')
  const error = ref('')
  const notice = ref('')
  async function run(key: string, fn: () => Promise<unknown>, done: string) {
    busy.value = key
    error.value = ''
    notice.value = ''
    try {
      await fn()
      await refresh()
      notice.value = done
      return true
    } catch (err) {
      error.value = uploadProblemText(err)
      return false
    } finally {
      busy.value = ''
    }
  }
  return { busy, error, notice, run }
}

/**
 * "Approve all" for the posts given: the ones with nothing to look at. The server checks each again. One that was
 * changed meanwhile is left out, and the person is told.
 */
export async function approveAll(run: ReturnType<typeof usePostRun>['run'], posts: readonly CampaignPost[], fail: (text: string) => void) {
  let answer = { approved: 0, refused: 0 }
  const ok = await run('approve-all', async () => {
    answer = await $fetch('/api/posts/approve', { method: 'POST', body: { posts: posts.slice(0, MAX_POSTS_PLANNED).map(p => ({ id: p.id, version: p.version })) } })
  }, '')
  if (ok && answer.refused) fail(tx('{approved} approved. {refused} could not be approved: please look at them one by one.', answer))
  return ok
}
