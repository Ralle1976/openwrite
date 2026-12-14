/**
 * Schreibprüfung — the words of a document, with their positions.
 *
 * A word may be split by marks (`bo` + `ld` in bold is one word), so the text
 * is collected into runs first, exactly like the search engine does. Text that
 * is not part of the final document is left out: inline code, a code block and
 * a pending deletion are never checked.
 */

import type { ProofDoc, ProofRun, ProofToken } from './types';

/** A word: letters, with apostrophes inside it (`don't`, `l'été`). */
const WORD_RE = /[\p{L}\p{M}]+(?:['’][\p{L}\p{M}]+)*/gu;

/** A URL or an e-mail address; the words inside it are not checked. */
const OPAQUE_RE = /(?:[a-z][a-z0-9+.-]*:\/\/|www\.|mailto:)\S+|[^\s@]+@[^\s@]+\.[^\s@]+/gi;

/** Marks whose text is not part of the prose. */
const SKIPPED_MARKS = new Set(['code', 'deletion']);

/** Blocks whose text is not prose. */
const SKIPPED_BLOCKS = new Set(['codeBlock']);

function inSkippedBlock(doc: ProofDoc, pos: number): boolean {
  const resolved = doc.resolve(pos);
  for (let depth = resolved.depth; depth >= 0; depth -= 1) {
    if (SKIPPED_BLOCKS.has(resolved.node(depth).type.name)) return true;
  }
  return false;
}

function hasSkippedMark(node: { marks?: readonly { type: { name: string } }[] }): boolean {
  return (node.marks ?? []).some((mark) => SKIPPED_MARKS.has(mark.type.name));
}

function wordsOfRun(text: string, positions: number[]): ProofToken[] {
  const opaque = new Set<number>();
  for (const match of text.matchAll(OPAQUE_RE)) {
    for (let i = match.index; i < match.index + match[0].length; i += 1) {
      opaque.add(i);
    }
  }

  const tokens: ProofToken[] = [];
  for (const match of text.matchAll(WORD_RE)) {
    const start = match.index;
    const end = start + match[0].length;
    if (opaque.has(start)) continue;
    tokens.push({
      text: match[0],
      from: positions[start],
      to: positions[end - 1] + 1,
      offset: start,
    });
  }
  return tokens;
}

/** The characters between two words of a run, exactly as they stand in the text. */
export function gapBetweenTokens(run: ProofRun, before: ProofToken, after: ProofToken): string {
  return run.text.slice(before.offset + before.text.length, after.offset);
}

/** Two words belong together when only spaces or tabs stand between them. */
export function tokensAreAdjacent(run: ProofRun, before: ProofToken, after: ProofToken): boolean {
  const gap = gapBetweenTokens(run, before, after);
  return gap.length > 0 && /^[\t ]+$/.test(gap);
}

/** A replacement keeps the capital the original word carried at its start. */
export function matchCase(original: string, replacement: string): string {
  const head = original[0];
  if (!head || head !== head.toUpperCase() || head === head.toLowerCase()) return replacement;
  if (replacement[0] !== replacement[0].toLowerCase()) return replacement;
  return replacement[0].toUpperCase() + replacement.slice(1);
}

/**
 * Split the document into the stretches of text the rules may run through.
 *
 * A run is a sequence of text nodes that sit directly behind each other, so a
 * mark does not break a word; a block node ends the run, so no rule ever
 * reaches from one paragraph into the next.
 */
export function collectProofRuns(doc: ProofDoc): ProofRun[] {
  const runs: { text: string; positions: number[] }[] = [];
  let current: { text: string; positions: number[] } | null = null;
  let lastEnd: number | null = null;

  doc.descendants((node, pos) => {
    if (!node.isText || hasSkippedMark(node) || inSkippedBlock(doc, pos)) {
      // A block, an atom or text that is not prose ends the run and is not read.
      current = null;
      lastEnd = null;
      return undefined;
    }

    const text = node.text ?? '';
    if (text.length === 0) return undefined;

    if (current === null || lastEnd === null || pos !== lastEnd) {
      current = { text: '', positions: [] };
      runs.push(current);
    }

    current.text += text;
    for (let i = 0; i < text.length; i += 1) {
      current.positions.push(pos + i);
    }
    lastEnd = pos + text.length;
    return undefined;
  });

  return runs
    .filter((run) => run.text.length > 0 && run.positions.length === run.text.length)
    .map((run) => ({
      text: run.text,
      positions: run.positions,
      tokens: wordsOfRun(run.text, run.positions),
    }));
}
