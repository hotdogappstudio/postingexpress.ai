/**
 * The logged-in customer's own review of us, and whether their account can still get the thank-you credit for one.
 * Read after the page is drawn, so no page waits for it. Until it has been read nothing is promised (`reward` starts
 * as 'given'). The box on the dashboard home and the review form share one copy.
 */
const nothingYet = (): MyReviewAnswer => ({ review: null, socialPhoto: false, reward: 'given' })

export const useMyReview = () => useLazyFetch<MyReviewAnswer>('/api/reviews/mine', { key: 'my-review', server: false, default: nothingYet })
