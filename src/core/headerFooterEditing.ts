/**
 * The rules of editing a header or a footer on the page.
 *
 * A band is opened by clicking one of its halves. While it is open the halves
 * show their template, so these rules work on templates: where the caret goes,
 * how a token is put in, and how a changed half returns into the page setup.
 */
import {
  MAX_HEADER_FOOTER_LENGTH,
  findHeaderFooterTokens,
  headerFooterTokenAt,
  headerFooterTokenText,
  isBandTemplateTooLong,
  sanitizeBandTemplate,
  toBandLine,
  type HeaderFooterContext,
  type HeaderFooterToken,
} from './headerFooterTemplate';
import type { BandVariant, PageSetup } from '../types/document';

export type HeaderFooterBand = 'header' | 'footer';
export type HeaderFooterSide = 'left' | 'right';

/** The tokens the context row offers, in the order they are shown. */
export const HEADER_FOOTER_TOKENS: readonly HeaderFooterToken[] = [
  'title',
  'page',
  'total',
  'size',
  'date',
  'author',
];

/** The half that is open, and the page it sits on in the paged preview. */
export interface BandTarget {
  band: HeaderFooterBand;
  side: HeaderFooterSide;
  page?: number;
  /** True when the band belongs to the first page instead of running through the document. */
  firstPage?: boolean;
  /** True when the band belongs to the even pages instead of running through the document. */
  evenPage?: boolean;
  /** Where the caret goes in the half's template; the end when left out. */
  caret?: number;
}

/** The set of bands an open half belongs to. */
export function bandVariantOf(target: Pick<BandTarget, 'firstPage' | 'evenPage'>): BandVariant {
  if (target.firstPage) return 'first';
  if (target.evenPage) return 'even';
  return 'running';
}

export interface BandSelection {
  start: number;
  end: number;
}

/**
 * The place in a half's template that matches a place in the text the half
 * shows. A click between "Page" and the page number belongs before the token,
 * not somewhere inside it.
 */
export function bandCaretFromText(
  template: string,
  textOffset: number,
  context: HeaderFooterContext,
): number {
  let shown = 0;
  let caret = 0;
  let distance = Infinity;

  const visit = (templateIndex: number, shownIndex: number) => {
    const next = Math.abs(shownIndex - textOffset);
    if (next < distance) {
      distance = next;
      caret = templateIndex;
    }
  };

  let lastIndex = 0;

  for (const { start, end, token } of findHeaderFooterTokens(template)) {
    for (let index = lastIndex; index <= start; index += 1) {
      visit(index, shown + index - lastIndex);
    }
    shown += start - lastIndex;
    // What a token shows has no boundary inside it, only its two edges.
    visit(start, shown);
    shown += headerFooterTokenText(token, context).length;
    visit(end, shown);
    lastIndex = end;
  }

  for (let index = lastIndex; index <= template.length; index += 1) {
    visit(index, shown + index - lastIndex);
  }

  return caret;
}

/**
 * The selection nearest to the given one that never cuts a token: a caret
 * inside a token moves to its nearer edge, a selection grows to hold it whole.
 */
export function snapBandSelection(template: string, start: number, end: number): BandSelection {
  const from = Math.min(start, end);
  const to = Math.max(start, end);
  const first = headerFooterTokenAt(template, from);
  const last = headerFooterTokenAt(template, to);

  if (from === to) {
    if (!first) return { start: from, end: from };
    const caret = from - first.start < first.end - from ? first.start : first.end;
    return { start: caret, end: caret };
  }

  return { start: first?.start ?? from, end: last?.end ?? to };
}

function stepCaret(template: string, caret: number, direction: -1 | 1): number {
  if (direction < 0) {
    const previous = Array.from(template.slice(0, caret)).pop();
    return previous ? caret - previous.length : 0;
  }
  const code = template.codePointAt(caret);
  return code === undefined ? caret : caret + (code > 0xffff ? 2 : 1);
}

