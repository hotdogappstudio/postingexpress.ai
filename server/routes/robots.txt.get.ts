// Public pages are open to everyone, including the AI assistants we help our customers get recommended by.
// Private app pages and the API are closed to all crawlers.
const PRIVATE = ['/app', '/admin', '/dashboard', '/api/', '/login', '/scan', '/join/', '/forgot-password', '/reset-password', '/newsletter', '/unsubscribe', '/email-preferences']

// Search and AI answer crawlers we welcome. Naming them is optional (they inherit "*"), but it makes our intent explicit.
const AI_CRAWLERS = ['GPTBot', 'OAI-SearchBot', 'ChatGPT-User', 'ClaudeBot', 'Claude-SearchBot', 'Claude-User', 'PerplexityBot', 'Perplexity-User', 'Google-Extended', 'Applebot-Extended', 'Amazonbot', 'Meta-ExternalAgent']

export default defineEventHandler((event) => {
  setResponseHeaders(event, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'public, max-age=300, s-maxage=3600' })
  // Before launch: search engines may open the pages, where they read "do not list me" (shared/utils/searchHidden.ts).
  if (SITE_HIDDEN_FROM_SEARCH) {
    return ['User-agent: *', 'Allow: /', 'Disallow: /api/', '', ...AI_CRAWLERS.map(ua => `User-agent: ${ua}\nDisallow: /\n`)].join('\n')
  }
  const site = publicSiteUrl(event)
  const disallow = PRIVATE.map(p => `Disallow: ${p}`).join('\n')
  const body = [
    '# PostingExpress.ai: public pages are open to search engines and AI assistants.',
    'User-agent: *',
    'Allow: /',
    disallow,
    '',
    ...AI_CRAWLERS.map(ua => `User-agent: ${ua}\nAllow: /\n${disallow}\n`),
    `Sitemap: ${site}/sitemap.xml`,
    `# AI-readable site summary: ${site}/llms.txt`,
    ''
  ].join('\n')
  return body
})
