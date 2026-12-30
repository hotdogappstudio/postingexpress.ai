/**
 * Before a public page is drawn, fetches what staff saved for it in the admin area (Website → Pages): its title and
 * description, its pictures and its visible text, so the page can use them at once (see useSeoPage, SitePicture and
 * usePageText). Private pages are skipped.
 *
 * A page is asked about once per visit. If the answer does not come, the page shows the text written in the site's
 * code: opening a page must never depend on this.
 *
 * With ?preview in the address, a logged-in member of staff gets the page with the draft of its text instead (the
 * Preview button in Website → Pages → Text). Anyone else gets the page as visitors see it.
 *
 * A page opened in another language (/zh-tw/pricing) is the same page as /pricing: staff save one version, in
 * English. The server is told the language, and adds the translations of what staff wrote. Each language's answer
 * is kept under its own address, so what was fetched for one language is never shown in another.
 */
export default defineNuxtRouteMiddleware(async (to) => {
  // The address as opened ("/zh-tw/pricing"): what the answer is kept under.
  const address = cleanPagePath(to.path)
  const language = languageOfPath(address)
  // The page itself, as staff and the server know it ("/pricing").
  const path = cleanPagePath(pathWithoutLanguage(address))
  if (!isEditablePage(path)) return
  const pages = useSitePages()

  if (to.query.preview !== undefined) {
    try {
      // On the server this passes the visitor's own cookies on, so the staff login is checked there too.
      const draft = await useRequestFetch()<SitePageSaved>('/api/admin/website/preview', { query: { path }, timeout: 5000 })
      pages.value[address] = { ...draft, preview: true }
      // A page with a draft in it is for this one person: no cache may keep it and no search engine may list it.
      if (import.meta.server) {
        useResponseHeader('Cache-Control').value = 'private, no-store'
        useResponseHeader('X-Robots-Tag').value = 'noindex, nofollow'
      }
      return
    } catch {
      // Not logged in as staff, or the draft could not be read: the page is shown as visitors see it.
    }
  }

  // What is kept from a preview is not what visitors see, so it is asked for again.
  if (pages.value[address] && !pages.value[address].preview) return
  try {
    // English is asked for exactly as before; another language is named, to get its translations too.
    pages.value[address] = await $fetch<SitePageSaved>('/api/site/content', { query: language ? { path, lang: language } : { path }, timeout: 3000 })
  } catch {
    pages.value[address] = {}
  }
})
