/** The parts of a Supabase user that tell how they signed up. */
interface UserLike {
  user_metadata?: Record<string, unknown> | null
  app_metadata?: Record<string, unknown> | null
}

/**
 * True for people who signed up here with an email and password. Their payment receipts go to that email. People who
 * came in through Google, Facebook, LINE... get theirs at the email they paid with in Stripe. Since Stripe's page
 * opens with the account's email filled in, that is the same email for anyone who pays for the first time now; it can
 * still differ for a customer who typed another one on Stripe's page before that.
 *
 * New password sign-ups carry `signup_method: 'password'` (see server/api/auth/signup.post.ts). Accounts made before that
 * mark existed count as password accounts only when no social sign-in ever stored a name for them.
 */
export function usesPasswordLogin(user: UserLike): boolean {
  const marked = user.user_metadata?.signup_method
  if (marked) return marked === 'password'
  const providers = (user.app_metadata?.providers as string[] | undefined) ?? [user.app_metadata?.provider as string | undefined]
  if (providers.some(p => p && p !== 'email')) return false
  return !user.user_metadata?.full_name
}

/**
 * True when the person has a password of their own, so changing it asks for the current one first. Choosing,
 * resetting or changing a password sets `password_chosen` in `app_metadata`, which only the server can write. People
 * who only ever used Google, Facebook, LINE... can set a first password without one.
 */
export const hasOwnPassword = (user: UserLike): boolean => user.app_metadata?.password_chosen === true || usesPasswordLogin(user)
