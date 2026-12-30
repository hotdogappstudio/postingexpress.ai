/**
 * What an article's cover picture must show, for the free check sample and for paid articles alike.
 *
 * The description is written the way a person would brief a photographer: short, plain, and about real life. An
 * article about a thing shows the thing. An article about something nobody can photograph (software, search
 * rankings, AI) shows the person the article is written for, in their own world, with the result they want plain to
 * see: a shop owner smiling at her computer, a chart with a rising line behind her.
 *
 * Between 21 and 25 December 2026 such a topic was drawn as a "3D concept scene that turns the idea into objects",
 * and a person at a computer was not allowed. The owner could not tell what those pictures were about (a shop inside
 * a glass sphere, a parcel labelled "GEO"), so that kind of picture is no longer asked for. Descriptions saved in
 * those days still start with "Computer graphic:" and are still drawn as one.
 */
export type CoverMedium = 'photo' | 'graphic'

const GRAPHIC_START = /^\s*computer graphic\s*:/i

/** What the picture is of. The same choice for an article's first cover and for every "Re-generate". */
const COVER_SUBJECT = `a) The article is about a thing people can see or hold (a product, food, a place, a craft): show that thing itself.
  b) The article is about something nobody can photograph (software, AI, search rankings, websites, marketing, data, money, rules): show the person the article is written for, in their own world (their shop, office, home or street), with the result they want plain to see. For an article on how an online shop gets found on Google, that could be the owner of a small online shop smiling at her computer among parcels and shelves of stock, with a chart on the wall behind her whose line goes up. Other signs of a result: parcels stacked ready to post, a customer finding the shop on a phone, two colleagues pleased with what a tablet shows. These are examples only: choose the person, the place and the sign that fit this business and this article.`

/** One picture, one idea: a description that lists a chart, a phone and a courier bag is drawn as a cluttered room. */
const COVER_SIMPLE = 'Keep it to one simple scene that reads at a glance: one place, one or two people, one action, one sign of the result. Leave out everything else.'

/** What a cover never shows. */
const COVER_BANS = `Never an abstract or symbolic scene: no floating objects, glowing networks, giant magnifying glasses, robots or 3D concept art standing for an idea.
  No readable words, numbers, logos or brand names anywhere, screens, signs and charts included: on those, simple shapes only (a rising line, bars, a map pin).`

/** What the article writer is told to put in `imagePrompt`. Follows "- imagePrompt: " in the writer's instructions. */
export const COVER_WRITER_RULE = `a description in English of one cover photograph for this article, written the way a person would brief a photographer: short and plain, 2 or 3 sentences, at most 60 words, so a reader can guess the topic from the picture alone. Start with "Photograph:".
  First decide what the picture is of:
  ${COVER_SUBJECT}
  Then say the place, who or what is in it and what is happening, and for b) the one thing that shows the result. ${COVER_SIMPLE} People are adults who look local to the market the article is written for, and pleased rather than posed.
  ${COVER_BANS}
  Do not name the light, the colours or the camera: they are chosen afterwards.`

/**
 * What the writer of a paid article is told on top, so a website's covers do not all look alike. `earlier` are the
 * descriptions of the website's recent covers. Follows COVER_WRITER_RULE.
 */
export function coverVarietyRule(earlier: string[] = []): string {
  const made = earlier.map(d => d.replace(/\s+/g, ' ').trim()).filter(Boolean)
  return `
  Do not reach for the same picture every time. For a thing, a close-up, hands at work, a workshop, a shelf or a wide view are all fine, not always a person standing at a shop counter. For a person, it need not be a woman at a desk: vary who it is (the owner, a member of staff, a customer; a man or a woman; younger or older), where they are and what they are doing.${made.length ? `
  These are the cover descriptions of this website's recent articles. This cover must not look like any of them: choose a different place, a different person doing something else and a different sign of the result, or a different view of the thing:
${JSON.stringify(made)}` : ''}`
}

/** A description saved before the writer named the kind of picture has no such start, and stays a photograph. */
export function coverMedium(description: string): CoverMedium {
  return GRAPHIC_START.test(description) ? 'graphic' : 'photo'
}

/** The closing line for the image model: the kind of picture, its shape, and what lettering it may carry. */
export function coverRules(medium: CoverMedium): string {
  return medium === 'graphic'
    ? 'Landscape 16:9 detailed 3D computer graphic, not a photograph. No text except the one short label given in quotes above, spelled exactly; if no label is given, no text at all. No logos, no brand names.'
    : 'Landscape 16:9 photograph. No text, no words, no logos, no brand names.'
}

/**
 * The whole request for the image model. `title` tells it what the article is about, so the picture stays on the
 * topic; it is never drawn. `note` is one extra sentence about the look (a lighting style, or who the people are).
 */
