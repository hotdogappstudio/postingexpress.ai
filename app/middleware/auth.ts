export default defineNuxtRouteMiddleware((to) => {
  const { loggedIn, account } = useAuth()
  if (!loggedIn.value) return navigateTo({ path: '/login', query: { redirect: to.fullPath } })

  // Plan & billing stays open so a lapsed account can renew. Everything else needs a trial or paid plan.
  if (to.path === '/app/billing') return
  const access = account.value?.access
  if (access === 'expired') return navigateTo('/free-check?expired=1')
  if (access === 'free') {
    // After social login from /scan, "Dashboard" used to dump them on an empty free-check form.
    const saved = cleanDomain(useCookie<string | null>(SCAN_HOST_COOKIE).value || '')
    if (saved) return navigateTo(`/scan?site=${encodeURIComponent(saved)}&social=1`)
    return navigateTo('/free-check?upgrade=1')
  }
})
