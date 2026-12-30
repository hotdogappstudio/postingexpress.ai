// Whether this server sells the modules (see useModuleSales). Only the server knows whether it is the live website,
// so it says so once for every page it sends, and the page keeps the answer.
export default defineNuxtPlugin(() => {
  useModuleSales().value = MODULE_PLANS_RELEASED || process.env.VERCEL_ENV !== 'production'
})