export function coverRequest(title: string | null | undefined, description: string, note = ''): string {
  // Quotes are kept for the label alone, so the image model cannot take the title for lettering to draw.
  const topic = (title ?? '').replace(/["“”]/g, '').replace(/\s+/g, ' ').trim()
  const scene = description.replace(/\s+/g, ' ').trim().replace(/[.\s]+$/, '')
  return [
    topic ? `Cover picture for an article about: ${topic} (for meaning only, never draw these words).` : '',
    `${scene}.`,
    note.trim(),
    coverRules(coverMedium(description))
  ].filter(Boolean).join(' ')
}

// ---------- "Re-generate": another cover for an article that already has one ----------
//
// An article's first cover is drawn from the description its writer gave. Sending that description again, even with
// "make it different" added, brings back the same objects in front of a new wall: the image model draws what the
// description says. So each further cover gets a description of its own, written by a small text model that is told
// what the earlier covers showed, and the image model is sent that new description alone.

const KIND_START = /^\s*(?:photograph|photo|computer graphic)\s*:\s*/i

/**
 * What the text model is told about the article. The language it is written in and the country its readers live in
 * ("HK", as the article's writer is told it) say who the people in the picture are: an English article for a Hong
 * Kong website was once given "a Chicago woman".
 */
export interface CoverArticle { title: string; keyword?: string | null; language?: string | null; country?: string | null }

/**
 * What the small text model is asked, to get the description of another cover. `first` is the description the
 * article's first cover was drawn from, `earlier` the descriptions of the covers re-generated since.
 * What the picture is of comes before its background: an owner who re-generates is mostly unhappy with that.
 */
export function coverIdeaRequest(article: CoverArticle, first: string, earlier: string[] = []): string {
  const made = [first, ...earlier].map(d => d.replace(/\s+/g, ' ').trim()).filter(Boolean)
  return `A blog article already has a cover picture. Its owner pressed "Re-generate" because they want a different one. Describe ONE new cover photograph for it, in English, the way a person would brief a photographer: short and plain, 2 or 3 sentences, at most 60 words.

Article title: ${article.title.replace(/\s+/g, ' ').trim()}${article.keyword?.trim() ? `\nMain keyword: ${article.keyword.trim()}` : ''}${article.language?.trim() ? `\nWritten in: ${article.language.trim()}` : ''}${article.country?.trim() ? `\nIts readers live in (country code): ${article.country.trim()}` : ''}
${made.length ? `Covers already made for this article:\n${made.map((d, i) => `${i + 1}. ${d}`).join('\n')}` : 'The cover it has now shows the most obvious picture for this title.'}

What matters, most important first:
1. The topic stays. A reader must still guess what the article is about from the new picture alone. Decide what the picture is of:
  ${COVER_SUBJECT}
2. What the picture is of must look clearly different from every cover above, at a glance and as a small thumbnail. Owners re-generate mostly because they do not like what the picture shows, not its background.
  For a) show the same kind of thing the title names, never a neighbouring kind (an article about T-shirts shows a T-shirt, not another sort of top), keep the article's point in the picture (what is being chosen, compared, measured or done), and change at least two of these: which example of it is shown, how many there are, its colour, its form or state (worn or in use rather than on display, being made, being measured, opened, packed), how much of the picture it fills.
  For b) show another person (the owner, a member of staff or a customer; a man instead of a woman; younger or older) doing something else, with another sign of the result.
  If the covers above are abstract or symbolic scenes, do not make another one: show b).
  Never the same subject in the same arrangement with a new wall behind it.
3. Then put it in a different place, with a different background.

Rules:
- Start with "Photograph:". Say who or what the picture is of first, then the place and what is happening.
- ${COVER_SIMPLE}
- People are adults who look local to the place this article is written for: the place the title names if it names one, otherwise the country its readers live in if one is given above, otherwise the place the covers above show. Name that place in the description ("a Hong Kong shop owner"). If nothing tells you the place, name none: never make one up. They look pleased rather than posed.
- ${COVER_BANS}
- Do not name the light, the time of day or the camera: they are added afterwards.`
}

/**
 * The text model's answer, made fit to draw from: one line, no longer than a cover description, and a photograph
 * whatever kind of picture the answer named. Empty when the answer is too short to be a description.
 */
export function cleanCoverIdea(answer: string): string {
  const scene = answer.replace(/\s+/g, ' ').trim().replace(KIND_START, '').slice(0, 600).trim()
  return scene.length < 30 ? '' : `Photograph: ${scene}`
}

/**
 * The description used when the text model gave no usable answer, so "Re-generate" still makes a picture. It names
 * no scene at all: with only the article's title to go on, the image model cannot repeat an earlier cover.
 */
export const COVER_FALLBACK = 'Photograph: what this article is about, shown in real life. If it is about a thing, one example of that thing in use or being handled, seen close up. If it is about something nobody can photograph, the person the article is written for, in their own shop, office, home or street, pleased with a result that can be seen in the picture. One simple scene. Never an abstract or symbolic scene'
