/**
 * A Google search for "how to <fix title> on <platform>", so someone who isn't technical can jump straight
 * to step-by-step help for the tool their website is built with. "Give each page one main heading" on a
 * Shopify shop becomes "how to give each page one main heading on shopify". No platform, no "on ...".
 */
export const howToSearchUrl = (title: string, platform?: string | null) => {
  const task = title.trim().replace(/[.!]+$/, '')
  const phrase = `how to ${task.charAt(0).toLowerCase()}${task.slice(1)}${platform ? ` on ${platform}` : ''}`
  return `https://www.google.com/search?q=${encodeURIComponent(phrase)}`
}
