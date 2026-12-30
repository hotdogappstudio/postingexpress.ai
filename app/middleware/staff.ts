import type { FetchError } from 'ofetch'

/**
 * Guards the admin area. The server decides who is staff (GET /api/admin/me); this only sends people to the right
 * place. Someone without a staff login goes to the staff login page (/admin-login): a customer login does not count.
 */
export default defineNuxtRouteMiddleware(async (to) => {
  const { staff, can } = useStaff()
  if (!staff.value) {
    try {
      staff.value = await $fetch<AdminMe>('/api/admin/me')
    } catch (err) {
      if ((err as FetchError).statusCode === 401) return navigateTo('/admin-login', { external: true })
      return abortNavigation(createError({ statusCode: 404, statusMessage: 'Page not found', fatal: true }))
    }
  }
  // A role only opens the sections it may use. Everyone on staff may open the overview.
  const elsewhere = adminRedirect(to.path, can)
  if (elsewhere && elsewhere !== to.path) return navigateTo(elsewhere)
})
