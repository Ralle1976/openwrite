/**
 * Mail merge (`AT-F34`): projecting one record onto the template.
 *
 * `mailMergeSource.ts` reads the source; this module writes the values of a
 * record into a copy of the template — body and bands — and never into the
 * template itself: the navigator walks projections, the editor keeps the
 * placeholders. A value lands as plain text, in the text node its placeholder
 * starts in.
 */
import type {
  BandRevision,
  DocumentComment,
  HeaderFooterConfig,
  OwnPageBands,
  PageSetup,
  TipTapNode,
} from '../types/document';
import { matchPlaceholders, type MergeRecord } from './mailMergeSource';

/** The value a record carries for a field; a field it lacks is named and renders empty. */
function valueOf(field: string, record: MergeRecord, missing: Set<string>): string {
  // Own properties only: `in` would walk the prototype chain and render a
  // record without a `constructor` column the inherited native function.
  if (Object.hasOwn(record, field)) return record[field];
  missing.add(field);
  return '';
}

/** A band half with its placeholders filled, and the map from the template onto the filled text. */
interface FilledHalf {
  text: string;
  /**
   * The offset in the filled text of an offset in the template: a placeholder
   * moves what stands behind it, and an offset inside one lands behind its value.
   */
  offsetOf: (templateOffset: number) => number;
}

function fillHalf(text: string, record: MergeRecord, missing: Set<string>): FilledHalf {
  // Where a placeholder of the template starts and ends, and where its value ends.
  const moves: { start: number; end: number; filledEnd: number }[] = [];
  let filled = '';
  let cursor = 0;
  for (const match of matchPlaceholders(text)) {
    filled += text.slice(cursor, match.index) + valueOf(match[1], record, missing);
    cursor = match.index + match[0].length;
    moves.push({ start: match.index, end: cursor, filledEnd: filled.length });
  }
  filled += text.slice(cursor);
  return {
    text: filled,
    offsetOf: (at) => {
      let shift = 0;
      for (const move of moves) {
        if (at < move.end) return at > move.start ? move.filledEnd : at + shift;
        shift = move.filledEnd - move.end;
      }
      return at + shift;
    },
  };
}

function bandsOf(setup: PageSetup): HeaderFooterConfig[] {
  return [setup, setup.firstPage, setup.evenPage]
    .flatMap((bands) => (bands ? [bands.header, bands.footer] : []))
    .filter((half): half is HeaderFooterConfig => Boolean(half));
}

function mergeHalf(half: HeaderFooterConfig, record: MergeRecord, missing: Set<string>): HeaderFooterConfig {
  const left = fillHalf(half.left, record, missing);
  const right = fillHalf(half.right, record, missing);
  if (!half.revisions) return { ...half, left: left.text, right: right.text };
  // A placeholder moves the text behind it: the ranges of the tracked changes move with their text.
  const moved = (revisions: BandRevision[], filled: FilledHalf): BandRevision[] =>
    revisions.map((revision) => ({ ...revision, start: filled.offsetOf(revision.start), end: filled.offsetOf(revision.end) }));
  return {
    ...half,
    left: left.text,
    right: right.text,
    revisions: {
      left: half.revisions.left && moved(half.revisions.left, left),
      right: half.revisions.right && moved(half.revisions.right, right),
    },
  };
}

/**
 * The page setup of one record: a copy where every `{{field}}` of a band
 * became the value of the record. The `{title}`-style tokens of the bands are
 * untouched — they resolve at render time, after the merge has filled the
 * placeholders.
 */
export function applyMergeToPageSetup(
  setup: PageSetup,
  record: MergeRecord,
): { pageSetup: PageSetup; missing: string[] } {
  const missing = new Set<string>();
  const mergeOwnBands = (bands?: OwnPageBands): OwnPageBands | undefined =>
    bands && {
      ...bands,
      header: bands.header && mergeHalf(bands.header, record, missing),
      footer: bands.footer && mergeHalf(bands.footer, record, missing),
    };
  return {
    pageSetup: {
      ...setup,
      header: mergeHalf(setup.header, record, missing),
      footer: mergeHalf(setup.footer, record, missing),
      firstPage: mergeOwnBands(setup.firstPage),
      evenPage: mergeOwnBands(setup.evenPage),
    },
    missing: [...missing],
  };
}

/** Text nodes that stand next to each other in the inline content of a block, with the text they spell together. */
interface TextRun {
  /** The index of the first node in the inline content. */
  from: number;
  nodes: TipTapNode[];
  full: string;
}

/**
 * The runs of text nodes in inline content: anything that is not a text node
 * — a line break, an image — ends a run. The editor splits a text node at a
 * mark change, a spellcheck or an autocorrect, so a placeholder can reach
 * from one node into the next.
 */
function textRuns(content: TipTapNode[]): TextRun[] {
  const runs: TextRun[] = [];
  let index = 0;
  while (index < content.length) {
    if (typeof content[index].text !== 'string') {
      index += 1;
      continue;
    }
    const run: TextRun = { from: index, nodes: [], full: '' };
    while (index < content.length && typeof content[index].text === 'string') {
      const node = content[index];
      run.nodes.push(node);
      run.full += node.text as string;
      index += 1;
    }
    runs.push(run);
  }
  return runs;
}

/** The content of a text block carries text nodes; the content of anything else carries blocks. */
const isInlineContent = (content: TipTapNode[]): boolean => content.some((child) => typeof child.text === 'string');

function nodeAt(starts: number[], position: number): number {
  let index = 0;
  while (index + 1 < starts.length && starts[index + 1] <= position) index += 1;
  return index;
}

/**
 * One run with its placeholders replaced by the values of the record. A
 * value takes the place of its placeholder in the node the placeholder
 * starts in and keeps that node's marks; what the placeholder took from the
 * nodes after it is cut from them. `null` when the run carries no
 * placeholder.
 */
