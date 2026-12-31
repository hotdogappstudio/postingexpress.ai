export type PlatformKey = 'shopify' | 'shopline' | 'wix' | 'wordpress' | 'cafe24'

export interface PlatformEase {
  key: PlatformKey
  name: string
  color: string
  admin: string
  /**
   * We cannot publish to this platform's blog yet: its tab says "Coming soon". Read from the same switch as the
   * Integrations page (BLOG_PLATFORM_LIVE in shared/utils/blogPlatforms.ts), so it goes away by itself when the
   * platform is switched on.
   */
  soon: boolean
  /**
   * Switched on lately and still in beta: its tab says "Beta". Read from the same list as the Integrations page
   * (BLOG_PLATFORM_BETA in shared/utils/blogPlatforms.ts), so it goes away by itself when the platform leaves the list.
   */
  beta: boolean
  tasks: { store: string; ours: string; time: string }[]
  firstSteps: { title: string; body: string; like: string }[]
  menuLike: Record<string, string>
}

// What each line says has to be true today. Connecting a blog means pasting a key from the store (the steps are in
// app/components/dash/BlogConnectForm.vue): there is no app to install, no plugin and no "sign in with". Fixes are
// written for the owner to paste in (app/components/dash/FixPackPanel.vue): nothing is changed in the store for them.
// The order is the order of the tabs: the platforms customers can connect today first, the ones on the way last.
const isBeta = (platform: BlogPlatform) => BLOG_PLATFORM_LIVE[platform] && BLOG_PLATFORM_BETA.includes(platform)

