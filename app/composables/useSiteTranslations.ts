/**
 * The translations of one public page, for the admin's Website → Pages forms (the page text, and the title and
 * description). The form has a language switch: 'en' is the English form as it always was; any other language shows,
 * for each box, the English that is on the website and under it what visitors read in that language.
 *
 *   const tr = useSiteTranslations(() => path.value)
 *   tr.load('zh-tw')                 switch language (or read the numbers again)
 *   tr.of('Check my website free')   the translation of one English text, or null when there is none
 *   tr.save(english, text)           save what was typed; with null: back to the automatic translation
 *   tr.translateMissing()            the "Translate what is missing" button
 */
export function useSiteTranslations(path: () => string) {
  const lang = ref('en')
  const data = ref<SitePageTranslations | null>(null)
  const loading = ref(false)
  const error = ref('')
  /** What is being sent: the English text of the box being saved, or 'missing' while the AI translates. */
  const busy = ref('')
  /** Why the translation typed in a box could not be saved, by the box's English text. */
  const problems = ref<Record<string, string>>({})
  /** What the last press did, in words ("Translated into Traditional Chinese."). */
  const note = ref('')
  // Only the answer to the newest question is used: a slow answer for a language that was switched away from is dropped.
  let asked = 0

  async function load(code = lang.value) {
    if (code !== lang.value) { note.value = ''; problems.value = {} }
    lang.value = code
    const mine = ++asked
    loading.value = true
    error.value = ''
    try {
      const next = await $fetch<SitePageTranslations>('/api/admin/website/translations', { query: { path: path(), ...(code === 'en' ? {} : { lang: code }) } })
      if (mine === asked) data.value = next
    } catch (err) {
      if (mine === asked) error.value = apiErrorMessage(err)
    } finally {
      if (mine === asked) loading.value = false
    }
  }

  /** Forgets everything: for a form that is opened for another page. */
  function reset() {
    asked++
    lang.value = 'en'
    data.value = null
    loading.value = false
    error.value = ''
    busy.value = ''
    problems.value = {}
    note.value = ''
  }

  /** The translations of the language that is chosen, once they have arrived. */
  const texts = computed(() => (data.value && data.value.lang === lang.value ? data.value.texts : null))
  const of = (english: string): SiteTranslation | null => {
    const all = texts.value
    return all && Object.hasOwn(all, english) ? all[english]! : null
  }
  /** What is left to do in the chosen language. */
  const language = computed(() => data.value?.languages.find(l => l.code === lang.value) ?? null)

  async function send(what: string, english: string | null, call: () => Promise<SitePageTranslations>): Promise<boolean> {
    if (busy.value) return false
    busy.value = what
    error.value = ''
    note.value = ''
    const code = lang.value
    try {
      const next = await call()
      if (code === lang.value) data.value = next
      note.value = next.note ?? ''
      if (english !== null) { const { [english]: _gone, ...rest } = problems.value; problems.value = rest }
      return true
    } catch (err) {
      if (english !== null) problems.value = { ...problems.value, [english]: apiErrorMessage(err) }
      else error.value = apiErrorMessage(err)
      return false
    } finally {
      busy.value = ''
    }
  }

  const save = (english: string, text: string | null) => send(english, english, () =>
    $fetch<SitePageTranslations>('/api/admin/website/translations', { method: 'PUT', body: { path: path(), lang: lang.value, english, text } }))
  const translateMissing = () => send('missing', null, () =>
    $fetch<SitePageTranslations>('/api/admin/website/translations/translate', { method: 'POST', body: { path: path(), lang: lang.value } }))

  return { lang, data, loading, error, busy, problems, note, texts, language, of, load, reset, save, translateMissing }
}
