export const authProviders = [
  { id: 'google', live: true, name: 'Google', logo: '<path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.27-4.74 3.27-8.1Z"/><path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.99.66-2.26 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23Z"/><path fill="#FBBC05" d="M5.84 14.09A6.97 6.97 0 0 1 5.5 12c0-.72.13-1.43.34-2.09V7.07H2.18A10.96 10.96 0 0 0 1 12c0 1.77.42 3.45 1.18 4.93l3.66-2.84Z"/><path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53Z"/>' },
  { id: 'facebook', live: true, name: 'Facebook', logo: '<path fill="#1877F2" d="M24 12.07C24 5.41 18.63 0 12 0S0 5.4 0 12.07C0 18.1 4.39 23.1 10.13 24v-8.44H7.08v-3.49h3.04V9.41c0-3.02 1.8-4.7 4.54-4.7 1.31 0 2.68.24 2.68.24v2.97h-1.5c-1.5 0-1.96.93-1.96 1.89v2.26h3.33l-.53 3.5h-2.8V24C19.62 23.1 24 18.1 24 12.07"/>' },
  { id: 'line', live: true, name: 'LINE', logo: '<rect width="24" height="24" rx="5.5" fill="#06C755"/><path fill="#fff" d="M12 5.2c-4.2 0-7.6 2.7-7.6 6.1 0 3 2.7 5.5 6.4 6 .25.05.6.17.68.38.08.2.05.5.03.7l-.11.66c-.03.2-.16.77.67.42.83-.35 4.47-2.63 6.1-4.5 1.12-1.24 1.66-2.5 1.66-3.66 0-3.4-3.4-6.1-7.6-6.1Z"/>' },
  { id: 'naver', live: true, name: 'Naver', logo: '<rect width="24" height="24" rx="5.5" fill="#03C75A"/><path fill="#fff" d="M7.5 8h2.9l3.2 4.9V8h2.9v8h-2.9l-3.2-4.9V16H7.5z"/>' }
]

export type AuthProvider = (typeof authProviders)[number]

/**
 * Starts social login by leaving for the server route. Returns a message when the provider isn't
 * switched on yet, so the page can show it. `next` is where to land afterwards (/app or /scan only).
 */
export function startSocialLogin(provider: AuthProvider, next?: string): string | null {
  if (!provider.live) return `${provider.name} login is coming soon. Please continue with Google or your email for now.`
  const query = next ? `?next=${encodeURIComponent(next)}` : ''
  window.location.href = `/api/auth/oauth/${provider.id}${query}`
  return null
}

/** Message for the `?error=` the social login routes add to /login. */
export const socialLoginError = (code: unknown): string => ({
  denied: 'Login was cancelled. You can try again, or log in with your email.',
  noemail: 'That account did not share a confirmed email address with us. Please allow email access and try again, or use a different login.',
  failed: 'We could not log you in with that account. Please try again, or use your email.',
  disabled: 'Your access to this account has been turned off. Please ask the account owner.',
  unavailable: 'That login option is not available yet. Please use your email for now.'
} as Record<string, string>)[String(code)] ?? ''
