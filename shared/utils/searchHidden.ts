/**
 * The one switch that keeps the whole website out of Google and other search engines (asked for by the owner on
 * 2 January 2027, until the name and the domain are chosen). People who have the address can still open every page.
 *
 * On: every answer of the server and every page says "do not list me" (server/middleware/00.headers.ts, app/app.vue),
 * and robots.txt asks the AI crawlers to stay away (server/routes/robots.txt.get.ts). Search engines may still open the
 * pages, on purpose: one that is kept out never reads "do not list me", and can list the bare address.
 *
 * At launch: false. Pages come back in search results by themselves, which can take days or weeks.
 */
export const SITE_HIDDEN_FROM_SEARCH: boolean = true
