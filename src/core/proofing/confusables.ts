/**
 * Schreibprüfung — the context rule for words that are spelled correctly and
 * still wrong.
 *
 * A dictionary cannot help here: `das` and `dass` are both words, and so are
 * `its` and `it's`. What decides is the neighbourhood, so every rule below
 * names the words that must stand directly in front of or behind the word.
 * The rules are narrow on purpose — a false positive costs the writer more
 * than a missed slip, so a rule only fires where the context leaves no other
 * reading.
 */

import { matchCase, tokensAreAdjacent } from './words';
import type { ProofIssue, ProofRun, ProofToken } from './types';

/** One confusable word with the context that makes it wrong. */
export interface ConfusableRule {
  /** The word as it stands in the text, lower-cased. */
  wrong: string;
  /** The word the fix writes instead, lower-cased; the case of the text is kept. */
  right: string;
  /** The words that must stand directly behind it, in reading order. */
  after?: readonly string[];
  /** The words that must stand directly in front of it, in reading order. */
  before?: readonly string[];
  /** The words one of which must stand directly in front of it. */
  beforeAny?: readonly string[];
  /** The words that must not stand directly in front of it. */
  notBefore?: readonly string[];
  /** When true the context words must be written exactly as the rule lists them. */
  cased?: boolean;
}

/**
 * The key an ignore is stored under: the word together with the context that
 * made it a finding, so ignoring `das es` does not silence a different rule
 * about `das`.
 */
export function confusableKey(rule: ConfusableRule): string {
  return [...(rule.before ?? []), rule.wrong, ...(rule.after ?? [])].join(' ').toLowerCase();
}

function wordMatches(token: ProofToken, word: string, cased: boolean): boolean {
  return cased ? token.text === word : token.text.toLowerCase() === word.toLowerCase();
}

/** Whether `words` stand directly behind the token at `index`, in order. */
function fitsAfter(
  run: ProofRun,
  tokens: ProofToken[],
  index: number,
  words: readonly string[],
  cased: boolean,
): boolean {
  for (let offset = 0; offset < words.length; offset += 1) {
    const previous = tokens[index + offset];
    const token = tokens[index + offset + 1];
    if (!previous || !token) return false;
    if (!wordMatches(token, words[offset], cased)) return false;
    if (!tokensAreAdjacent(run, previous, token)) return false;
  }
  return true;
}

/** Whether `words` stand directly in front of the token at `index`, in order. */
function fitsBefore(
  run: ProofRun,
  tokens: ProofToken[],
  index: number,
  words: readonly string[],
  cased: boolean,
): boolean {
  const first = index - words.length;
  if (first < 0) return false;
  for (let offset = 0; offset < words.length; offset += 1) {
    const token = tokens[first + offset];
    if (!wordMatches(token, words[offset], cased)) return false;
    if (offset > 0 && !tokensAreAdjacent(run, tokens[first + offset - 1], token)) return false;
  }
  return tokensAreAdjacent(run, tokens[index - 1], tokens[index]);
}

function fits(rule: ConfusableRule, run: ProofRun, tokens: ProofToken[], index: number): boolean {
  const cased = rule.cased === true;
  if (rule.after && !fitsAfter(run, tokens, index, rule.after, cased)) return false;
  if (rule.before && !fitsBefore(run, tokens, index, rule.before, cased)) return false;
  if (rule.beforeAny) {
    const previous = tokens[index - 1];
    if (
      !previous ||
      !tokensAreAdjacent(run, previous, tokens[index]) ||
      !rule.beforeAny.some((word) => wordMatches(previous, word, cased))
    ) {
      return false;
    }
  }
  if (rule.notBefore) {
    const previous = tokens[index - 1];
    if (
      previous &&
      rule.notBefore.some((word) => wordMatches(previous, word, false)) &&
      tokensAreAdjacent(run, previous, tokens[index])
    ) {
      return false;
    }
  }
  return true;
}

/**
 * Find the confusable words of one run.
 *
 * A token that a phrase or a typo rule already claimed is left alone, so a
 * word is never reported twice.
 */
export function findConfusables(
  run: ProofRun,
  rules: ReadonlyMap<string, readonly ConfusableRule[]>,
  ignored: ReadonlySet<string>,
  issues: ProofIssue[],
  used: Set<number>,
): void {
  const tokens = run.tokens;

  for (let i = 0; i < tokens.length; i += 1) {
    if (used.has(i)) continue;
    const token = tokens[i];
    const candidates = rules.get(token.text.toLowerCase());
    if (!candidates) continue;

    for (const rule of candidates) {
      const key = confusableKey(rule);
      if (ignored.has(key)) continue;
      if (!fits(rule, run, tokens, i)) continue;
      used.add(i);
      issues.push({
        kind: 'confusable',
        from: token.from,
        to: token.to,
        text: token.text,
        replacement: matchCase(token.text, rule.right),
        key,
      });
      break;
    }
  }
}

/** The rules of one language, indexed by the word they look at. */
export function indexConfusables(rules: readonly ConfusableRule[]): Map<string, ConfusableRule[]> {
  const index = new Map<string, ConfusableRule[]>();
  for (const rule of rules) {
    const bucket = index.get(rule.wrong);
    if (bucket) {
      bucket.push(rule);
      continue;
    }
    index.set(rule.wrong, [rule]);
  }
  return index;
}
