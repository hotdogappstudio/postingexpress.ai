import { articleLanguageCode } from '../../../shared/utils/articleLanguage'
import { SOCIAL_BUSY, SOCIAL_LAPSED, SOCIAL_NOT_ALLOWED, SOCIAL_REFUSED, socialCall, SocialError, type SocialLogin, type SocialOut, type SocialSent } from './net'

// Google Business Profile: an update ("post") on the business the website chose in the Local tab, shown on Google
// Search and Maps, with a "Learn more" button that opens the article.
//
// Nobody connects anything new here: it uses the account's Google connection (google.service.ts) with the Business
// Profile permission, and the business kept in site_business_locations. Google only lets an app post after it
// approves an access request for our Cloud project: until then every call is refused, and this network stays
// switched off with the rest of the Local tab (BUSINESS_PROFILE_LIVE).
//
// Docs: https://developers.google.com/my-business/reference/rest/v4/accounts.locations.localPosts

const V4_API = 'https://mybusiness.googleapis.com/v4'

interface GoogleFault { error?: { message?: string; status?: string; code?: number } }

/**
 * `login.accountId` is Google's name for the business: "accounts/123/locations/456". `login.access` is a Google
 * access key for the account (see accessToken in google.service.ts).
 */
export async function publishGoogleBusiness(login: SocialLogin, post: SocialOut): Promise<SocialSent> {
  if (!/^accounts\/[^/]+\/locations\/[^/]+$/.test(login.accountId)) throw new SocialError(SOCIAL_LAPSED, { lapsed: true, detail: 'no business chosen' })
  const res = await socialCall<{ name?: string; searchUrl?: string } & GoogleFault>('google', `${V4_API}/${login.accountId}/localPosts`, {
    headers: { authorization: `Bearer ${login.access}` },
    json: {
      languageCode: articleLanguageCode(post.language),
      summary: post.text,
      topicType: 'STANDARD',
      ...(post.link ? { callToAction: { actionType: 'LEARN_MORE', url: post.link } } : {}),
      ...(post.imageUrl ? { media: [{ mediaFormat: 'PHOTO', sourceUrl: post.imageUrl }] } : {})
    }
  })
  if (!res.ok || !res.body?.name) {
    const detail = res.body?.error?.message ?? ''
    if (res.status === 401) throw new SocialError(SOCIAL_LAPSED, { lapsed: true, detail, status: res.status })
    // No quota is what Google answers until it approves our app, so it is ours to fix, not the person's.
    if (res.status === 429 || res.status >= 500 || res.body?.error?.status === 'RESOURCE_EXHAUSTED') throw new SocialError(SOCIAL_BUSY, { detail, status: res.status })
    // The business was removed, or the Google account no longer manages it: choosing it again in the Local tab helps.
    if (res.status === 403 || res.status === 404) throw new SocialError(SOCIAL_NOT_ALLOWED, { lapsed: true, detail, status: res.status })
    throw new SocialError(SOCIAL_REFUSED, { detail, status: res.status })
  }
  return { url: res.body.searchUrl ?? null }
}
