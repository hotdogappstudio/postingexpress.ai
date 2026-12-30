/**
 * Whose steps a website's fixes show, and how that is known. The report page and the fix pack panel both use it,
 * so they always show the same steps for a website, and the PDF follows the same rule on the server
 * (sitePlatform in shared/utils/fixPack.ts).
 *
 * The customer is told, not asked: the scan already found what the website is built with. Only a website the scan
 * could not place (one built by hand, say) is asked, once. The answer is kept with the website.
 *
 * source:
 *   'found'    the scan found a tool we have our own steps for: those are shown;
 *   'general'  the scan found a tool we have no steps for yet (Webflow, Magento): it is named, the steps are general;
 *   'unknown'  the scan found nothing and nobody has said: the general steps are shown and the question is asked;
 *   'chosen'   someone in the account said which tool it is.
 *
 * - domain: the website. detected: what its scan found ("Shopify"), or null.
 */
export type GuidePlatformSource = 'found' | 'general' | 'unknown' | 'chosen'

export const useGuidePlatform = (domain: MaybeRefOrGetter<string | null | undefined>, detected: MaybeRefOrGetter<string | null | undefined>) => {
  const { sites, setSitePlatform } = useAuth()
  const { can } = useCan()

  const site = computed(() => sites.value.find(s => s.domain === toValue(domain)) ?? null)
  const found = computed(() => toValue(detected) ?? null)
  const chosen = computed(() => site.value?.platform ?? null)

  const platform = computed<GuidePlatform>(() => sitePlatform(chosen.value, found.value))
  /** The name to say in a sentence, or '' for the general steps of a website nobody could name. */
  const platformName = computed(() => guidePlatformName(platform.value, found.value, tx))
  const source = computed<GuidePlatformSource>(() => {
    const scanSays = found.value ? guidePlatformFor(found.value) : null
    // A choice that says what the scan says too is the scan's finding: there is nothing of the person's own in it.
    if (chosen.value && chosen.value !== scanSays) return 'chosen'
    return !scanSays ? 'unknown' : scanSays === 'other' ? 'general' : 'found'
  })
  /** The website is still in the account, and this person may follow the steps (the same permission as ticking a fix). */
  const canChoose = computed(() => !!site.value && can('fixes.mark'))

  const saving = ref(false)
  const error = ref('')
  /** Keeps the answer. Choosing what the scan found anyway takes the choice away, so a later scan is followed again. */
  async function choose(next: GuidePlatform): Promise<boolean> {
    if (!site.value) return false
    saving.value = true
    error.value = ''
    try {
      await setSitePlatform(site.value.id, found.value && guidePlatformFor(found.value) === next ? null : next)
      return true
    } catch (err) {
      error.value = apiErrorMessage(err)
      return false
    } finally {
      saving.value = false
    }
  }

  return { platform, platformName, found, source, canChoose, choose, saving, error }
}
