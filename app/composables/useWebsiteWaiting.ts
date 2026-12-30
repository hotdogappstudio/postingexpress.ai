/**
 * The work that waits in the Website section of the admin area: the number bubbles on its Files, Pages and Reviews
 * tabs, and their sum next to "Website" in the admin menu.
 *
 * Files: pictures with no alt text. Pages: drafts of a page's text that are not on the website yet. Reviews:
 * customer reviews that wait for approval. Kept in one place so each screen can update its bubble the moment the
 * work is done there.
 */
export const useWebsiteWaiting = () => {
  const waiting = useState<AdminWebsiteWaiting>('admin-website-waiting', () => ({ files: 0, pages: 0, reviews: 0 }))
  const total = computed(() => waiting.value.files + waiting.value.pages + waiting.value.reviews)
  const { can } = useStaff()

  /** Reads the numbers again. A failed read keeps the last ones: a bubble must not blink away on a bad connection. */
  async function refresh() {
    if (!can('website.view')) {
      waiting.value = { files: 0, pages: 0, reviews: 0 }
      return
    }
    try {
      waiting.value = await $fetch<AdminWebsiteWaiting>('/api/admin/website/waiting')
    } catch {
      // Not worth an error on every page: the Website screens themselves say so when they cannot load.
    }
  }

  /** One part's number, as its own screen has it just now. */
  function set(part: keyof AdminWebsiteWaiting, n: number) {
    if (waiting.value[part] !== n) waiting.value = { ...waiting.value, [part]: n }
  }

  return { waiting, total, refresh, set }
}

/** What a bubble stands for, said in its hover text and to screen readers: "2 pictures have no alt text". */
export const websiteWaitingText = (part: keyof AdminWebsiteWaiting, n: number): string => ({
  files: `${n} ${n === 1 ? 'picture has' : 'pictures have'} no alt text`,
  pages: `${n} ${n === 1 ? 'draft is' : 'drafts are'} not published yet`,
  reviews: `${n} ${n === 1 ? 'review waits' : 'reviews wait'} for approval`
})[part]
