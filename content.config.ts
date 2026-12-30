import { defineContentConfig, defineCollection, z } from '@nuxt/content'
import { UI_LANGUAGES, UI_LANGUAGE_DEFAULT } from './shared/utils/uiLanguages'
import { learnCollectionName, learnFolder } from './shared/utils/learnGuides'

// What a guide says about itself in its first lines.
const guide = z.object({
  level: z.enum(['beginner', 'intermediate', 'advanced']),
  topic: z.enum(['basics', 'geo', 'technical', 'content', 'local', 'ecommerce', 'asia', 'measurement']),
  published: z.string(),
  updated: z.string(),
  readMinutes: z.number(),
  // Short answer box shown at the top of the article and used as the summary for AI assistants.
  takeaways: z.array(z.string()),
  faq: z.array(z.object({ q: z.string(), a: z.string() })).optional(),
  // File names (without .md) of related articles.
  related: z.array(z.string()).optional(),
  // Learning paths this article belongs to, each with its position: "ai:3" means third in the "ai" path.
  paths: z.array(z.string().regex(/^[a-z-]+:\d+$/, 'Use "<path>:<position>", for example "ai:3"')).optional(),
  // What the inline "check this on your site" call to action says.
  cta: z.object({ text: z.string(), button: z.string(), to: z.string().optional() }).optional()
})

// A guide in another language also says which English it was translated from (see shared/utils/learnGuides.ts).
const translatedGuide = guide.extend({
  translatedFrom: z.string(),
  // Only on a translation of a guide staff wrote in the admin area, whose English is in the database.
  editor: z.boolean().optional(),
  translatedFromCard: z.string().optional()
})

// Every file in content/learn/*.md becomes a page at /learn/<file-name>.
// Its translations are the files with the same name in content/learn/<language>/: one list per language, shown at
// /<language>/learn/<file-name>. Inside its list a translation has the same address as its English guide.
// Frontmatter is checked at build time, so a missing field fails the build instead of shipping a broken article.
export default defineContentConfig({
  collections: {
    learn: defineCollection({ type: 'page', source: 'learn/*.md', schema: guide }),
    ...Object.fromEntries(UI_LANGUAGES.filter(l => l.code !== UI_LANGUAGE_DEFAULT).map(l => [
      learnCollectionName(l.code),
      defineCollection({ type: 'page', source: { include: `${learnFolder(l.code)}/*.md`, prefix: '/learn' }, schema: translatedGuide })
    ]))
  }
})
