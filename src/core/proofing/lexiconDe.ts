/**
 * Schreibprüfung — the curated word lists of the German language.
 *
 * The entries are deliberately hand-checked and narrow: a false positive costs
 * the writer more than a missed typo, so nothing enters this file on a hunch.
 * The browser checks every word against its own dictionary; these entries add
 * what a dictionary cannot do — a repeated word, a known frequent typo with
 * its correction, and a phrase that is almost always meant differently.
 *
 * A phrase fixes the words, never their case: "im Prinzip" in lower case is
 * the dictionary's finding, not the engine's, and a writer who keeps every
 * word small on purpose would otherwise be reported time and again. That is
 * why no phrase below differs from its fix by a capital alone.
 */

import type { MisspellingEntry, PhraseEntry } from './lexicon';

/** German typos that occur often enough to be worth a rule. */
export const DE_MISSPELLINGS: MisspellingEntry[] = [
  { wrong: 'addresse', right: 'Adresse' },
  { wrong: 'allerding', right: 'allerdings' },
  { wrong: 'anscheind', right: 'anscheinend' },
  { wrong: 'aufjedenfall', right: 'auf jeden Fall' },
  { wrong: 'auserdem', right: 'außerdem' },
  { wrong: 'ausversehen', right: 'aus Versehen' },
  { wrong: 'dadruch', right: 'dadurch' },
  { wrong: 'defintiv', right: 'definitiv' },
  { wrong: 'desweiteren', right: 'des Weiteren' },
  { wrong: 'eigendlich', right: 'eigentlich' },
  { wrong: 'einbischen', right: 'ein bisschen' },
  { wrong: 'garnicht', right: 'gar nicht' },
  { wrong: 'garnichts', right: 'gar nichts' },
  { wrong: 'gelgentlich', right: 'gelegentlich' },
  { wrong: 'heist', right: 'heißt' },
  { wrong: 'hervoragend', right: 'hervorragend' },
  { wrong: 'korregieren', right: 'korrigieren' },
  { wrong: 'korigieren', right: 'korrigieren' },
  { wrong: 'manchesmal', right: 'manches Mal' },
  { wrong: 'meinentwegen', right: 'meinetwegen' },
  { wrong: 'nähmlich', right: 'nämlich' },
  { wrong: 'standart', right: 'Standard' },
  { wrong: 'standarts', right: 'Standards' },
  { wrong: 'standartmäßig', right: 'standardmäßig' },
  { wrong: 'sytem', right: 'System' },
  { wrong: 'unwarscheinlich', right: 'unwahrscheinlich' },
  { wrong: 'überhaubt', right: 'überhaupt' },
  { wrong: 'vieleicht', right: 'vielleicht' },
  { wrong: 'viellecht', right: 'vielleicht' },
  { wrong: 'vorraus', right: 'voraus' },
  { wrong: 'vorrausgesetzt', right: 'vorausgesetzt' },
  { wrong: 'vorraussetzung', right: 'Voraussetzung' },
  { wrong: 'vorallem', right: 'vor allem' },
  { wrong: 'wahrcheinlich', right: 'wahrscheinlich' },
  { wrong: 'wärend', right: 'während' },
  { wrong: 'wiederrum', right: 'wiederum' },
  { wrong: 'wiederspiegeln', right: 'widerspiegeln' },
  { wrong: 'wiedersprechen', right: 'widersprechen' },
  { wrong: 'wiederspruch', right: 'Widerspruch' },
  { wrong: 'wiedersprüchlich', right: 'widersprüchlich' },
  { wrong: 'zumindestens', right: 'zumindest' },
  // Pre-1996 spellings: a modern German text does not use them.
  { wrong: 'anlaß', right: 'Anlass' },
  { wrong: 'bißchen', right: 'bisschen' },
  { wrong: 'bewußt', right: 'bewusst' },
  { wrong: 'daß', right: 'dass' },
  { wrong: 'einfluß', right: 'Einfluss' },
  { wrong: 'guß', right: 'Guss' },
  { wrong: 'läßt', right: 'lässt' },
  { wrong: 'mißverständnis', right: 'Missverständnis' },
  { wrong: 'muß', right: 'muss' },
  { wrong: 'mußte', right: 'musste' },
  { wrong: 'paßt', right: 'passt' },
  { wrong: 'paßte', right: 'passte' },
  { wrong: 'prozeß', right: 'Prozess' },
  { wrong: 'schloß', right: 'Schloss' },
  { wrong: 'schluß', right: 'Schluss' },
  { wrong: 'schlußendlich', right: 'schlussendlich' },
  { wrong: 'wußte', right: 'wusste' },
  { wrong: 'wußten', right: 'wussten' },
];

/**
 * German phrases that are almost always meant differently.
 *
 * Every fix replaces the words, not their case: a phrase may only fire where
 * the words themselves are the mistake, as "seid" for "seit" or a doubled
 * letter that only exists in the mistaken form.
 */
export const DE_PHRASES: PhraseEntry[] = [
  // "seid dem" is a slip for "seit dem"; "seid demütig" is a different word and
  // therefore a different token.
  { wrong: ['seid', 'dem'], right: 'seit dem' },
  // "seid Jahren" has no reading as a sentence of its own, unlike "seid der
  // Meinung", which is why it may be fixed and that one may not.
  { wrong: ['seid', 'jahren'], right: 'seit Jahren' },
  // The doubled "r" of "vorraus" exists only in the slip; the phrase carries
  // the capital of the noun, the bare word below stays an adverb.
  { wrong: ['im', 'vorraus'], right: 'im Voraus' },
];

/** German words that decide which language a text is written in. */
export const DE_STOPWORDS: string[] = [
  'aber', 'als', 'auch', 'auf', 'aus', 'bei', 'bis', 'das', 'dass', 'dem', 'den', 'der',
  'des', 'die', 'ein', 'eine', 'einen', 'einer', 'es', 'für', 'hat', 'haben', 'ich', 'im',
  'in', 'ist', 'mit', 'nicht', 'noch', 'nur', 'oder', 'sie', 'sind', 'über', 'und', 'von',
  'vor', 'war', 'was', 'wenn', 'werden', 'wie', 'wir', 'wird', 'zu', 'zum', 'zur',
];

/** The words a repetition rule must not report. */
export const DE_ALLOWED_REPEATS: string[] = ['so', 'sehr', 'ganz'];