/** One step left or right, counted in characters; a token is one step wide. */
export function moveBandCaret(template: string, caret: number, direction: -1 | 1): number {
  const next = stepCaret(template, caret, direction);
  const token = headerFooterTokenAt(template, next);
  if (!token) return next;
  return direction < 0 ? token.start : token.end;
}

export type BandDeleteUnit = 'character' | 'word';

/** Where the run of one kind of character, spaces or others, around the caret ends. */
function wordEdge(template: string, caret: number, direction: -1 | 1): number {
  const isSpace = (index: number) => /\s/.test(template.charAt(index));
  const kind = isSpace(direction < 0 ? caret - 1 : caret);
  let edge = caret;

  while (
    direction < 0 ? edge > 0 && isSpace(edge - 1) === kind : edge < template.length && isSpace(edge) === kind
  ) {
    edge += direction;
  }

  return edge;
}

/**
 * What Backspace or Delete takes away, or null when the browser may go ahead.
 * A token beside the caret goes whole, and so does the word it belongs to.
 */
export function bandDeletionRange(
  template: string,
  selection: BandSelection,
  unit: BandDeleteUnit,
  direction: -1 | 1,
): BandSelection | null {
  const from = Math.min(selection.start, selection.end);
  const to = Math.max(selection.start, selection.end);
  const tokens = findHeaderFooterTokens(template);

  if (from === to) {
    const token =
      unit === 'character'
        ? tokens.find((candidate) => (direction < 0 ? candidate.end : candidate.start) === from)
        : null;
    if (token) return { start: token.start, end: token.end };
    if (unit === 'word') {
      const edge = wordEdge(template, from, direction);
      return snapBandSelection(template, Math.min(edge, from), Math.max(edge, from));
    }
  }

  return null;
}

/** The text a paste or a drop adds: one line, and no more than fits in the half. */
export function fitBandText(
  template: string,
  selection: BandSelection,
  text: string,
): { text: string; cut: boolean } {
  const from = Math.min(selection.start, selection.end);
  const to = Math.max(selection.start, selection.end);
  const kept = Array.from(template.slice(0, from) + template.slice(to)).length;
  const room = Math.max(0, MAX_HEADER_FOOTER_LENGTH - kept);
  const characters = Array.from(toBandLine(text));

  return { text: characters.slice(0, room).join(''), cut: characters.length > room };
}

/**
 * Put a token in place of the selection of a half and say where the caret goes.
 *
 * A token that would push the half past its length limit is left out, because
 * a cut token would turn into plain text.
 */
export function insertBandToken(
  template: string,
  selection: BandSelection,
  token: HeaderFooterToken,
): { template: string; caret: number; inserted: boolean } {
  const from = Math.min(selection.start, selection.end);
  const to = Math.max(selection.start, selection.end);
  const start = Math.min(Math.max(from, 0), template.length);
  const end = Math.min(Math.max(to, start), template.length);
  const next = template.slice(0, start) + `{${token}}` + template.slice(end);

  if (isBandTemplateTooLong(next)) return { template, caret: start, inserted: false };
  return { template: next, caret: start + token.length + 2, inserted: true };
}

/**
 * Return the page setup with one half of a band changed; everything else stays
 * as it is.
 *
 * A band of the first page is written into the bands of the first page, and a
 * band of the even pages into the bands of the even pages, so a title page
 * keeps its own head and foot and so does the back of a sheet.
 */
export function withBandValue(
  setup: PageSetup,
  band: HeaderFooterBand,
  side: HeaderFooterSide,
  value: string,
  variant: BandVariant = 'running',
): PageSetup {
  const clean = sanitizeBandTemplate(value);
  if (variant === 'running') {
    return { ...setup, [band]: { ...setup[band], [side]: clean } };
  }

  const key = variant === 'first' ? 'firstPage' : 'evenPage';
  const bands = setup[key] ?? {};
  const current = bands[band] ?? { enabled: false, left: '', right: '' };
  return { ...setup, [key]: { ...bands, [band]: { ...current, [side]: clean } } };
}
