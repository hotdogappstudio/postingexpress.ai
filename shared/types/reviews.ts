// Customer reviews: what the public pages, the customer's form and the admin area pass around.
// The rules (limits, video links, order) are in shared/utils/reviews.ts.

/** What a review has besides its text. Photos and a video are never combined. */
export type ReviewKind = 'text' | 'photos' | 'video'
/** pending: waiting for staff. published: on the website. hidden: taken off by staff. */
export type ReviewStatus = 'pending' | 'published' | 'hidden'

export interface ReviewPhoto {
  /** Where the files are in storage. Sent back when the review is saved again. */
  path: string
  thumb: string
  /** The full picture (up to 1600 pixels) and its 640-pixel copy. */
  url: string
  thumbUrl: string
  width: number
  height: number
}

export interface ReviewVideo {
  /** A file of our own (MP4) with its still picture… */
  path: string | null
  url: string | null
  posterPath: string | null
  poster: string | null
  /** …or a link to YouTube or Vimeo: the address as typed (tidied), and the address of its player. */
  link: string | null
  site: 'youtube' | 'vimeo' | null
  embed: string | null
  seconds: number | null
}

/** A review as the public pages show it. */
export interface PublicReview {
  id: string
  name: string
  /** Job title and business. May be empty. */
  role: string
  rating: number
  text: string
  /** English translation of a review written in another language. Empty when there is none. */
  translation: string
  /** The small round profile picture. Null: the page shows the person's initials. */
  avatar: string | null
  avatarPath: string | null
  kind: ReviewKind
  /** Empty on the home page, which never shows photos or video (see `kind` for what the review has). */
  photos: ReviewPhoto[]
  video: ReviewVideo | null
  date: string
}

export interface ReviewSummary {
  count: number
  /** The average of the stars, to one decimal. 0 when there are no reviews. */
  average: number
  /** The first few reviewers, for the row of small round pictures at the top of the home page. */
  faces: { name: string; avatar: string | null }[]
}

export interface SiteReviews {
  summary: ReviewSummary
  reviews: PublicReview[]
}

/** The customer's own review, in the dashboard. */
export interface MyReview extends PublicReview {
  status: ReviewStatus
  /** 'staff': our team typed it in for the customer. */
  source: 'customer' | 'staff'
}

export interface MyReviewAnswer {
  review: MyReview | null
  /** We have the picture of the account the customer logs in with (Google, Facebook, LINE, Naver). */
  socialPhoto: boolean
  /**
   * The thank-you credit (see REVIEW_REWARD). 'open': the account gets it when a review is approved.
   * 'given': the account already got it, so no review adds another.
   */
  reward: 'open' | 'given'
}

/** How much writing help the account has left (see REVIEW_POLISH). */
export interface ReviewPolishAllowance {
  /** Presses left today. Null when it could not be counted just now. */
  left: number | null
  /** Seconds until the next press is allowed. 0: now. */
  waitSeconds: number
}

/** The answer to a press of "Polish my words": the tidied review, and what is left after it. */
export interface ReviewPolishAnswer extends ReviewPolishAllowance {
  text: string
}

/** A review in the admin area (Website → Reviews). */
export interface AdminReview extends MyReview {
  /** The login of the customer it belongs to. */
  email: string
  onHome: boolean
  position: number
  createdAt: string
  updatedAt: string
  publishedAt: string | null
  updatedBy: string
  /**
   * Only in the answer to an approval. 'given': the thank-you credit was just added to the customer's account.
   * 'failed': it should have been and could not be, so staff add it by hand. Left out when the account already had it.
   */
  reward?: 'given' | 'failed'
}

/** One file the browser is about to send. Pictures are saved as WebP, or as JPG by a browser that cannot save WebP. */
export interface ReviewFileWant {
  kind: 'avatar' | 'photo' | 'video'
  type?: 'webp' | 'jpeg'
  /** For a video: the format of its still picture, or null when none could be made. */
  poster?: 'webp' | 'jpeg' | null
}

/** Where to send it: a one-time address. `extra` is the small copy of a photo, or the still picture of a video. */
export interface ReviewTicket {
  path: string
  url: string
  extra: { path: string; url: string } | null
}

/** What is saved. Every path is one a ticket was given for, or one the review already had. */
export interface ReviewInput {
  name: string
  role: string
  rating: number
  text: string
  avatar: string | null
  photos: { path: string; thumb: string; width: number; height: number }[]
  video: { path: string; poster: string | null; seconds: number } | { link: string } | null
}
