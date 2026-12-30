import type { PublishNetworkId, SocialNetworkId } from '../utils/socialNetworks'
import type { ArticleStatus } from './content'

export type SocialPostStatus = 'draft' | 'scheduled' | 'publishing' | 'posted' | 'failed'

/** One post for one network, written from an article. */
export interface SocialPost {
  id: string
  network: SocialNetworkId
  articleId: string | null
  articleTitle: string | null
  /** The whole post as it is sent or copied: the words, the link (where the network shows one) and the hashtags. */
  text: string
  /** The article's address, or the website's home page while the article is not published. */
  link: string | null
  /** The article's cover as a JPEG. */
  imageUrl: string | null
  status: SocialPostStatus
  source: 'manual' | 'autopilot'
  scheduledFor: string | null
  postedAt: string | null
  /**
   * Where the post is on the network. Null for a post the person marked as posted by hand, and for one we sent
   * whose address the network did not give us. So it never says who posted it: `byHand` does.
   */
  postUrl: string | null
  /** The person ticked it off themselves ("I posted it"). False for every post we sent, with or without an address. */
  byHand: boolean
  /** Why the network did not take it, as a sentence the page puts in the reader's language. */
  error: string | null
  /** The network's own words about it, as it sent them. */
  errorDetail: string | null
  createdAt: string
  updatedAt: string
}

/** An account a website is connected to, so we can post for it. */
export interface SocialAccount {
  network: PublishNetworkId
  name: string | null
  connectedAt: string
  /**
   * Something the person still has to do: `reconnect` when the network stopped accepting the connection, `page`
   * when the Facebook account manages several Pages and one has to be chosen.
   */
  needs?: 'reconnect' | 'page'
}

/** One network we can publish to, as the Social tab shows it for this account and website. */
export interface SocialNetworkState {
  id: PublishNetworkId
  /** This account may connect it and publish through it (see SOCIAL_NETWORK_LIVE). False: hand-over only for now. */
  open: boolean
  /** Our own keys for this network are set on the server. */
  configured: boolean
  account: SocialAccount | null
}

/**
 * A written article that posts can be made from. `hasLink`: we know its address on the website, so its posts link
 * to it. Without one (not published yet, or marked as published by hand) they link to the website's home page.
 */
export interface SocialArticle { id: string; title: string; status: ArticleStatus; plannedFor: string; published: boolean; hasLink: boolean }

/** Everything the Social tab shows for one website. */
export interface SocialState {
  posts: SocialPost[]
  networks: SocialNetworkState[]
  articles: SocialArticle[]
  /** Autopilot writes and schedules posts each time it publishes an article. */
  autopilot: boolean
  /** Our Telegram bot's name (without "@"), which the person adds to their channel. Null while it is not set up. */
  telegramBot: string | null
}

/** A Facebook Page to choose from, and the Instagram account linked to it. */
export interface MetaPageChoice { id: string; name: string; instagram: string | null }
