/**
 * Schreibprüfung — the English confusable words and the context that makes
 * them wrong.
 *
 * Every rule names the neighbourhood that leaves no other reading. A false
 * positive costs the writer more than a missed slip, so nothing here guesses
 * at a sentence it cannot see.
 */

import type { ConfusableRule } from './confusables';

/**
 * The words that can only belong to "it's", never to the possessive "its".
 *
 * A determiner, a negation or an auxiliary behind a possessive has no reading
 * ("its a", "its not"), which is what makes the rule safe. Words that do have
 * one are not in the list: "its only weakness", "its very existence", "its
 * still waters", "its then owner" and "its now famous founder" all read as a
 * possessive followed by a modifier.
 */
const EN_ITS_FOLLOWERS = [
  'a', 'an', 'the', 'this', 'that', 'these', 'those', 'not', 'been', 'going', 'got',
  'so', 'too', 'no', 'here', 'there', 'because', 'if', 'always', 'never',
];

/**
 * The same for "you're": nothing of this can follow the possessive "your".
 *
 * The gerunds "your doing" and "your being" are left out — "This was your
 * doing" and "your being here" are correct.
 */
const EN_YOUR_FOLLOWERS = [
  'not', 'going', 'so', 'too', 'here', 'there', 'my', 'our', 'their', 'his', 'her', 'its',
  'this', 'that', 'these', 'those', 'because', 'if', 'always', 'never',
];

/** Finite verbs a possessive cannot be followed by ("their is a problem"). */
const EN_THEIR_FOLLOWERS = [
  'is', 'are', 'was', 'were', 'has', 'have', 'had', 'seems', 'seem', 'appears',
  'goes', 'comes', 'should', 'could', 'would', 'must',
];

/** Comparatives that can only be followed by "than". */
const EN_COMPARATIVES = [
  'more', 'less', 'fewer', 'better', 'worse', 'rather', 'other', 'further', 'greater',
  'smaller', 'bigger', 'larger', 'longer', 'shorter', 'faster', 'slower', 'higher',
  'lower', 'older', 'newer', 'cheaper', 'easier', 'harder', 'lighter', 'heavier',
  'deeper', 'wider', 'stronger', 'weaker', 'quicker', 'sooner', 'later', 'earlier',
  'taller', 'thinner', 'richer', 'poorer', 'safer', 'closer', 'farther',
];

/**
 * The words behind which "to" can only be the adverb "too".
 *
 * Every entry is a word that cannot be a verb — "to long", "to close", "to
 * free", "to light", "to empty", "to clean", "to dry", "to slow", "to fast",
 * "to near", "to narrow", "to quiet", "to smooth", "to dull", "to wet", "to
 * loose", "to thin" and "to rough" are infinitives and stay out. "to many" and
 * "to little" stay out as well: "to many a reader" and "to little avail" are
 * readings of their own.
 */
const EN_TOO_FOLLOWERS = [
  'much', 'few', 'late', 'early', 'soon', 'often', 'far', 'big',
  'small', 'large', 'great', 'hard', 'easy', 'hot', 'cold', 'expensive', 'cheap',
  'high', 'low', 'wide', 'heavy', 'old', 'young', 'good', 'bad', 'weak', 'strong',
  'deep', 'shallow', 'thick', 'loud', 'bright', 'dark', 'busy', 'nervous', 'afraid',
  'angry', 'happy', 'sad', 'tired', 'hungry', 'thirsty', 'short', 'tall', 'rich',
  'poor', 'safe', 'quick', 'soft', 'sharp', 'full', 'tight', 'rare', 'common',
  'simple', 'complex',
];

/**
 * The words behind which a "to" in front of an adjective can only be "too".
 *
 * Without this guard the rule would fire on the preposition everywhere it is
 * correct: "due to high demand", "subject to early approval", "compared to
 * last year", "amount to much". A link verb in front of the "to" leaves the
 * adverb as the only reading.
 *
 * Words with a prepositional or idiomatic reading of their own stay out, even
 * where they also intensify the adverb: "the way to good health", "gave it
 * all to good causes", "we got to Hot Springs late" and "she looks to good
 * examples" all read the preposition, so "way", "all", the "get" and the
 * "look" family would break correct sentences. "far" keeps its place: the
 * intensifier is its ordinary reading, and the preposition only appears in an
 * elliptical question. One known residue stays: the analogy idiom ("discipline
 * is to good writing what practice is to performance") still fires — its
 * neighbourhood is the same as the slip it corrects, and the panel only
 * proposes, it never writes on its own.
 */
const EN_TOO_BEFORE = [
  'is', 'are', 'was', 'were', 'be', 'been', 'being', 'am',
  'seems', 'seem', 'seemed', 'feels', 'feel', 'felt',
  'sounds', 'sound', 'sounded', 'tastes', 'taste', 'tasted', 'smells', 'smell', 'smelled',
  'becomes', 'become', 'became', 'stays', 'stay', 'stayed',
  'remains', 'remain', 'remained', 'far', "it's", "that's", "there's",
];

/**
 * English words that are spelled correctly and still wrong in their context.
 *
 * The entries the phrases of the English lexicon already cover — `their is`,
 * `their are`, `your welcome`, `your the`, `your a`, `your an`, `there own` —
 * are not repeated here.
 */
export const EN_CONFUSABLES: ConfusableRule[] = [
  ...EN_ITS_FOLLOWERS.map((word) => ({ wrong: 'its', right: "it's", after: [word] })),
  ...EN_YOUR_FOLLOWERS.map((word) => ({ wrong: 'your', right: "you're", after: [word] })),
  ...EN_THEIR_FOLLOWERS.map((word) => ({ wrong: 'their', right: 'there', after: [word] })),
  ...EN_COMPARATIVES.map((word) => ({ wrong: 'then', right: 'than', before: [word] })),
  // "up to much" stays quiet because "up" is no link verb — the guard in
  // front of the "to" is what keeps every prepositional reading out.
  ...EN_TOO_FOLLOWERS.map((word) => ({
    wrong: 'to',
    right: 'too',
    after: [word],
    beforeAny: EN_TOO_BEFORE,
  })),
  // "advice" and "advise": a modal or an infinitive in front of the noun
  // leaves one reading, and a determiner or a describing adjective in front of
  // the verb leaves one reading. The other pairs that were tried here need the
  // sentence to tell them apart — "the effect", "a loose screw", "more than"
  // and "compared to pretty much" are correct as they stand — which a single
  // word of context cannot do, so they stay out of the list.
  { wrong: 'advice', right: 'advise', beforeAny: ['can', 'could', 'will', 'would', 'should', 'may', 'might', 'must', 'to', 'please'] },
  { wrong: 'advise', right: 'advice', beforeAny: ['the', 'my', 'your', 'our', 'their', 'his', 'her', 'good', 'bad', 'sound', 'legal', 'medical'] },
];
