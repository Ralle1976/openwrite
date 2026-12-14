/**
 * Schreibprüfung — which language a text is written in.
 *
 * The detection counts the stopwords of both languages and takes the clearly
 * stronger one. A text that does not decide the question gets no answer, and
 * the caller falls back to the language of the interface.
 */

import { PROOF_LEXICONS } from './lexicon';
import type { ProofLanguage } from './types';

/** Below this many stopword hits a text does not decide the question. */
const MIN_HITS = 3;

/** The stronger language must have at least this many times the hits. */
const MIN_RATIO = 1.5;

const WORD_RE = /[\p{L}\p{M}]+(?:['’][\p{L}\p{M}]+)*/gu;

export function detectLanguage(text: string): ProofLanguage | null {
  if (!text) return null;

  let en = 0;
  let de = 0;
  const enStop = PROOF_LEXICONS.en.stopwords;
  const deStop = PROOF_LEXICONS.de.stopwords;

  for (const match of text.toLowerCase().matchAll(WORD_RE)) {
    const word = match[0];
    if (enStop.has(word)) en += 1;
    if (deStop.has(word)) de += 1;
  }

  if (en + de < MIN_HITS) return null;
  if (en >= de * MIN_RATIO) return 'en';
  if (de >= en * MIN_RATIO) return 'de';
  return null;
}
