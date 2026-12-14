/**
 * The rows of a table as HTML, so the paged preview can cut a long table
 * between two rows.
 *
 * The preview lays out HTML strings, not the document: a table that runs over
 * a page is rebuilt page by page from its rows. The tags are read with the
 * tag reader of the sanitizer, so a `>` inside an attribute value does not end
 * a tag. A table the reader cannot follow yields `null`, and the caller keeps
 * it in one piece, the way every table was laid out before.
 */
import {
  EXCLAMATION,
  GREATER,
  QUESTION,
  SLASH,
  isAsciiAlpha,
  readRawText,
  readTag,
  skipBogusComment,
  skipComment,
  skipForeignContent,
  type HtmlAttribute,
} from './htmlTagReader';
import { RAW_TEXT_ELEMENTS } from './htmlScanner';

/** What a row of a table takes of a page, as `estimateBlockWeight` counts it. */
export const TABLE_ROW_WEIGHT = 2.1;

/** What a table of `rowCount` rows takes of a page; a short table counts as four. */
export function tableRowsWeight(rowCount: number): number {
  return Math.max(4, rowCount * TABLE_ROW_WEIGHT);
}

export interface HtmlTableCell {
  tag: 'th' | 'td';
  colspan: number;
  rowspan: number;
  attrs: HtmlAttribute[];
  /** The start tag, as written. */
  openTag: string;
  /** The whole cell from its start tag to its end tag, as written. */
  html: string;
}

export interface HtmlTableRow {
  /** The group the row sits in: `thead`, `tbody`, `tfoot` or none. */
  group: 'thead' | 'tbody' | 'tfoot' | '';
  openTag: string;
  /** What follows the last cell of the row: its end tag. */
  tail: string;
  html: string;
  cells: HtmlTableCell[];
}

export interface HtmlTable {
  /** Everything before the first row group: the table tag, a caption, the colgroup. */
  head: string;
  rows: HtmlTableRow[];
}

interface MarkupTag {
  name: string;
  closing: boolean;
  selfClosing: boolean;
  /** Index of `<`. */
  start: number;
  /** Index just past `>`. */
  end: number;
  attrs: HtmlAttribute[];
}

/** The tags of an HTML string, each with the stretch of the string it takes. */
function* readTags(html: string): Generator<MarkupTag> {
  let i = 0;
  while (i < html.length) {
    const start = html.indexOf('<', i);
    if (start === -1) return;
    const after = start + 1;
    const first = html.charCodeAt(after);
    if (first === EXCLAMATION) {
      i = html.startsWith('<!--', start) ? skipComment(html, start) : skipBogusComment(html, after);
      continue;
    }
    const closing = first === SLASH;
    const nameStart = after + (closing ? 1 : 0);
    if (!isAsciiAlpha(html.charCodeAt(nameStart))) {
      // `<?…>`, `</>` and a `<` that opens nothing hold no tag.
      i = first === QUESTION ? skipBogusComment(html, after) : html.charCodeAt(nameStart) === GREATER ? nameStart + 1 : after;
      continue;
    }
    const tag = readTag(html, nameStart);
    if (!tag) return;
    i = tag.end;
    if (!closing) {
      // What follows is text, not markup: the body of a raw-text element, a foreign subtree.
      if (tag.name === 'svg' || tag.name === 'math') {
        if (!tag.selfClosing) i = skipForeignContent(html, i, tag.name);
      } else if (RAW_TEXT_ELEMENTS.has(tag.name)) {
        i = readRawText(html, i, tag.name).end;
      }
    }
    yield { name: tag.name, closing, selfClosing: tag.selfClosing, start, end: tag.end, attrs: tag.attrs };
  }
}

const ROW_GROUPS = new Set(['thead', 'tbody', 'tfoot']);

/** A span attribute as the grid counts it: a whole number from 1 up. */
function spanOf(attrs: HtmlAttribute[], name: string): number {
  const value = Number.parseInt(attrs.find((attr) => attr.name === name)?.raw ?? '', 10);
  return Number.isInteger(value) && value >= 1 ? Math.min(value, 1000) : 1;
}

/** Whether a row is a header row: every cell of it is a `th`. */
export function isHeaderHtmlRow(row: HtmlTableRow | undefined): boolean {
  return !!row && row.cells.length > 0 && row.cells.every((cell) => cell.tag === 'th');
}

/** A row or a cell between its start tag and its end tag. */
interface OpenTag {
  start: number;
  openEnd: number;
}

/** Read the top-level rows of a table, or `null` when the markup does not close as a table. */
export function splitTableRows(html: string): HtmlTable | null {
  const rows: HtmlTableRow[] = [];
  let depth = 0;
  let contentStart = -1;
  let group: HtmlTableRow['group'] = '';
  let groupStart = -1;
  let row: (OpenTag & { group: HtmlTableRow['group']; cells: HtmlTableCell[]; lastCellEnd: number }) | null = null;
  let cell: (OpenTag & { tag: 'th' | 'td'; attrs: HtmlAttribute[]; colspan: number; rowspan: number }) | null = null;

  for (const tag of readTags(html)) {
    if (tag.name === 'table') {
      depth += tag.closing ? -1 : 1;
      // A table inside a cell is content of that cell; its rows are no rows of this table.
      if (depth > 0) continue;
      // A row or a cell still open here was never closed.
      return depth === 0 && !row && !cell && rows.length > 0
        ? { head: html.slice(0, contentStart), rows }
        : null;
    }
    if (depth !== 1) continue;

    if (ROW_GROUPS.has(tag.name)) {
      if (tag.closing) {
        if (row || cell) return null;
        group = '';
      } else {
        group = tag.name as HtmlTableRow['group'];
        groupStart = tag.start;
      }
    } else if (tag.name === 'tr') {
      if (tag.closing) {
        if (!row || cell) return null;
        rows.push({
          group: row.group,
          openTag: html.slice(row.start, row.openEnd),
          tail: html.slice(row.lastCellEnd, tag.end),
          html: html.slice(row.start, tag.end),
          cells: row.cells,
        });
        row = null;
      } else {
        if (row || cell) return null;
        if (rows.length === 0) contentStart = group ? groupStart : tag.start;
        row = { start: tag.start, openEnd: tag.end, group, cells: [], lastCellEnd: tag.end };
      }
    } else if (tag.name === 'th' || tag.name === 'td') {
      if (tag.closing) {
        if (!row || !cell) return null;
        row.cells.push({
          tag: cell.tag,
          colspan: cell.colspan,
          rowspan: cell.rowspan,
          attrs: cell.attrs,
          openTag: html.slice(cell.start, cell.openEnd),
          html: html.slice(cell.start, tag.end),
        });
        row.lastCellEnd = tag.end;
        cell = null;
      } else {
        if (!row || cell || tag.selfClosing) return null;
        cell = {
          start: tag.start,
          openEnd: tag.end,
          tag: tag.name,
          attrs: tag.attrs,
          colspan: spanOf(tag.attrs, 'colspan'),
          rowspan: spanOf(tag.attrs, 'rowspan'),
        };
      }
    }
  }
  return null;
}
