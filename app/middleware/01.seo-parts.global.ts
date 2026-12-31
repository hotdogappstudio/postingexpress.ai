/**
 * Keeps the switched-off SEO parts closed, also for someone who types the address or opens an old link (see
 * shared/utils/seoFeatures.ts). In the dashboard the person lands on Home; on the public website the page is not found.
 */
export default defineNuxtRouteMiddleware((to) => {
  if (!seoPageClosed(to.path)) return
  if (/^\/app\//i.test(to.path)) return navigateTo('/app', { replace: true })
  return abortNavigation(createError({ statusCode: 404, statusMessage: 'Page not found', fatal: true }))
})
