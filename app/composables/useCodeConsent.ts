/**
 * Whether the person looking has agreed to the warning above a website's code fixes (Level 2 of the report), and
 * the way to agree. The agreement is kept on the server (site_code_consent), per person and website, so it is asked
 * once and not again on the next report or in the fix pack.
 *
 * Until the answer is known the code stays hidden: the warning is shown once too often rather than once too seldom.
 * What stays hidden is the code and the steps of each fix. What is wrong, and why it matters, is always shown.
 */
export const useCodeConsent = (domain: MaybeRefOrGetter<string | null | undefined>) => {
  // Shared by the report page and the fix pack panel, which are on the screen together.
  const known = useState<Record<string, boolean>>('code-consent', () => ({}))
  const name = computed(() => toValue(domain) ?? '')
  const agreed = computed(() => known.value[name.value] === true)

  async function load() {
    const d = name.value
    if (!d || d in known.value) return
    try {
      const res = await $fetch<CodeConsent>('/api/fixes/consent', { query: { domain: d } })
      known.value = { ...known.value, [d]: res.agreed }
    } catch { /* not known: the warning is shown, and typing the word asks again */ }
  }
  onMounted(() => watch(name, load, { immediate: true }))

  const busy = ref(false)
  const error = ref('')
  /** Records the agreement. True when it was saved. */
  async function agree(): Promise<boolean> {
    const d = name.value
    if (!d) return false
    busy.value = true
    error.value = ''
    try {
      await $fetch('/api/fixes/consent', { method: 'POST', body: { domain: d } })
      known.value = { ...known.value, [d]: true }
      return true
    } catch (err) {
      error.value = apiErrorMessage(err)
      return false
    } finally {
      busy.value = false
    }
  }

  return { agreed, agree, busy, error }
}

/**
 * The box the word is typed in (ReportCodeGate), and the way to it from a fix further down.
 *
 * The box can be on the screen twice: on the report page and in the fix pack panel opened over it. So it is found
 * by its mark (`data-code-word`) and not by an id, and a fix inside the panel leads to the panel's box.
 */
export function goToCodeWord(e?: Event) {
  const from = e?.currentTarget instanceof Element ? e.currentTarget.closest('[role="dialog"]') : null
  const box = (from ?? document).querySelector<HTMLElement>('[data-code-word]')
  box?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  box?.focus({ preventScroll: true })
}

/** The word typed under the warning, in the reader's language or in English. Capitals, spaces and a full stop do not matter. */
export const isCodeWord = (typed: string) => {
  const plain = (s: string) => s.toLowerCase().replace(/\s+/g, '').replace(/[.!。！]+$/, '')
  const word = plain(typed)
  return !!word && (word === plain(tx(CODE_WORD)) || word === CODE_WORD)
}
