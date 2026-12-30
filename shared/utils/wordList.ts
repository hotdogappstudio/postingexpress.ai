import { fillPhrase, phrase, type Say } from './phrases'

/**
 * A list of names in words: "Monday", "Monday and Friday", "Monday, Wednesday and Friday".
 *
 * The comma and the "and" are sentences of their own, so each language joins a list its own way (Chinese and
 * Japanese write "、" where English writes ", "). `say` puts them into words: left out the list is in English, a page
 * hands over tx(), the server sayFor(event). The names themselves are handed over ready to show.
 */
export function listInWords(names: readonly string[], say: Say = fillPhrase): string {
  if (names.length < 2) return names.join('')
  const start = names.slice(0, -1).reduce((list, next) => say(phrase('{list}, {next}'), { list, next }))
  return say(phrase('{list} and {last}'), { list: start, last: names[names.length - 1]! })
}
