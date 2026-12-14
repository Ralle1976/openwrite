/**
 * Schreibprüfung — the German confusable words and the context that makes
 * them wrong.
 *
 * Every rule names the neighbourhood that leaves no other reading. A false
 * positive costs the writer more than a missed slip, so nothing here guesses
 * at a sentence it cannot see.
 */

import type { ConfusableRule } from './confusables';

/**
 * The pronouns a German clause may start its subject with.
 *
 * `ihr` is deliberately missing: "das ihr Haus" is a demonstrative with a
 * possessive behind it, and the rule below could not tell it from a
 * subordinate clause. The pronouns that are also a noun keep their capital:
 * "das Es" and "das Ich" are the terms of psychoanalysis, "das Du" is the
 * informal address an employer offers, and "das Wir" is the we of a team — a
 * lower-case pronoun is what the conjunction needs.
 */
const DE_SUBJECT_PRONOUNS: readonly { word: string; cased?: boolean }[] = [
  { word: 'es', cased: true },
  { word: 'er' },
  { word: 'sie' },
  { word: 'ich', cased: true },
  { word: 'du', cased: true },
  { word: 'wir', cased: true },
  { word: 'man' },
];

/** German words that are spelled correctly and still wrong in their context. */
export const DE_CONFUSABLES: ConfusableRule[] = [
  // "das" directly in front of a subject pronoun can only be the conjunction
  // "dass" — a demonstrative would need a comma behind it ("Er zeigte auf das,
  // es war blau"), and a comma ends the neighbourhood.
  ...DE_SUBJECT_PRONOUNS.map(({ word, cased }) => ({
    wrong: 'das',
    right: 'dass',
    after: [word],
    ...(cased ? { cased: true } : {}),
  })),
  // "seit" behind "ihr" has no reading as a preposition: the "ihr" is the
  // subject, so the verb "seid" is meant. The other direction ("seid dem",
  // "seid Jahren") is a phrase of the German lexicon.
  { wrong: 'seit', right: 'seid', before: ['ihr'] },
  // The fixed phrases with the preposition "wider" — "wider Erwarten", "wider
  // Willen", "wider besseres Wissen", "wider allen Ernstes". The nouns are
  // written with a capital, which keeps "wieder wissen" out.
  { wrong: 'wieder', right: 'wider', after: ['Erwarten'], cased: true },
  { wrong: 'wieder', right: 'wider', after: ['Willen'], cased: true },
  { wrong: 'wieder', right: 'wider', after: ['besseres', 'Wissen'], cased: true },
  { wrong: 'wieder', right: 'wider', after: ['allen', 'Ernstes'], cased: true },
  // A comparative in front of "wie" leaves the standard reading "als". "so"
  // is no comparative, so "so groß wie" keeps quiet, and "weiter wie bisher"
  // and "mehr wie ein König" are readings of their own, so those two words
  // stay out of the list. `beforeAny` names one word of context — `before`
  // would ask for the whole list in a row and never fire.
  { wrong: 'wie', right: 'als', beforeAny: ['besser', 'größer', 'kleiner', 'schneller', 'langsamer', 'höher', 'tiefer', 'näher', 'weniger'] },
];
