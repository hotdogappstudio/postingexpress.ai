import { pageColumn, pageLine, pageList, type PageTextDef } from '../utils/pageText'

/**
 * The text of the FAQ page (app/pages/faq.vue). What is written here is "the original"; staff change it in the admin
 * area (Website → Pages → Text) and the page shows their version instead.
 *
 * Written new for PostingExpress on 31 December 2026; the questions about SEO before it are in the git history. Every
 * answer says what the product does today. When posting to the networks is built, or the prices are set, the answers
 * about them change with it.
 */
const columns = [pageColumn('q', 'Question'), pageColumn('a', 'Answer', 'text')]

export const faqText: PageTextDef = {
  path: '/faq',
  sections: [
    {
      id: 'faq', name: 'Top of the page', fields: [
        pageLine('faqEyebrow', 'Small line above the heading', 'FAQ'),
        pageLine('faqTitle', 'Heading', 'Frequently asked questions about PostingExpress.ai')
      ]
    },
    {
      id: 'start', name: 'Getting started', fields: [
        pageLine('startTitle', 'Heading', 'Getting started'),
        pageList('startFaqs', 'Questions and answers', 'question', columns, [
          { q: 'What does PostingExpress.ai do?', a: 'It turns one idea into social media posts for each country and network you choose. You check them, approve them and plan the day.' },
          { q: 'Do I need design or tech skills?', a: 'No. If you can write a message, you can use PostingExpress.ai.' },
          { q: 'Do I need a website?', a: 'No. A website only saves you typing, because the AI can read it. You can fill in everything by hand.' },
          { q: 'Can I use it for more than one brand?', a: 'Yes. Each brand has its own facts, tone, rules and markets.' }
        ])
      ]
    },
    {
      id: 'writing', name: 'Writing with AI', fields: [
        pageLine('writingTitle', 'Heading', 'Writing with AI'),
        pageList('writingFaqs', 'Questions and answers', 'question', columns, [
          { q: 'Is it just translation?', a: 'No. Each post is written again for the people in that market, in the tone and words they use. The facts about your product stay the same.' },
          { q: 'Will the posts sound like me?', a: 'You choose the tone, paste posts you like, and list words to use or avoid. Every post is written with that in mind.' },
          { q: 'Could the AI get facts about my products wrong?', a: 'It is told to use only the facts you give it. AI can still make mistakes, so you check every post before it goes out.' },
          { q: 'Can I use my own photos?', a: 'Yes. Add your own photo to a campaign, or let the AI make a picture.' }
        ])
      ]
    },
    {
      id: 'posting', name: 'Approving and posting', fields: [
        pageLine('postingTitle', 'Heading', 'Approving and posting'),
        pageList('postingFaqs', 'Questions and answers', 'question', columns, [
          { q: 'Will anything be posted without my OK?', a: 'No. Every post waits until you approve it.' },
          { q: 'Which social networks can I use?', a: 'It writes for Instagram, Facebook Pages, Threads, X, LinkedIn and Pinterest. Today you copy each post and publish it yourself. Posting straight to Instagram, Facebook Pages, Threads and X is coming.' },
          { q: 'Can my team help?', a: 'Yes. Invite people under Settings and choose what each of them may do. For example, one person writes and you approve.' }
        ])
      ]
    },
    {
      id: 'account', name: 'Prices and your account', fields: [
        pageLine('accountTitle', 'Heading', 'Prices and your account'),
        pageList('accountFaqs', 'Questions and answers', 'question', columns, [
          { q: 'What does it cost?', a: 'We are still setting our prices. They will be on the [Pricing page](/pricing) before anyone is asked to pay.' },
          { q: 'Who owns my posts?', a: 'You do. The words and pictures made for your brand are yours to use.' },
          { q: 'How do I delete my data?', a: 'Write to us and we delete your account and your data. The steps are on the [Data Deletion page](/data-deletion).' }
        ])
      ]
    }
  ]
}