export const platformEase: PlatformEase[] = [
  {
    key: 'shopify',
    name: 'Shopify',
    color: '#95bf47',
    admin: phrase('Shopify admin'),
    soon: !BLOG_PLATFORM_LIVE.shopify,
    beta: isBeta('shopify'),
    tasks: [
      { store: phrase('Install an app from the Shopify App Store'), ours: phrase('Connect your blog with a key, we show you every step'), time: phrase('5 min') },
      { store: phrase('Add a product and write its description'), ours: phrase('Approve or edit the AI-generated article and sync it to your website'), time: phrase('2 min') },
      { store: phrase('Tick off the store setup guide'), ours: phrase('Tick off your to-do list, many fixes are ready to paste'), time: phrase('5 min') },
      { store: phrase('Check today\'s orders on Home'), ours: phrase('Check today\'s visitors from Google and AI'), time: phrase('30 sec') },
      { store: phrase('Turn on automatic discounts'), ours: phrase('Turn on autopilot, and it keeps running'), time: phrase('1 click') }
    ],
    firstSteps: [
      { title: phrase('Connect your blog'), body: phrase('In Shopify, create a small app for PostingExpress.ai and paste its client ID and secret into your dashboard. We show you every step.'), like: phrase('Like setting up a Shopify app') },
      { title: phrase('Review your plan'), body: phrase('See the articles and fixes we suggest for your store, in plain words.'), like: phrase('Like checking a new order') },
      { title: phrase('Approve your first article'), body: phrase('Read it, change anything you like, then publish to your Shopify blog.'), like: phrase('Like adding a product') },
      { title: phrase('Switch on autopilot'), body: phrase('New articles and fixes keep coming every week. You just read the morning report.'), like: phrase('Like turning on a discount') }
    ],
    menuLike: { Overview: phrase('Home'), Articles: phrase('Products'), 'Google ranking': phrase('Analytics'), 'AI mentions': phrase('Analytics'), Backlinks: phrase('Marketing'), 'To-do list': phrase('Setup guide'), Settings: phrase('Settings') }
  },
  {
    key: 'wix',
    name: 'Wix',
    color: '#0c6efc',
    admin: phrase('Wix dashboard'),
    soon: !BLOG_PLATFORM_LIVE.wix,
    beta: isBeta('wix'),
    tasks: [
      { store: phrase('Add an app from the Wix App Market'), ours: phrase('Connect your blog with a key, we show you every step'), time: phrase('5 min') },
      { store: phrase('Write a new blog post in Wix Blog'), ours: phrase('Approve or edit the AI-generated article and sync it to your website'), time: phrase('2 min') },
      { store: phrase('Follow the Wix SEO setup checklist'), ours: phrase('Tick off your to-do list, many fixes are ready to paste'), time: phrase('5 min') },
      { store: phrase('Check site visitors in Analytics'), ours: phrase('Check today\'s visitors from Google and AI'), time: phrase('30 sec') },
      { store: phrase('Turn on automated emails'), ours: phrase('Turn on autopilot, and it keeps running'), time: phrase('1 click') }
    ],
    firstSteps: [
      { title: phrase('Connect your blog'), body: phrase('In your Wix account, make an API key and paste it into your dashboard with your site ID. We show you every step.'), like: phrase('Like copying a code from your Wix settings') },
      { title: phrase('Review your plan'), body: phrase('See the articles and fixes we suggest for your site, in plain words.'), like: phrase('Like checking your site stats') },
      { title: phrase('Approve your first article'), body: phrase('Read it, change anything you like, then publish to your Wix Blog.'), like: phrase('Like writing a blog post') },
      { title: phrase('Switch on autopilot'), body: phrase('New articles and fixes keep coming every week. You just read the morning report.'), like: phrase('Like turning on automated emails') }
    ],
    menuLike: { Overview: phrase('Home'), Articles: phrase('Blog'), 'Google ranking': phrase('Analytics'), 'AI mentions': phrase('Analytics'), Backlinks: phrase('Marketing'), 'To-do list': phrase('SEO checklist'), Settings: phrase('Settings') }
  },
  {
    key: 'wordpress',
    name: 'WordPress',
    color: '#21759b',
    admin: phrase('WordPress admin'),
    soon: !BLOG_PLATFORM_LIVE.wordpress,
    beta: isBeta('wordpress'),
    tasks: [
      { store: phrase('Add a new user in Users → Add New'), ours: phrase('Connect your blog with a key, we show you every step'), time: phrase('5 min') },
      { store: phrase('Write a new post and press Publish'), ours: phrase('Approve or edit the AI-generated article and sync it to your website'), time: phrase('2 min') },
      { store: phrase('Fix the warnings in Yoast or Rank Math'), ours: phrase('Tick off your to-do list, many fixes are ready to paste'), time: phrase('5 min') },
      { store: phrase('Check your site stats'), ours: phrase('Check today\'s visitors from Google and AI'), time: phrase('30 sec') },
      { store: phrase('Turn on plugin auto-updates'), ours: phrase('Turn on autopilot, and it keeps running'), time: phrase('1 click') }
    ],
    firstSteps: [
      { title: phrase('Connect your blog'), body: phrase('In your WordPress admin, make an application password and paste it into your dashboard. There is no plugin to install. We show you every step.'), like: phrase('Like adding a new user') },
      { title: phrase('Review your plan'), body: phrase('See the articles and fixes we suggest for your site, in plain words.'), like: phrase('Like checking your site stats') },
      { title: phrase('Approve your first article'), body: phrase('Read it, change anything you like, then publish to your WordPress blog.'), like: phrase('Like writing a post') },
      { title: phrase('Switch on autopilot'), body: phrase('New articles and fixes keep coming every week. You just read the morning report.'), like: phrase('Like turning on auto-updates') }
    ],
    menuLike: { Overview: phrase('Dashboard'), Articles: phrase('Posts'), 'Google ranking': phrase('Site stats'), 'AI mentions': phrase('Site stats'), Backlinks: phrase('Links'), 'To-do list': phrase('Yoast checks'), Settings: phrase('Settings') }
  },
  // Cafe24 (Korea) is not like the others: a Cafe24 shop has no blog and there is no key to paste. The owner approves
  // PostingExpress on Cafe24's own screen, then chooses the board of the shop that articles are published to
  // (content/learn/cafe24-guide.md). Cafe24's admin is in Korean: Home is 홈, Boards is 게시판, Statistics is 통계,
  // Promotions is 프로모션.
  {
    key: 'cafe24',
    name: 'Cafe24',
    color: '#1f3fd6',
    admin: phrase('Cafe24 admin'),
    soon: !BLOG_PLATFORM_LIVE.cafe24,
    beta: isBeta('cafe24'),
    tasks: [
      { store: phrase('Add an app from the Cafe24 Store'), ours: phrase('Approve PostingExpress on Cafe24\'s own screen, with no key to paste'), time: phrase('5 min') },
      { store: phrase('Add a product and write its description'), ours: phrase('Approve or edit the AI-generated article and sync it to your website'), time: phrase('2 min') },
      { store: phrase('Fill in your shop\'s SEO settings'), ours: phrase('Tick off your to-do list, many fixes are ready to paste'), time: phrase('5 min') },
      { store: phrase('Check today\'s orders and sales'), ours: phrase('Check today\'s visitors from Google and AI'), time: phrase('30 sec') },
      { store: phrase('Schedule a promotion'), ours: phrase('Turn on autopilot, and it keeps running'), time: phrase('1 click') }
    ],
    firstSteps: [
      { title: phrase('Connect your shop'), body: phrase('In your dashboard, type your Cafe24 shop ID and approve PostingExpress on Cafe24\'s own screen. There is no key to paste. Then choose the board your articles go in.'), like: phrase('Like adding an app from the Cafe24 Store') },
      { title: phrase('Review your plan'), body: phrase('See the articles and fixes we suggest for your store, in plain words.'), like: phrase('Like checking a new order') },
      { title: phrase('Approve your first article'), body: phrase('Read it, change anything you like, then publish it to a board in your Cafe24 shop.'), like: phrase('Like adding a product') },
      { title: phrase('Switch on autopilot'), body: phrase('New articles and fixes keep coming every week. You just read the morning report.'), like: phrase('Like scheduling a promotion') }
    ],
    menuLike: { Overview: phrase('Home'), Articles: phrase('Boards'), 'Google ranking': phrase('Statistics'), 'AI mentions': phrase('Statistics'), Backlinks: phrase('Promotions'), 'To-do list': phrase('SEO settings'), Settings: phrase('Settings') }
  },
  {
    key: 'shopline',
    name: 'SHOPLINE',
    color: '#ff6a00',
    admin: phrase('SHOPLINE admin'),
    soon: !BLOG_PLATFORM_LIVE.shopline,
    beta: isBeta('shopline'),
    // Written for today, while SHOPLINE is switched off: articles are copied in by hand. When it is switched on,
    // make the first two tasks and the first and third steps read like the other platforms'.
    tasks: [
      { store: phrase('Add an app from the SHOPLINE App Store'), ours: phrase('Connect your blog with a key, we show you every step'), time: phrase('Coming soon') },
      { store: phrase('Add a product and fill in its details'), ours: phrase('Approve or edit the AI-generated article, then copy it into your blog'), time: phrase('2 min') },
      { store: phrase('Follow the shop setup checklist'), ours: phrase('Tick off your to-do list, many fixes are ready to paste'), time: phrase('5 min') },
      { store: phrase('Check today\'s orders and sales'), ours: phrase('Check today\'s visitors from Google and AI'), time: phrase('30 sec') },
      { store: phrase('Schedule a promotion'), ours: phrase('Turn on autopilot, and it keeps running'), time: phrase('1 click') }
    ],
    firstSteps: [
      { title: phrase('Add your shop'), body: phrase('Type your shop\'s address and we check it. Publishing straight to your SHOPLINE blog is coming soon.'), like: phrase('Like typing your shop\'s address') },
      { title: phrase('Review your plan'), body: phrase('See the articles and fixes we suggest for your shop in Traditional Chinese or English.'), like: phrase('Like checking a new order') },
      { title: phrase('Approve your first article'), body: phrase('Read it, change anything you like, then copy it into your SHOPLINE blog.'), like: phrase('Like adding a product') },
      { title: phrase('Switch on autopilot'), body: phrase('New articles and fixes keep coming every week. You just read the morning report.'), like: phrase('Like scheduling a promotion') }
    ],
    menuLike: { Overview: phrase('Dashboard'), Articles: phrase('Products'), 'Google ranking': phrase('Reports'), 'AI mentions': phrase('Reports'), Backlinks: phrase('Marketing'), 'To-do list': phrase('Setup checklist'), Settings: phrase('Settings') }
  }
]

export const noSkillsNeeded = [phrase('Write code'), phrase('Learn SEO'), phrase('Do keyword research'), phrase('Hire an agency'), phrase('Understand AI')]
