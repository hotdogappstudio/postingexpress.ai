/**
 * Tells the server which step of the free check and its sign-up box this visitor reached (the steps are listed in
 * shared/utils/signupSteps.ts), so the admin's Marketing page can show where people stop. The server keeps a count
 * only, nothing about the visitor.
 *
 * Each step is sent once per browser tab for each website checked: going back and forth in the box, or reloading
 * the page, is not counted again. It never waits for the answer and never shows an error.
 */
export const useSignupSteps = (site: string) => {
  function reached(step: SignupStep) {
    if (!import.meta.client) return
    const key = `sx_step:${site}:${step}`
    try {
      if (sessionStorage.getItem(key)) return
      sessionStorage.setItem(key, '1')
    } catch { /* the browser keeps nothing (private mode): count it anyway */ }
    void $fetch('/api/site/signup-step', { method: 'POST', body: { step, domain: site || undefined }, keepalive: true }).catch(() => {})
  }
  /**
   * Marks steps as already counted, without sending them. For a visitor who was moved from an in-app browser to
   * the phone's own browser in the middle of signing up: those steps were counted before the move.
   */
  function carried(list: SignupStep[]) {
    if (!import.meta.client) return
    try {
      for (const step of list) sessionStorage.setItem(`sx_step:${site}:${step}`, '1')
    } catch { /* the browser keeps nothing (private mode) */ }
  }
  return { reached, carried }
}

/**
 * On the page the payment page sends people back to (/payment/success): when this browser tab went there from the
 * free check, the last step, "started", is counted for the website that was being checked. A plan bought from the
 * dashboard did not come through the free check and is not counted.
 */
export function signupCheckoutFinished() {
  if (!import.meta.client) return
  try {
    const sites: string[] = []
    for (let i = 0; i < sessionStorage.length; i++) {
      const site = sessionStorage.key(i)?.match(/^sx_step:(.*):checkout$/)?.[1]
      if (site !== undefined) sites.push(site)
    }
    for (const site of sites) useSignupSteps(site).reached('started')
  } catch { /* the browser keeps nothing (private mode): this step is then missing from the count */ }
}
