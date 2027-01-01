import { pageColumn, pageLine, pageList, pageParagraph, type PageTextDef } from '../utils/pageText'

/**
 * The text of the home page, section by section, in the order the page shows it. What is written here is "the
 * original"; staff change it in the admin area (Website → Pages → Text) and the page (app/pages/index.vue) shows
 * their version instead.
 *
 * Written new for PostingExpress on 31 December 2026, with the short, centred layout the owner asked for. The page
 * before it sold SEO (it came from SEOExpress) and is in the git history. Rules for this text: no numbers of
 * customers, results or posts that we cannot show, and nothing goes out without the customer's approval.
 *
 * Not in this list: the sample posts in other languages (app/utils/homeExamples.ts), and the customer reviews, which
 * customers write and staff approve (Website → Reviews). Only the words around the reviews are here.
 */
export const homeText: PageTextDef = {
  path: '/',
  values: {
    languages: 'how many languages the website and its posts are made for, counted from the list of languages, such as 10',
    rating: 'the average of the stars customers gave in their reviews, such as 4.9',
    reviews: 'how many customers wrote a review, such as "12 customers"'
  },
  sections: [
    {
      id: 'hero', name: 'Top of the page', fields: [
        pageLine('heroTitle', 'Main heading', 'One idea. Posts for {{every market in Asia}}', { marks: true, help: 'Words in {{double curly braces}} get the purple colour.' }),
        pageParagraph('heroIntro', 'Text under the heading', 'Tell us your idea once. PostingExpress.ai turns it into posts for each country and each social network, in words that sound local.'),
        pageLine('heroButton', 'Purple button', 'Get started'),
        pageLine('heroHow', 'White button', 'See how it works'),
        pageLine('heroNote', 'Small line under the buttons', 'You approve every post before it goes out.')
      ]
    },
    {
      id: 'numbers', name: 'Languages and the two boxes', fields: [
        pageLine('langLabel', 'Small line above the moving row of languages', 'Speak to your customers in'),
        pageLine('statLanguages', 'First box: large words', '{languages} languages', { help: '{languages} is counted from the languages of the website.' }),
        pageLine('statLanguagesText', 'First box: line under them', 'From Japanese and Korean to Thai and Vietnamese'),
        pageLine('statNetworks', 'Second box: large words', '6 networks'),
        pageLine('statNetworksText', 'Second box: line under them', 'Instagram, Facebook Pages, Threads, X, LinkedIn and Pinterest')
      ]
    },
    {
      id: 'show', name: 'One idea turns into many posts', fields: [
        pageLine('showTitle', 'Heading', 'Your one idea turns into {{many posts}}', { marks: true, help: 'Words in {{double curly braces}} get the purple colour.' }),
        pageParagraph('showText', 'Text under the heading', 'Every post gets its own words, so it feels written for the people who read it.'),
        pageLine('showIdeaLabel', 'Label on the card in the middle', 'Your idea'),
        pageList('showExamples', 'The three examples', 'example', [pageColumn('name', 'Kind of business (on the button)'), pageColumn('idea', 'The idea')], [
          { name: 'Café', idea: 'New iced yuzu latte, this week only.' },
          { name: 'Flower shop', idea: 'Order a bouquet before noon and get it the same day.' },
          { name: 'City tours', idea: 'Free city walk this Saturday at 10 am. Book your place.' }
        ], { fixed: true, help: 'Each example has its own photo and its own posts in other languages, so there are always three.' }),
        pageLine('showNote', 'Small note under the cards', 'These are examples, not posts by real customers.')
      ]
    },
    {
      id: 'how', name: 'How it works', fields: [
        pageLine('howTitle', 'Heading', 'How it works, in four steps'),
        pageList('howSteps', 'The four steps', 'step', [pageColumn('title', 'Heading'), pageColumn('body', 'Text under it', 'text')], [
          { title: 'Tell us about your brand', body: 'What you sell, who buys it and how you like to sound.' },
          { title: 'Give us one idea', body: 'A new product, an offer or an event. Add your own photos.' },
          { title: 'Check and approve', body: 'Read each post, change any word and approve the ones you like.' },
          { title: 'Pick a date', body: 'Put each post on your calendar, and post it when the day comes.' }
        ], { fixed: true, help: 'Each step has its own icon, so there are always four.' })
      ]
    },
    {
      // The reviews themselves are chosen under Website → Reviews. The whole section is hidden while none is ticked
      // for the home page.
      id: 'reviews', name: 'Reviews', fields: [
        pageLine('reviewsTitle', 'Heading', 'Loved across Asia'),
        pageLine('reviewsScore', 'Line under the heading', '**{rating}/5** from {reviews}', { rich: true, help: 'The score and the number are counted from the customer reviews on the website.' }),
        pageLine('reviewsLink', 'Link under the reviews', 'Read all reviews →')
      ]
    },
    {
      id: 'questions', name: 'Questions', fields: [
        pageLine('faqTitle', 'Heading', 'Questions from business owners'),
        pageList('faqs', 'Questions and answers', 'question', [pageColumn('q', 'Question'), pageColumn('a', 'Answer', 'text')], [
          { q: 'What do I get?', a: 'Posts written for each country and social network you choose, all in one dashboard where you can edit and approve them.' },
          { q: 'Will anything be posted without my OK?', a: 'No. Every post waits until you approve it.' },
          { q: 'Is it just translation?', a: 'No. Each post is written again for the people in that market, in the tone and words they use. The facts about your product stay the same.' },
          { q: 'Which social networks can I use?', a: 'It writes for Instagram, Facebook Pages, Threads, X, LinkedIn and Pinterest. Today you copy each post and publish it yourself. Posting straight to Instagram, Facebook Pages, Threads and X is coming.' },
          { q: 'Could the AI get facts about my products wrong?', a: 'It is told to use only the facts you give it. AI can still make mistakes, so you check every post before it goes out.' },
          { q: 'Do I need design or tech skills?', a: 'No. If you can write a message, you can use PostingExpress.ai.' }
        ])
      ]
    },
    {
      id: 'cta', name: 'Bottom of the page', fields: [
        pageLine('ctaTitle', 'Heading', 'Your next post starts with one idea'),
        pageParagraph('ctaText', 'Text under the heading', 'Tell us what is new in your business.'),
        pageLine('ctaButton', 'Button', 'Get started')
      ]
    }
  ]
}
