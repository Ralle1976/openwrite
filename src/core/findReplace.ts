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

/** Find all non-overlapping text matches within a ProseMirror-compatible document. */
export function findMatchesInDoc(
  doc: SearchableDoc,
  query: string,
  matchCase = false,
): TextMatch[] {
  if (!query) return [];
  const matches: TextMatch[] = [];
  const needle = matchCase ? query : query.toLowerCase();

  for (const run of collectTextRuns(doc)) {
    const haystack = matchCase ? run.text : run.text.toLowerCase();
    let idx = 0;
    while (idx <= haystack.length - needle.length) {
      const found = haystack.indexOf(needle, idx);
      if (found === -1) break;
      const last = found + needle.length - 1;
      // The match may start in one text node and end in the next one; both ends
      // are mapped back to their real document positions.
      matches.push({ from: run.positions[found], to: run.positions[last] + 1 });
      idx = found + Math.max(1, query.length);
    }
  }

  return matches;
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
