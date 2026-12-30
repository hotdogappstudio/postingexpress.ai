// Debug logging that only runs when the app environment is "test" (NUXT_APP_ENV=test).
// It never logs headers, request bodies or secrets, and strips sensitive query params from URLs.

const SECRET_PARAMS = ['key', 'api_key', 'apikey', 'token', 'access_token', 'refresh_token', 'client_secret', 'code']

/** True when NUXT_APP_ENV=test (or NODE_ENV=test). */
export function isTestEnv(): boolean {
  try {
    if (useRuntimeConfig().appEnv === 'test') return true
  } catch {
    // runtime config not available (outside a request); fall through to process.env
  }
  return process.env.NUXT_APP_ENV === 'test' || process.env.NODE_ENV === 'test'
}

function redactUrl(url: string): string {
  try {
    const u = new URL(url)
    for (const p of SECRET_PARAMS) if (u.searchParams.has(p)) u.searchParams.set(p, '***')
    return u.toString()
  } catch {
    return url
  }
}

/** console.log with a [debug] prefix, only in the test environment. */
export function debugLog(scope: string, ...args: unknown[]): void {
  if (isTestEnv()) console.log(`[debug:${scope}]`, ...args)
}

/** console.error with a [debug] prefix, only in the test environment. */
export function debugError(scope: string, ...args: unknown[]): void {
  if (isTestEnv()) console.error(`[debug:${scope}]`, ...args)
}

/**
 * fetch() for calls to outside services. Behaves exactly like fetch; in the test environment it also logs
 * the method, URL, status and time, plus the start of the response body when the call failed.
 */
export async function loggedFetch(service: string, url: string, init?: RequestInit, via: (url: string, init?: RequestInit) => Promise<Response> = fetch): Promise<Response> {
  if (!isTestEnv()) return via(url, init)

  const method = init?.method ?? 'GET'
  const shown = redactUrl(url)
  const started = Date.now()
  try {
    const res = await via(url, init)
    const ms = Date.now() - started
    if (res.ok) {
      console.log(`[debug:${service}] ${method} ${shown} -> ${res.status} (${ms}ms)`)
    } else {
      const text = await res.clone().text().catch(() => '')
      console.error(`[debug:${service}] ${method} ${shown} -> ${res.status} (${ms}ms)`, text.slice(0, 500))
    }
    return res
  } catch (err) {
    console.error(`[debug:${service}] ${method} ${shown} FAILED (${Date.now() - started}ms):`, (err as Error).message)
    throw err
  }
}
