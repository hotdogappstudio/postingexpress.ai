export default defineNuxtRouteMiddleware(() => {
  if (useAuth().loggedIn.value) return navigateTo('/app')
})
