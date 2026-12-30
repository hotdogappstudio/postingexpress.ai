import { pageColumn, pageLine, pageLines, pageList, pageParagraph, pageTextItems, type PageTextDef, type PageTextList, type PageTextRow } from '../utils/pageText'

/**
 * The text of the home page, section by section, in the order the page shows it. What is written here is "the
 * original"; staff change it in the admin area (Website → Pages → Text) and the page (app/pages/index.vue) shows
 * their version instead.
 *
 * Not in this list, on purpose: the plan cards and the Monthly / Yearly switch (prices come from the billing
 * settings), the words inside the working form (the "yourshop.com" hint, "Checking…", the error line), brand names
 * that carry a brand colour, the sample dashboard, and what the home page shares with other pages: the tasks per
 * platform and the crossed-out skills (app/utils/platformEase.ts) and the language samples (app/utils/languages.ts).
 *
 * The customer reviews are not text of this page either: customers write them, and staff approve them and choose
 * which ones the home page shows in the admin area (Website → Reviews). Only the words around them are here.
 *
 * The questions and answers have a page of their own since December 2026: shared/pages/faq.ts.
 */
export const homeText: PageTextDef = {
  path: '/',
  values: {
    fromPrice: 'the lowest plan price per month when billed yearly, taken from the plan settings, such as $39',
    agencyFrom: 'about US$1,000 a month for a typical SEO agency, shown in the visitor\'s local currency',
    agencyTo: 'about US$3,000 a month for a typical SEO agency, shown in the visitor\'s local currency',
    agencyTypical: 'about US$2,000 a month for a typical SEO agency, shown in the visitor\'s local currency',
    articlesLow: 'how many articles a month the smallest plan writes, taken from the plan settings, such as 4',
    articlesHigh: 'how many articles a month the largest plan writes, taken from the plan settings, such as 40',
    rating: 'the average of the stars customers gave in their reviews, such as 4.9',
    reviews: 'how many customers wrote a review, such as "12 customers"'
  },
  sections: [
    {
      id: 'hero', name: 'Top of the page', fields: [
        pageLine('heroPoweredBy', 'Small label above the heading, before the six AI logos', 'Powered by'),
        pageLine('heroTitle', 'Main heading', 'SEO and AI visibility software for small businesses'),
        pageLine('heroBenefit', 'Benefit under the heading', 'More customers from {Google} & {{AI}}, while you sleep.', { marks: true, help: 'Words in {curly braces} get the underline. Words in {{double curly braces}} are purple.' }),
        pageParagraph('heroIntro', 'Text under the heading', 'Type in your website. SEOExpress.ai writes articles, gets you recommended by AI and tells you what to fix, in plain words. **No tech skills needed.**'),
        pageLine('heroButton', 'Button', 'Check my website free'),
        pageLines('heroTicks', 'Points with a tick under the form', 'point', ['7-day free trial', '$0 today', 'Set up in 2 minutes']),
        pageLine('heroRating', 'Line next to the stars', '**{rating}/5** from {reviews}', { rich: true, help: 'Only shown once there are customer reviews on the website. The score and the number are counted from those reviews.' }),
        pageLine('heroSleepBadge', 'Yellow badge on the example', 'Working while you sleep'),
        pageLine('heroVisitorsLabel', 'Example: label above the visitor number', 'Website visitors'),
        pageLine('heroVisitorsPeriod', 'Example: green badge next to the visitor number', 'This month'),
        pageList('heroCases', 'The examples that take turns next to the heading', 'example', [
          pageColumn('type', 'Kind of business'), pageColumn('city', 'City'), pageColumn('host', 'Website address'), pageColumn('brand', 'Business name'),
          pageColumn('query', 'What people search on Google'), pageColumn('title', 'Headline in the Google result'), pageColumn('snippet', 'Lines under the headline'),
          pageColumn('aiBefore', 'AI answer, before the business name'), pageColumn('aiAfter', 'AI answer, after the business name'),
          pageColumn('visitors', 'Visitor number'), pageColumn('growth', 'Growth')
        ], [
          { type: 'Flower shop', city: 'Hong Kong', host: 'bloomandco.hk', brand: 'Bloom & Co.', query: 'best flower shop hong kong', title: 'Fresh Flowers, Same-Day Delivery', snippet: 'Hand-tied bouquets from local growers. Order by 3pm for delivery today anywhere in Hong Kong.', aiBefore: 'For same-day flowers in Hong Kong, many people recommend', aiAfter: "They're known for fresh, local bouquets.", visitors: '12,480', growth: '+312%' },
          { type: 'Coffee shop', city: 'Singapore', host: 'kopiroasters.sg', brand: 'Kopi Roasters', query: 'best specialty coffee singapore', title: 'Single-Origin Coffee & Brunch', snippet: 'Beans roasted in-house every morning. Cosy café in Tiong Bahru, open daily from 7am.', aiBefore: 'If you love good coffee in Singapore, locals often point to', aiAfter: 'Their house-roasted beans are a favourite.', visitors: '8,920', growth: '+246%' },
          { type: 'Online shop', city: 'Malaysia', host: 'saddleandstitch.com', brand: 'Saddle & Stitch', query: 'handmade leather wallet online', title: 'Handmade Leather Goods, Free Shipping', snippet: 'Full-grain leather wallets and bags, stitched by hand. Free shipping across Asia.', aiBefore: 'For a handmade leather wallet that lasts, shoppers often mention', aiAfter: 'Great quality at a fair price.', visitors: '21,350', growth: '+418%' },
          { type: 'Foodie blog', city: 'Tokyo', host: 'noodlediaries.jp', brand: 'Noodle Diaries', query: 'best ramen in tokyo guide', title: 'The Honest Tokyo Ramen Guide', snippet: "We tried 120 ramen shops so you don't have to. Maps, prices and what to order at each one.", aiBefore: 'For a trusted Tokyo ramen guide, travellers often read', aiAfter: "They've reviewed over 100 shops.", visitors: '34,100', growth: '+527%' },
          { type: 'Yoga studio', city: 'Bangkok', host: 'lotusflowyoga.co.th', brand: 'Lotus Flow Yoga', query: 'beginner yoga class bangkok', title: 'Friendly Yoga Classes for Beginners', snippet: 'Small classes in Sukhumvit with English and Thai teachers. Your first class is free.', aiBefore: 'For beginner-friendly yoga in Bangkok, many people suggest', aiAfter: 'Small classes and kind teachers.', visitors: '6,740', growth: '+198%' },
          { type: 'Skincare brand', city: 'Seoul', host: 'glowlab.kr', brand: 'GlowLab', query: 'gentle korean skincare sensitive skin', title: 'Gentle K-Beauty for Sensitive Skin', snippet: 'Clean, fragrance-free skincare made in Seoul. Ships worldwide in 3–5 days.', aiBefore: 'For gentle Korean skincare for sensitive skin, people often recommend', aiAfter: 'Fragrance-free and well reviewed.', visitors: '17,620', growth: '+365%' }
        ], { fixed: true, help: 'Each example has its own growth curve, so there are always six.' })
      ]
    },
    {
      id: 'minute', name: 'In one minute', fields: [
        pageLine('minuteEyebrow', 'Small line above the heading', 'In one minute'),
        pageLine('minuteTitle', 'Heading', 'What is SEOExpress.ai'),
        pageLine('minuteLead', 'Bold line under the heading', 'SEO on autopilot for small businesses.'),
        pageParagraph('minuteText', 'Short summary', 'We {write your SEO and GEO articles}, check how Google and AI see you, and {tell you exactly what to fix next}. Built for Shopify, Wix and WordPress owners across Asia.', { marks: true, help: 'Words in {curly braces} get the underline.' }),
        pageLine('minuteOffer', 'Bold line under the summary', 'Try it free for 7 days ($0 today). Then from {fromPrice}/mo, billed yearly.', { help: '{fromPrice} is the lowest yearly plan price per month.' }),
        pageList('minuteBoxes', 'The three boxes', 'box', [pageColumn('title', 'Heading'), pageColumn('body', 'Text under it', 'text')], [
          { title: 'AI writes your blog', body: 'Fresh articles, published for you every week.' },
          { title: 'SEO gets you on Google', body: 'Rank for the words your customers search.' },
          { title: 'GEO gets you named by AI', body: 'ChatGPT and Gemini recommend you by name.' }
        ], { fixed: true, help: 'Each box has its own icon and colour, so there are always three.' }),
        pageLine('minuteResult', 'Result under the boxes, after the = sign', 'More trust. More traffic. More customers.')
      ]
    },
    {
      id: 'pains', name: 'Sound familiar?', fields: [
        pageLine('painsEyebrow', 'Small line above the heading', 'Sound familiar?'),
        pageLine('painsTitle1', 'Heading, first line', 'You built a lovely website.'),
        pageLine('painsTitle2', 'Heading, second line', 'So where are the customers?'),
        pageList('pains', 'The four worries', 'worry', [pageColumn('title', 'Worry (shown inside quotation marks)'), pageColumn('body', 'Text under it', 'text')], [
          { title: 'I post blogs but nobody reads them', body: 'Hours of writing, and the visitor counter barely moves.' },
          { title: 'ChatGPT recommends my competitor', body: "Customers ask AI for advice, and it doesn't know you exist." },
          { title: 'SEO agencies are way too expensive', body: '{agencyTypical} a month for reports you don\'t understand.' },
          { title: "I don't have time for marketing", body: "You're busy running the business. Marketing always comes last." }
        ], { fixed: true, help: 'Each worry has its own icon, so there are always four.' })
      ]
    },
    {
      id: 'seoGeo', name: 'SEO vs GEO', fields: [
        pageLine('sgEyebrow', 'Small line above the heading', 'Two ways customers find you'),
        pageLine('sgTitle', 'Heading', 'SEO vs GEO: why you need both'),
        pageParagraph('sgIntro', 'Text under the heading', 'Customers used to just Google it. Now many also ask AI. To get the most visitors, your business needs to show up in both places.'),
        pageLine('seoLabel', 'SEO card: small label', 'Search Engine Optimization'),
        pageLine('seoTitle', 'SEO card: heading', 'Get found on Google'),
        pageLine('seoQuery', 'SEO card, example: what the customer searches', 'coffee shop near me'),
        pageLine('seoHost', 'SEO card, example: website address', 'yourshop.com'),
        pageLine('seoResult', 'SEO card, example: headline in the Google result', 'Your Shop — Fresh Coffee & Brunch'),
        pageLines('seoPoints', 'SEO card: points with a tick', 'point', ['Customers type a search on Google', 'Your website shows up near the top', 'They click through and visit your site']),
        pageLine('seoWhere', 'SEO card: last line', '**Where it works:** Google, Bing and other search engines', { rich: true }),
        pageLine('geoLabel', 'GEO card: small label', 'Generative Engine Optimization'),
        pageLine('geoTitle', 'GEO card: heading', 'Get recommended by AI'),
        pageLine('geoQuestion', 'GEO card, example: what the customer asks', "Where's a good coffee shop near me?"),
        pageLine('geoAnswerLabel', 'GEO card, example: label above the answer', 'AI answer'),
        pageLine('geoAnswer', 'GEO card, example: the answer', 'Many locals recommend {Your Shop} for fresh coffee and a cosy brunch.', { marks: true, help: 'Words in {curly braces} are highlighted in purple, like a name the AI recommends.' }),
        pageLines('geoPoints', 'GEO card: points with a tick', 'point', ['Customers ask an AI assistant for advice', 'AI answers with a few trusted names', 'Your business is one of them']),
        pageLine('geoWhere', 'GEO card: last line', '**Where it works:** ChatGPT, Gemini, Perplexity and DeepSeek', { rich: true }),
        pageLine('sgBannerTitle', 'Purple box: heading', 'SEO + GEO = more customers from every direction'),
        pageParagraph('sgBannerText', 'Purple box: text', 'Only doing SEO misses everyone asking AI. Only doing GEO misses everyone searching Google. SEOExpress.ai does both for you, automatically.'),
        pageLine('sgBannerButton', 'Purple box: button', 'Check my website free')
      ]
    },
    {
      // How an article is made, from reading the website to the article being found: six steps, each with a small
      // picture of the dashboard next to it (app/components/home/StepPicture.vue). Every sentence says what the
      // product does today: what is read (server/services/content/profile.ts), where topics come from
      // (server/services/contentKeywords.service.ts), the schedules (shared/utils/articleShare.ts), the length of an
      // article (server/services/content/writer.ts) and when Autopilot publishes by itself (runArticleAutopilot in
      // server/services/articles.service.ts). Step 6 promises no ranking: the Terms say "No guaranteed rankings".
      id: 'how', name: 'How our AI articles work (six steps)', fields: [
        pageLine('writeEyebrow', 'Small line above the heading', 'AI blog writing'),
        pageLine('writeTitle', 'Heading', 'How our human-sounding AI articles work'),
        pageParagraph('writeIntro', 'Text under the heading', 'Type in your website once. SEOExpress.ai does the rest, in six steps, and you can step in wherever you like.'),
        pageList('writeSteps', 'The six steps', 'step', [pageColumn('title', 'Heading'), pageColumn('body', 'Text', 'text')], [
          { title: 'We read your website to learn your business', body: 'SEOExpress.ai reads up to 50 pages of your website and your product list, then writes down what it understood: what you sell, where you sell it and how you sound. We call it your **Brand DNA**. Nothing is made up, and you can change any line.' },
          { title: 'Keywords turn into article topics', body: 'Your scan finds the keywords you already rank for on Google and new ones worth aiming at. Pick the ones you like or add your own, and each becomes an article topic on your calendar.' },
          { title: 'You set the schedule', body: 'Choose set days of the week, every few days, or one a day. Your plan includes {articlesLow} to {articlesHigh} articles a month. Drag an article to another day whenever you like.' },
          { title: 'AI writes the article and its cover photo', body: 'Each article is 1,900–2,500 words, written for Google and for AI assistants in your brand\'s voice, so it sounds like you and not like a machine. It comes with a cover photo made to match. Read it, edit anything, or swap in a photo of your own.' },
          { title: 'Publish yourself, or let Autopilot do it', body: 'Press Publish and the article goes to your WordPress, Shopify, Wix or Cafe24 site with its photo. Or let Autopilot publish every article on its date, with no approval needed. Any other website: copy the article in.' },
          { title: 'Your place on Google and in AI answers grows', body: 'Every article is one more page Google can rank and AI assistants can quote. Each scan shows where you stand: your keywords on page 1 of Google and how often AI names you. Results build over months, not days.' }
        ], { fixed: true, help: 'Each step has its own picture, so there are always six. {articlesLow} and {articlesHigh} are the articles a month of the smallest and the largest plan.' }),
        pageLine('writePublishNote', 'Small note under step 5', 'Autopilot publishing starts with your paid plan and a connected blog.'),
        pageLine('writeSetup', 'Line under the six steps', 'Most owners finish setup in about 10 minutes.')
      ]
    },
    {
      id: 'compare', name: 'Life without vs. with SEOExpress.ai', fields: [
        pageLine('cmpEyebrow', 'Small line above the heading', 'The difference'),
        pageLine('cmpTitle', 'Heading', 'Life without vs. with SEOExpress.ai'),
        pageLine('cmpWithoutTitle', 'Left card: heading', 'Without SEOExpress.ai'),
        pageLine('cmpWithTitle', 'Right card: heading', 'With SEOExpress.ai'),
        pageLine('cmpBadge', 'Right card: yellow badge', 'The easy way'),
        pageList('compare', 'The comparison', 'row', [pageColumn('topic', 'Topic'), pageColumn('without', 'Without SEOExpress.ai'), pageColumn('with', 'With SEOExpress.ai')], [
          { topic: 'Writing content', without: 'You spend 5+ hours writing each blog post', with: 'Fresh articles written and published for you every week' },
          { topic: 'Google ranking', without: 'Stuck on page 3, where nobody looks', with: 'Climbing to page 1 for words customers search' },
          { topic: 'AI assistants', without: 'ChatGPT and Gemini recommend other shops', with: 'AI mentions your business by name' },
          { topic: 'Backlinks', without: 'No idea who links to you, or how many', with: 'Clear count of links and the sites that point to you' },
          { topic: 'Fixing your site', without: 'Confusing reports full of tech words', with: 'A simple to-do list with ready-to-paste fixes' },
          { topic: 'Cost', without: 'Agencies charge {agencyFrom} – {agencyTo} a month', with: 'From {fromPrice}/mo billed yearly, cancel anytime' },
          { topic: 'Your time', without: 'Marketing stops when you stop', with: "Works 24/7, even when you're on holiday" }
        ])
      ]
    },
    {
      id: 'features', name: 'What SEOExpress.ai does for you', fields: [
        pageLine('featEyebrow', 'Small line above the heading', 'What SEOExpress.ai does for you'),
        pageLine('featTitle', 'Heading', 'Your full-time marketing helper'),
        pageParagraph('featIntro', 'Text under the heading', 'Doing the work an agency would do, for a fraction of the price.')
      ]
    },
    {
      id: 'featGoogle', name: 'Benefit 1: Top of Google', fields: [
        pageLine('googleChip', 'Small coloured label', 'Top of Google'),
        pageLine('googleTitle', 'Heading', 'Climb to page 1 on Google'),
        pageParagraph('googleText', 'Text', 'SEOExpress.ai finds the words your customers really type, then writes helpful articles around them. More articles that answer real questions means more people finding you.'),
        pageLines('googlePoints', 'Points with a tick', 'point', ['Finds what your customers are searching for', 'Writes and publishes articles for you', 'Fixes the things that hold your site back']),
        pageLine('googleChartLabel', 'Chart: title, before the search words', 'Your Google ranking for'),
        pageLine('googleChartKeyword', 'Chart: the search words', '“handmade soap gift”'),
        pageLines('rankLabels', 'Chart: label under each bar', 'bar', ['Week 1', 'Week 3', 'Week 5', 'Week 7', 'Week 9'], { fixed: true, help: 'The chart has five bars.' })
      ]
    },
    {
      id: 'featAi', name: 'Benefit 2: Mentioned by AI', fields: [
        pageLine('aiQuestion', 'Example: what the customer asks', 'Where can I buy good coffee beans in Ho Chi Minh City?'),
        pageLine('aiAnswerLabel', 'Example: label above the answer', 'AI answer'),
        pageLine('aiAnswerIntro', 'Example: first line of the answer', 'Here are some popular choices:'),
        pageLine('aiFirstName', 'Example: first choice, the highlighted name', '1. Saigon Bean Co.'),
        pageLine('aiFirstText', 'Example: first choice, the words after the name', 'Freshly roasted local beans, delivered next day.'),
        pageLine('aiSecond', 'Example: second choice', '2. Another coffee shop…'),
        pageLine('aiSource', 'Example: website address under the answer', 'saigonbean.vn'),
        pageLine('aiChip', 'Small coloured label', 'Mentioned by AI'),
        pageLine('aiTitle', 'Heading', 'Get recommended by ChatGPT & friends'),
        pageParagraph('aiText', 'Text', 'More and more people ask AI instead of Google. SEOExpress.ai shapes your website so AI assistants understand your business and recommend you by name. This is called **GEO**, or **AEO**.'),
        pageParagraph('aiNote', 'Note in the dashed box', '**In simple words:** SEO helps you show up on Google. GEO helps you show up when someone asks AI. SEOExpress.ai does both.')
      ]
    },
    {
      id: 'featSleep', name: 'Benefit 3: Works while you sleep', fields: [
        pageLine('sleepChip', 'Small coloured label', '24/7 autopilot'),
        pageLine('sleepTitle', 'Heading', 'Works while you sleep, or sip coconuts on holiday'),
        pageParagraph('sleepText', 'Text', 'Set it up once. SEOExpress.ai plans your topics, writes your articles and checks your website every month. Press Publish on each article yourself, or turn on full autopilot and they go to your blog on their date without you touching anything. You just get a friendly morning report.'),
        pageLine('sleepMailTitle', 'Email example: first line', "Good morning! Here's what we did overnight."),
        pageLine('sleepMailNote', 'Email example: second line', 'Email report · 8:00 AM your time'),
        pageLine('sleepCardTitle', 'Night card: title', "Last night's work"),
        pageLine('sleepCardBadge', 'Night card: yellow badge', 'You: on holiday in Bali'),
        pageList('nightShift', 'Night card: what was done overnight', 'entry', [pageColumn('time', 'Time'), pageColumn('text', 'What was done')], [
          { time: '11:30 PM', text: 'AI wrote a new article: “Best flowers for a first date”. It is ready for you to read.' },
          { time: '01:20 AM', text: 'AI published “Same-day flower delivery in Kowloon” on your blog, on its scheduled date' },
          { time: '03:20 AM', text: 'AI added 4 new article ideas to your calendar' },
          { time: '05:20 AM', text: 'AI finished your monthly check-up: website health 82, up 4 points' },
          { time: '08:00 AM', text: 'AI sent your morning report. Enjoy the beach!' }
        ], { fixed: true, help: 'Each entry has its own colour dot, so there are always five.' })
      ]
    },
    {
      id: 'featLinks', name: 'Benefit 4: Backlinks', fields: [
        pageLine('linksCardTitle', 'Example card: title', 'Websites already linking to you'),
        pageLine('linksCardBadge', 'Example card: green badge', '12 from 10 sites'),
        pageList('backlinks', 'Example card: the websites', 'website', [pageColumn('site', 'Website address'), pageColumn('kind', 'Kind of website')], [
          { site: 'hk-lifestyle-mag.com', kind: 'Lifestyle magazine' },
          { site: 'weddingideas.asia', kind: 'Wedding blog' },
          { site: 'giftguide.hk', kind: 'Gift guide' },
          { site: 'localbiz-directory.com', kind: 'Business directory' }
        ], { fixed: true, help: 'Each website has its own colour and stars, so there are always four.' }),
        pageLine('linksChip', 'Small coloured label', 'Backlink analysis'),
        pageLine('linksTitle', 'Heading', 'See who already links to you'),
        pageParagraph('linksText', 'Text', 'Think of backlinks as recommendations from other websites. The more trusted sites that mention you, the more Google trusts you too. SEOExpress.ai shows your link count, which sites point to you, and your strongest links.'),
        pageLine('linksNote', 'Green line with the shield', 'From a trusted backlink index, updated with each full scan.')
      ]
    },
    {
      id: 'featFixes', name: 'Benefit 5: Simple to-do list', fields: [
        pageLine('fixChip', 'Small coloured label', 'Simple to-do list'),
        pageLine('fixTitle', 'Heading', 'Tells you what to fix, in plain words'),
        pageParagraph('fixText', 'Text', 'No confusing reports. Just a short to-do list with step-by-step help for Shopify, Wix or WordPress. Many fixes come written for you, ready to copy and paste.'),
        pageLine('todoCardTitle', 'Example list: title', 'Your to-do list'),
        pageLine('todoDoneWord', 'Example list: word after the count ("2/5 done")', 'done'),
        pageLine('todoAutoLabel', 'Example list: label on the tasks whose fix is written for the owner to paste in', 'Ready to paste'),
        pageList('todos', 'Example list: the tasks', 'task', [pageColumn('text', 'Task'), pageColumn('time', 'Time it takes (only shown on tasks 3 and 4, which have no ready-made fix)', 'line', { optional: true })], [
          { text: 'Add a short description to 12 product pages', time: '' },
          { text: 'Let AI assistants read your website', time: '' },
          { text: 'Make your homepage load faster', time: '5 min' },
          { text: 'Add your opening hours & address', time: '2 min' },
          { text: 'Add descriptions to 34 photos', time: '' }
        ], { fixed: true, help: 'The first two tasks start ticked off, so there are always five.' })
      ]
    },
    {
      id: 'easy', name: 'Already run an online store?', fields: [
        pageLine('easyEyebrow', 'Small line above the heading', 'Already run an online store?'),
        pageLine('easyTitle', 'Heading as a customer question', 'Does SEOExpress.ai work with Shopify, Wix, WordPress and Cafe24?'),
        pageParagraph('easyAnswer', 'Direct answer under the question', 'Yes. If you can run a Shopify, Wix, WordPress or Cafe24 store, you can run SEOExpress.ai. Pick your platform below — the buttons and lists feel the same as your store admin.'),
        pageLine('easyColumnStore', 'Left column heading', 'In your', { help: 'Followed by the platform\'s own name, for example "Shopify admin".' }),
        pageLine('easyColumnOurs', 'Right column heading', 'In SEOExpress.ai'),
        pageLine('easyNeverLabel', 'Label before the crossed-out skills', "You'll never need to:")
      ]
    },
    {
      id: 'dashboard', name: 'We practice what we sell', fields: [
        pageLine('dashEyebrow', 'Small line above the heading', 'We practice what we sell'),
        pageLine('dashTitle', 'Heading', 'Our actual SEO & GEO scores'),
        pageParagraph('dashText', 'Text under the heading', 'This is a full scan of seoexpress.ai — Google (SEO) 90/100 and AI (GEO) 87/100. We use SEOExpress.ai to scan and improve our own web SEO and GEO results.'),
        pageLine('dashButton', 'Button under our account dashboard', 'See a full sample report'),
        pageLine('dashNote', 'Small note under the button', 'Live full-scan scores for seoexpress.ai from our own account.')
      ]
    },
    {
      id: 'languages', name: 'Languages', fields: [
        pageLine('langTitle', 'Heading', "Speaks your customers' language"),
        pageParagraph('langText', 'Text under the heading', 'Articles written naturally by native-level AI, not clumsy word-for-word translation. Reach customers across Asia in their own language.'),
        pageLine('langSampleLabel', 'Sample article: small label', 'Sample article in', { help: 'Followed by the name of the chosen language.' }),
        pageLine('langExampleBadge', 'Sample article: green badge', 'Example only')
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
      id: 'vsTools', name: 'Why SEOExpress.ai (comparison table)', fields: [
        pageLine('vsEyebrow', 'Small line above the heading', 'Why SEOExpress.ai'),
        pageLine('vsTitle', 'Heading', 'More than just a content writer'),
        pageParagraph('vsText', 'Text under the heading', 'Most AI content tools cover the basics. SEOExpress.ai also analyses your backlinks and does the work that gets you seen and recommended by AI.'),
        pageLine('vsColumnFeature', 'Table: heading of the first column', 'What you get'),
        pageLine('vsColumnA', 'Table: heading of the third column', 'Website A', { help: 'On a phone the last word goes on a line of its own.' }),
        pageLine('vsColumnB', 'Table: heading of the fourth column', 'Website B', { help: 'On a phone the last word goes on a line of its own.' }),
        pageList('toolFeatures', 'Table: the rows', 'row', [pageColumn('name', 'What you get'), pageColumn('desc', 'Short explanation')], [
          { name: 'AI-written articles', desc: 'Helpful articles written for you' },
          { name: 'Keyword research', desc: 'Finds the words your customers really search for' },
          { name: 'Backlink analysis', desc: 'Shows how many sites link to you and which ones' },
          { name: 'SEO HTML modification suggestions', desc: 'Tells you exactly what to change on your pages' },
          { name: 'Target audience personas for prompt drafting', desc: 'Writes for your real customers, not for everyone' },
          { name: 'UX/UI optimization', desc: 'Makes your website easier and nicer to use' },
          { name: 'AI visibility improvement', desc: 'Helps ChatGPT and other AI assistants recommend you' },
          { name: 'Mainstream AI platform status', desc: 'See how you show up on ChatGPT, Gemini, Perplexity and DeepSeek' }
        ], { fixed: true, help: 'The ticks and crosses of each row are part of the design, so there are always eight.' }),
        pageLine('vsTotal', 'Table: label of the last row', 'Total'),
        pageLine('vsNote', 'Small note under the table', 'Website A and Website B represent typical online AI content generators.')
      ]
    },
    {
      id: 'options', name: 'SEOExpress.ai vs an agency vs doing it yourself (comparison table)', fields: [
        pageLine('optEyebrow', 'Small line above the heading', 'Compare your options'),
        pageLine('optTitle', 'Heading', 'SEOExpress.ai vs a traditional SEO agency vs doing it yourself'),
        pageLine('optColumnQuestion', 'Table: heading of the first column', 'Question to ask'),
        pageLine('optColumnAgency', 'Table: heading of the third column', 'SEO agency'),
        pageLine('optColumnDiy', 'Table: heading of the fourth column', 'Do it yourself'),
        pageList('options', 'Table: the rows', 'row', [
          pageColumn('question', 'Question to ask'), pageColumn('ours', 'SEOExpress.ai', 'line', { rich: true }),
          pageColumn('agency', 'SEO agency', 'line', { rich: true }), pageColumn('diy', 'Do it yourself', 'line', { rich: true })
        ], [
          { question: 'Price', ours: '[From {fromPrice}/mo billed yearly](/pricing)', agency: '{agencyFrom} – {agencyTo} a month', diy: 'Free in money, costs your time' },
          { question: 'Covers Google and AI assistants', ours: 'Yes, SEO and GEO', agency: 'Depends on the agency', diy: 'Only if you learn both' },
          { question: 'Tech skills needed', ours: 'None', agency: 'Usually none', diy: 'Some' },
          { question: 'Languages', ours: '[See all languages](/languages)', agency: 'Depends on the agency', diy: 'Depends on you' },
          { question: 'Free trial', ours: '7 days, $0 today', agency: 'Rarely', diy: 'Not applicable' },
          { question: 'Research data', ours: 'All of it, yours to view anytime', agency: 'Usually just a summary report', diy: 'All yours, but a lot of work to gather' }
        ], { help: 'The second column is always SEOExpress.ai. {fromPrice} is the lowest yearly plan price per month. {agencyFrom} and {agencyTo} are about US$1,000 and US$3,000 in the visitor\'s local currency.' })
      ]
    },
    {
      id: 'pricing', name: 'Pricing', fields: [
        pageLine('priceEyebrow', 'Small line above the heading', 'Pricing'),
        pageLine('priceTitle', 'Heading', 'Cheaper than one agency meeting'),
        pageParagraph('priceText', 'Text under the heading', 'Start free. Upgrade when you see results. Cancel anytime.'),
        pageLine('priceLink', 'Link under the plans', 'Compare plans in detail →')
      ]
    },
    {
      id: 'cta', name: 'Bottom of the page', fields: [
        pageLine('ctaTitle', 'Heading', 'Go on holiday. Your website keeps growing.'),
        pageParagraph('ctaText', 'Text under the heading', 'Start your 7-day free trial and see your first report in about a minute. $0 today, cancel anytime, no tech skills.'),
        pageLine('ctaButton', 'Button', 'Check my website free')
      ]
    }
  ]
}

/*
 * The module plans (SEO & GEO Scan, AI Content). Once they are on sale (useModuleSales in the page), the lines below
 * are shown in place of the lines of the same name above, which speak of one plan that holds everything. They are
 * fields of their own, with ids of their own, so a version of the old line that staff saved can never be shown in
 * their place, and staff can change them like any other line. The prices need no second line: they are {fromPrice},
 * which the page fills in with the lowest module price.
 *
 * The six steps are the six steps above with three of them reworded, so the other three stay word for word the same.
 * When the plans from before the modules are gone for good, move these lines up and delete the ones they replace.
 */
const homeRows = (id: string): PageTextRow[] => (pageTextItems(homeText).find(f => f.id === id) as PageTextList).original
/** The steps that read differently with modules, by position (0 is the first step). */
const MODULE_STEPS: Record<number, PageTextRow> = {
  1: { title: 'Keywords turn into article topics', body: 'SEO & GEO Scan finds the keywords you already rank for on Google and new ones worth aiming at. Pick the ones you like or add your own, and each becomes an article topic on your calendar. AI Content can also suggest topics for you.' },
  2: { title: 'You set the schedule', body: 'Choose set days of the week, every few days, or one a day. AI Content writes {articlesLow} to {articlesHigh} articles a month, depending on the size you pick. Drag an article to another day whenever you like.' },
  5: { title: 'Your place on Google and in AI answers grows', body: 'Every article is one more page Google can rank and AI assistants can quote. With SEO & GEO Scan, each scan shows where you stand: your keywords on page 1 of Google and how often AI names you. Results build over months, not days.' }
}
homeText.sections.push({
  id: 'modules', name: 'Module plans (shown in place of the lines of the same name above, once SEO & GEO Scan and AI Content are on sale)', fields: [
    pageList('writeStepsModules', 'How our AI articles work: the six steps', 'step', [pageColumn('title', 'Heading'), pageColumn('body', 'Text', 'text')],
      homeRows('writeSteps').map((row, i) => MODULE_STEPS[i] ?? { ...row }),
      { fixed: true, help: 'Each step has its own picture, so there are always six. {articlesLow} and {articlesHigh} are the articles a month of the smallest and the largest size of AI Content.' }),
    pageParagraph('priceTextModules', 'Pricing: text under the heading', 'Pay only for what you need: SEO & GEO Scan, AI Content, or both. Start free. Cancel anytime.'),
    pageLine('priceLinkModules', 'Pricing: link under the price picker', 'Compare the sizes in detail →')
  ]
})
