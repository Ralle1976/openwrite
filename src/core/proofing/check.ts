/**
 * Schreibprüfung — the rules that look at the words of a document.
 *
 * Four rules, all of them chosen for precision: a word that is repeated right
 * behind itself, a known frequent typo, a fixed phrase that is almost always
 * meant differently, and a word that is spelled correctly and still wrong in
 * its context. Nothing here guesses at a word it does not know — the browser
 * checks every word against its own dictionary.
 */

import { findConfusables } from './confusables';
import { PROOF_LEXICONS, type PhraseEntry } from './lexicon';
import { collectProofRuns, matchCase, tokensAreAdjacent } from './words';
import type { ProofDoc, ProofIssue, ProofLanguage, ProofRun } from './types';

/** A document longer than this is not checked; the panel stays empty. */
export const MAX_PROOF_CHARS = 400_000;

/** The panel never lists more than this many findings. */
export const MAX_PROOF_ISSUES = 400;

export interface ProofCheckOptions {
  /** `null` switches the proofing off. */
  language: ProofLanguage | null;
  /** Lower-cased keys the writer asked to be left alone. */
  ignored: ReadonlySet<string>;
}

/** An acronym is not a typo: `NASA` stays `NASA`. */
export function isAcronym(text: string): boolean {
  return text.length >= 2 && text === text.toUpperCase() && text !== text.toLowerCase();
}

/** Find the phrases of the lexicon inside one run and mark the words they use. */
function findPhrases(
  run: ProofRun,
  phrases: PhraseEntry[],
  ignored: ReadonlySet<string>,
  issues: ProofIssue[],
  used: Set<number>,
): void {
  for (const phrase of phrases) {
    const key = phrase.wrong.join(' ');
    if (ignored.has(key)) continue;

    for (let i = 0; i + phrase.wrong.length <= run.tokens.length; i += 1) {
      const slice = run.tokens.slice(i, i + phrase.wrong.length);
      if (slice.some((_, index) => used.has(i + index))) continue;
      if (!slice.every((token, index) => token.text.toLowerCase() === phrase.wrong[index])) {
        continue;
      }
      let joined = true;
      for (let index = 1; index < slice.length; index += 1) {
        if (!tokensAreAdjacent(run, slice[index - 1], slice[index])) {
          joined = false;
          break;
        }
      }
      if (!joined) continue;

      const first = slice[0];
      const last = slice[slice.length - 1];
      for (let index = 0; index < slice.length; index += 1) used.add(i + index);
      issues.push({
        kind: 'phrase',
        from: first.from,
        to: last.to,
        text: run.text.slice(first.offset, last.offset + last.text.length),
        replacement: matchCase(first.text, phrase.right),
        key,
      });
    }
  }
}

/** Find the repeated words and the known typos of one run. */
function findWordIssues(
  run: ProofRun,
  language: ProofLanguage,
  ignored: ReadonlySet<string>,
  issues: ProofIssue[],
  used: Set<number>,
): void {
  const lexicon = PROOF_LEXICONS[language];
  const tokens = run.tokens;

  for (let i = 0; i < tokens.length; i += 1) {
    const token = tokens[i];
    if (used.has(i)) continue;
    const key = token.text.toLowerCase();

    // A word that stands right behind itself: the fix keeps one of them.
    const next = tokens[i + 1];
    if (
      next &&
      !used.has(i + 1) &&
      key.length >= 2 &&
      key === next.text.toLowerCase() &&
      !lexicon.allowedRepeats.has(key) &&
      !ignored.has(key) &&
      tokensAreAdjacent(run, token, next)
    ) {
      used.add(i + 1);
      issues.push({
        kind: 'repeated',
        from: token.from,
        to: next.to,
        text: run.text.slice(token.offset, next.offset + next.text.length),
        replacement: token.text,
        key,
      });
      continue;
    }

    if (ignored.has(key) || isAcronym(token.text)) continue;
    const correction = lexicon.misspellings.get(key);
    if (!correction) continue;
    issues.push({
      kind: 'misspelling',
      from: token.from,
      to: token.to,
      text: token.text,
      replacement: matchCase(token.text, correction),
      key,
    });
  }
}

/**
 * Every finding of the given runs, in document order.
 *
 * Returns an empty list when the proofing is switched off or when the text is
 * longer than the engine reads.
 */
export function issuesFromRuns(runs: ProofRun[], options: ProofCheckOptions): ProofIssue[] {
  if (!options.language) return [];

  const size = runs.reduce((sum, run) => sum + run.text.length, 0);
  if (size > MAX_PROOF_CHARS) return [];

  const issues: ProofIssue[] = [];
  for (const run of runs) {
    const lexicon = PROOF_LEXICONS[options.language];
    const used = new Set<number>();
    findPhrases(run, lexicon.phrases, options.ignored, issues, used);
    findConfusables(run, lexicon.confusables, options.ignored, issues, used);
    findWordIssues(run, options.language, options.ignored, issues, used);
  }

  return issues.sort((a, b) => a.from - b.from).slice(0, MAX_PROOF_ISSUES);
}

/** The plain text of the given runs, for the language detection. */
export function textOfRuns(runs: ProofRun[]): string {
  return runs.map((run) => run.text).join(' ');
}

/** Every finding of a document, in document order. */
export function collectProofIssues(doc: ProofDoc, options: ProofCheckOptions): ProofIssue[] {
  return issuesFromRuns(collectProofRuns(doc), options);
}

/** The plain text of a document, for the language detection. */
export function proofText(doc: ProofDoc): string {
  return textOfRuns(collectProofRuns(doc));
}
