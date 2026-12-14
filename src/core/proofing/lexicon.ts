/**
 * Schreibprüfung — the curated word lists of the proofing engine.
 *
 * The engine does not try to replace a dictionary: the browser checks every
 * word against its own dictionary, and these entries add what a dictionary
 * cannot do — a repeated word, a known frequent typo with its correction, and
 * a phrase that is almost always meant differently.
 *
 * Every entry was verified by hand. A false positive costs the writer more
 * than a missed typo, so nothing enters these lists on a hunch. The lists of
 * one language live beside the language: the English ones in `lexiconEn.ts`,
 * the German ones in `lexiconDe.ts`.
 */

import type { ProofLanguage } from './types';
import { indexConfusables, type ConfusableRule } from './confusables';
import { EN_CONFUSABLES } from './confusablesEn';
import { DE_CONFUSABLES } from './confusablesDe';
import { EN_ALLOWED_REPEATS, EN_MISSPELLINGS, EN_PHRASES, EN_STOPWORDS } from './lexiconEn';
import { DE_ALLOWED_REPEATS, DE_MISSPELLINGS, DE_PHRASES, DE_STOPWORDS } from './lexiconDe';

/** A correction of a single word. */
export interface MisspellingEntry {
  /** What the text says, lower-cased. */
  wrong: string;
  /** What it should say. */
  right: string;
}

/** A correction of a fixed phrase. */
export interface PhraseEntry {
  /** The words as they stand in the text, lower-cased. */
  wrong: string[];
  /** The phrase the fix writes. */
  right: string;
}

/** Everything the engine knows about one language. */
export interface ProofLexicon {
  /** Frequent typos with their correction. */
  misspellings: Map<string, string>;
  /** Fixed phrases that are almost always meant differently. */
  phrases: PhraseEntry[];
  /** Words that are spelled correctly and wrong in their context, by the word. */
  confusables: Map<string, ConfusableRule[]>;
  /** Reduplications that are correct as they are ("had had"). */
  allowedRepeats: Set<string>;
  /** The words that decide which language a text is written in. */
  stopwords: Set<string>;
}

function toMap(entries: MisspellingEntry[]): Map<string, string> {
  return new Map(entries.map((entry) => [entry.wrong, entry.right]));
}

function toSet(words: string[]): Set<string> {
  return new Set(words);
}

/** The lexicon of one language. */
export const PROOF_LEXICONS: Record<ProofLanguage, ProofLexicon> = {
  en: {
    misspellings: toMap(EN_MISSPELLINGS),
    phrases: EN_PHRASES,
    confusables: indexConfusables(EN_CONFUSABLES),
    allowedRepeats: toSet(EN_ALLOWED_REPEATS),
    stopwords: toSet(EN_STOPWORDS),
  },
  de: {
    misspellings: toMap(DE_MISSPELLINGS),
    phrases: DE_PHRASES,
    confusables: indexConfusables(DE_CONFUSABLES),
    allowedRepeats: toSet(DE_ALLOWED_REPEATS),
    stopwords: toSet(DE_STOPWORDS),
  },
};