function mergeRun(run: TextRun, record: MergeRecord, missing: Set<string>): TipTapNode[] | null {
  const placeholders = [...matchPlaceholders(run.full)];
  if (placeholders.length === 0) return null;
  const starts: number[] = [];
  const texts: string[] = [];
  // How much a replacement in a node moved the text behind it.
  const shifts: number[] = [];
  let offset = 0;
  run.nodes.forEach((node) => {
    const text = node.text as string;
    starts.push(offset);
    texts.push(text);
    shifts.push(0);
    offset += text.length;
  });

  for (const match of placeholders) {
    const from = match.index;
    const to = from + match[0].length;
    const value = valueOf(match[1], record, missing);
    const first = nodeAt(starts, from);
    const last = nodeAt(starts, to - 1);
    const lead = from - starts[first] + shifts[first];
    if (first === last) {
      texts[first] = texts[first].slice(0, lead) + value + texts[first].slice(lead + match[0].length);
    } else {
      texts[first] = texts[first].slice(0, lead) + value;
      for (let index = first + 1; index < last; index += 1) texts[index] = '';
      texts[last] = texts[last].slice(to - starts[last]);
    }
    shifts[first] += value.length - match[0].length;
  }

  const merged: TipTapNode[] = [];
  run.nodes.forEach((node, index) => {
    // A node the placeholder emptied has nothing left to carry.
    if (texts[index] !== '') merged.push(texts[index] === node.text ? node : { ...node, text: texts[index] });
  });
  return merged;
}

/** The inline content of a block with every placeholder filled; `null` when the block carries none. */
function mergeInline(content: TipTapNode[], record: MergeRecord, missing: Set<string>): TipTapNode[] | null {
  // The runs in reading order, so `missing` names what it meets first first.
  const runs = textRuns(content);
  const merged: TipTapNode[] = [];
  let cursor = 0;
  let filled = false;
  for (const run of runs) {
    const replacement = mergeRun(run, record, missing);
    filled = filled || replacement !== null;
    merged.push(...content.slice(cursor, run.from), ...(replacement ?? run.nodes));
    cursor = run.from + run.nodes.length;
  }
  merged.push(...content.slice(cursor));
  return filled ? merged : null;
}

/**
 * Walks the text blocks of a node depth first and lets `visit` rewrite the
 * inline content of each: `null` leaves the block as it is, and a node
 * without a changed child is returned as itself — the template is copied
 * only where the record wrote something.
 */
function rewriteTextBlocks(
  node: TipTapNode,
  visit: (content: TipTapNode[]) => TipTapNode[] | null,
): TipTapNode {
  const content = node.content;
  if (!content) return node;
  if (isInlineContent(content)) {
    const inline = visit(content);
    if (!inline) return node;
    if (inline.length > 0) return { ...node, content: inline };
    // A block left without content is the block the editor writes for it.
    const empty: TipTapNode = { ...node };
    delete empty.content;
    return empty;
  }
  const merged = content.map((child) => rewriteTextBlocks(child, visit));
  return merged.every((child, index) => child === content[index]) ? node : { ...node, content: merged };
}

/**
 * The document of one record: a copy of the template where every `{{field}}`
 * became the value of the record as plain text, a placeholder that reaches
 * over two text nodes included. Unknown fields render empty and are named
 * in `missing`.
 */
export function applyMergeToDoc(doc: TipTapNode, record: MergeRecord): { doc: TipTapNode; missing: string[] } {
  const missing = new Set<string>();
  return { doc: rewriteTextBlocks(doc, (content) => mergeInline(content, record, missing)), missing: [...missing] };
}

/** The merge fields a template uses — body and bands alike, each named once. */
export function mergeFieldsOf(doc: TipTapNode, pageSetup: PageSetup): string[] {
  const fields = new Set<string>();
  rewriteTextBlocks(doc, (content) => {
    // The walk only reads here: nothing is rewritten, every block stays as it is.
    for (const run of textRuns(content)) {
      for (const match of matchPlaceholders(run.full)) fields.add(match[1]);
    }
    return null;
  });
  for (const half of bandsOf(pageSetup)) {
    // The two halves of a band are two texts: one ending in `{{na` and one
    // starting with `me}}` are not a placeholder between them.
    for (const text of [half.left, half.right]) {
      for (const match of matchPlaceholders(text)) fields.add(match[1]);
    }
  }
  return [...fields];
}

/** The fields of a template that no record of the source fills. */
export function unknownMergeFields(
  doc: TipTapNode,
  pageSetup: PageSetup,
  fieldNames: string[],
  comments: readonly DocumentComment[] = [],
): string[] {
  const fields = new Set(mergeFieldsOf(doc, pageSetup));
  for (const comment of comments) {
    // A placeholder in a margin note reaches the export like any other one.
    for (const match of matchPlaceholders(comment.text)) fields.add(match[1]);
    for (const match of matchPlaceholders(comment.quote)) fields.add(match[1]);
  }
  return [...fields].filter((field) => !fieldNames.includes(field));
}

/**
 * The margin notes of the template with the values of a record in their text
 * and their quote. The template keeps its placeholders; a note that carries
 * none stays the note it was.
 */
export function applyMergeToComments(
  comments: readonly DocumentComment[],
  record: MergeRecord,
): { comments: DocumentComment[]; missing: string[] } {
  const missing = new Set<string>();
  const filled = comments.map((comment) => {
    const text = fillHalf(comment.text, record, missing).text;
    const quote = fillHalf(comment.quote, record, missing).text;
    return text === comment.text && quote === comment.quote ? comment : { ...comment, text, quote };
  });
  return { comments: filled, missing: [...missing] };
}
