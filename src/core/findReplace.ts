export interface TextMatch {
  from: number;
  to: number;
}

export interface SearchableDoc {
  descendants(
    cb: (node: { isText: boolean; text?: string | null }, pos: number) => void | boolean,
  ): void;
}

export interface ReplaceableTransaction {
  insertText(text: string, from: number, to?: number): unknown;
}

export type FindMode = 'plain' | 'regex' | 'word';

/** A stretch of text that belongs to one searchable unit. */
interface TextRun {
  text: string;
  /** Document position of every character in `text`. */
  positions: number[];
}

/**
 * Split the document into the stretches of text a search may run through.
 *
 * A run is a sequence of text nodes that sit directly behind each other in the
 * document. Marks (bold, italic, colour, link) do not break a run, so `bo` + `ld`
 * is one unit and `bold` is found in it. A block node (paragraph, heading, list
 * item, table cell) or a manual line break ends the unit, so a match never
 * crosses from one paragraph into the next.
 */
function collectTextRuns(doc: SearchableDoc): TextRun[] {
  const runs: TextRun[] = [];
  let current: TextRun | null = null;
  let lastEnd: number | null = null;

  doc.descendants((node, pos) => {
    if (!node.isText) {
      // Any other node is a block or an atom: it separates two text units.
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

  return runs.filter((run) => run.text.length > 0);
}

/**
 * Find all non-overlapping text matches together with the reason a pattern
 * was refused. A caller that only shows the matches reads `findMatchesInDoc`.
 */
export function findMatchesInDocWithError(
  doc: SearchableDoc,
  query: string,
  matchCase = false,
  mode: FindMode = 'plain'
): { matches: TextMatch[]; error?: string } {
  if (!query) return { matches: [] };

  let regex: RegExp | null = null;

  if (mode === 'regex') {
    try {
      const flags = matchCase ? 'g' : 'gi';
      regex = new RegExp(query, flags);
    } catch {
      return { matches: [], error: 'Invalid regular expression' };
    }
  } else if (mode === 'word') {
    try {
      const escaped = query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const flags = matchCase ? 'g' : 'gi';
      regex = new RegExp(`\\b${escaped}\\b`, flags);
    } catch {
      return { matches: [], error: 'Invalid word pattern' };
    }
  }

  const matches: TextMatch[] = [];

  for (const run of collectTextRuns(doc)) {
    const haystack = run.text;

    if (regex) {
      // Use regex for matching
      let match;
      while ((match = regex.exec(haystack)) !== null) {
        const found = match.index;
        // A pattern that matches nothing has no range to replace, and stepping
        // over it keeps the loop finite.
        if (match[0].length === 0) {
          regex.lastIndex++;
          continue;
        }
        const last = found + match[0].length - 1;
        matches.push({ from: run.positions[found], to: run.positions[last] + 1 });
      }
      // Reset regex lastIndex for next run
      regex.lastIndex = 0;
    } else {
      // Plain text search
      const needle = matchCase ? query : query.toLowerCase();
      const searchHaystack = matchCase ? haystack : haystack.toLowerCase();
      let idx = 0;
      while (idx <= searchHaystack.length - needle.length) {
        const found = searchHaystack.indexOf(needle, idx);
        if (found === -1) break;
        const last = found + needle.length - 1;
        matches.push({ from: run.positions[found], to: run.positions[last] + 1 });
        idx = found + Math.max(1, query.length);
      }
    }
  }

  return { matches, error: undefined };
}

/** Find all non-overlapping text matches within a ProseMirror-compatible document. */
export function findMatchesInDoc(
  doc: SearchableDoc,
  query: string,
  matchCase = false,
  mode: FindMode = 'plain'
): TextMatch[] {
  return findMatchesInDocWithError(doc, query, matchCase, mode).matches;
}

/** Clamp a match index so it stays within [0, total - 1], or 0 when empty. */
export function clampMatchIndex(index: number, total: number): number {
  if (total <= 0) return 0;
  if (index < 0) return 0;
  if (index >= total) return total - 1;
  return index;
}

/** Wrap a match index cyclically for Next (+1) / Prev (-1) navigation. */
export function wrapMatchIndex(index: number, delta: number, total: number): number {
  if (total <= 0) return 0;
  return (((index + delta) % total) + total) % total;
}

/** Apply a single match replacement onto a ProseMirror-compatible transaction. */
export function replaceSingleMatch(
  tr: ReplaceableTransaction,
  match: TextMatch,
  replacement: string,
): ReplaceableTransaction {
  tr.insertText(replacement, match.from, match.to);
  return tr;
}

/** Apply all match replacements in reverse document order so earlier positions stay valid. */
export function replaceAllMatches(
  tr: ReplaceableTransaction,
  matches: TextMatch[],
  replacement: string,
): number {
  for (let i = matches.length - 1; i >= 0; i -= 1) {
    tr.insertText(replacement, matches[i].from, matches[i].to);
  }
  return matches.length;
}
