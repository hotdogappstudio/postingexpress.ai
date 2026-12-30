// Shared labels for the Learn hub. Level and topic keys must match content.config.ts.
// The labels stay in English here, marked with phrase(). The page that shows one puts it in the reader's language
// with tx(). The server reads this file too (server/routes/llms.txt.get.ts, always English), so phrase() is
// brought in by hand here instead of automatically, and nothing in this file may need a page to work.
import { phrase } from '../../shared/utils/phrases'

export type LearnLevel = 'beginner' | 'intermediate' | 'advanced'
export type LearnTopic = 'basics' | 'geo' | 'technical' | 'content' | 'local' | 'ecommerce' | 'asia' | 'measurement'

export interface LearnArticleCard {
  path: string
  title: string
  description?: string
  level: LearnLevel
  topic: LearnTopic
  updated: string
  readMinutes: number
  paths?: string[]
}

/** Position of an article in a learning path, from its "path:position" entries. undefined when it is not in that path. */
export function pathPosition(paths: string[] | undefined, key: string): number | undefined {
  const hit = paths?.find(p => p.startsWith(`${key}:`))
  return hit ? Number(hit.split(':')[1]) : undefined
}

/** The articles in one learning path, in order. */
export function articlesInPath<T extends { paths?: string[] }>(all: T[], key: string): T[] {
  return all
    .filter(a => pathPosition(a.paths, key) !== undefined)
    .sort((a, b) => pathPosition(a.paths, key)! - pathPosition(b.paths, key)!)
}

export const LEARN_LEVELS: { key: LearnLevel; label: string; blurb: string; badge: string; dot: string }[] = [
  { key: 'beginner', label: phrase('Beginner'), blurb: phrase('New to SEO or GEO? Start here. Plain English, no jargon.'), badge: 'bg-emerald-50 text-emerald-700', dot: 'bg-emerald-500' },
  { key: 'intermediate', label: phrase('Intermediate'), blurb: phrase('You know the basics. Learn the workflows that move rankings and AI mentions.'), badge: 'bg-amber-50 text-amber-700', dot: 'bg-amber-500' },
  { key: 'advanced', label: phrase('Advanced'), blurb: phrase('Entities, retrieval, crawl data and measurement for specialists.'), badge: 'bg-rose-50 text-rose-700', dot: 'bg-rose-500' }
]

export const LEARN_TOPICS: { key: LearnTopic; label: string }[] = [
  { key: 'basics', label: phrase('SEO basics') },
  { key: 'geo', label: phrase('GEO and AI search') },
  { key: 'technical', label: phrase('Technical') },
  { key: 'content', label: phrase('Content') },
  { key: 'local', label: phrase('Local') },
  { key: 'ecommerce', label: phrase('E-commerce and platforms') },
  { key: 'asia', label: phrase('Asia and languages') },
  { key: 'measurement', label: phrase('Measurement') }
]

// Learning paths: an article joins a path by listing "<path-key>" in its frontmatter `paths`, ordered by its `order`.
export const LEARN_PATHS: { key: string; title: string; blurb: string }[] = [
  { key: 'beginner', title: phrase('Complete beginner'), blurb: phrase('From "what is SEO?" to your first real fixes.') },
  { key: 'platform', title: phrase('Shopify, Wix or WordPress owner'), blurb: phrase('Platform-specific steps plus the essentials.') },
  { key: 'ai', title: phrase('Get recommended by ChatGPT'), blurb: phrase('How AI assistants pick sources, and how to become one.') }
]

export const levelOf = (key: string) => LEARN_LEVELS.find(l => l.key === key)
export const topicLabel = (key: string) => LEARN_TOPICS.find(t => t.key === key)?.label ?? key

// The date shown on a guide (formatDate) is in app/utils/dates.ts: it needs the reader's language, which the server does not have.
