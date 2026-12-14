/**
 * The table styles of a Word document.
 *
 * mammoth maps the structure of a table but drops the shading and the border
 * of a cell, and it reads the "this row repeats as a header" flag wrong: the
 * flag `w:tblHeader w:val="off"` still counts as a header row for it. This
 * module reads the table out of `word/document.xml` and writes the truth back
 * into the HTML — the same way the typography overlay does.
 */
import { loadDocumentArchive } from './zipGuards';
import { findChild, findChildren, parseXml, type XmlNode } from './odtXml';
import {
  borderWidthFromPoints,
  cellPaddingFromSidesMm,
  cellStyleAttributes,
  readBorderStyle,
  readCellColor,
} from './tableCellStyle';

/** The style of one cell of a Word table. */
export interface DocxCellStyle {
  background: string | null;
  borderColor: string | null;
  borderStyle: string | null;
  borderWidth: string | null;
  paddingMm: number | null;
}

/** One row of a Word table. */
export interface DocxTableRow {
  /** The row repeats as a header row at the top of every page. */
  headerRow: boolean;
  cells: DocxCellStyle[];
}

/** The style of the cells of a Word table, row by row. */
export interface DocxTableStyle {
  rows: DocxTableRow[];
}

/** The sides of a cell border, in the order they are read. */
const BORDER_SIDES = ['w:top', 'w:left', 'w:bottom', 'w:right'];

/** The sides of a cell margin, in the order they are read. */
const MARGIN_SIDES = ['w:top', 'w:left', 'w:bottom', 'w:right'];

/** Collect the tables of a node in document order, nested tables included. */
function collectTables(node: XmlNode): XmlNode[] {
  const tables: XmlNode[] = [];
  for (const child of node.children) {
    if (typeof child === 'string') continue;
    if (child.tag === 'w:tbl') {
      tables.push(child);
      tables.push(...collectTables(child));
    } else {
      tables.push(...collectTables(child));
    }
  }
  return tables;
}

/**
 * True when the cell continues a vertical merge.
 *
 * Word writes the covered cells as ordinary cells with `w:vMerge` — mammoth
 * drops them, so the reader drops them too and both sides count the same
 * cells.
 */
function isVerticalMergeContinuation(cell: XmlNode): boolean {
  const props = findChild(cell, 'w:tcPr');
  const merge = props ? findChild(props, 'w:vMerge') : undefined;
  if (!merge) return false;
  const value = (merge.attrs['w:val'] ?? '').toLowerCase();
  return value === 'continue' || value === '';
}

/**
 * True when the row repeats as a header row.
 *
 * Word writes the flag without a value when the row repeats. A flag that is
 * switched off — `w:val="off"` — is no header row, even though mammoth reads
 * it as one.
 */
function isHeaderRow(row: XmlNode): boolean {
  const props = findChild(row, 'w:trPr');
  const header = props ? findChild(props, 'w:tblHeader') : undefined;
  if (!header) return false;
  const value = (header.attrs['w:val'] ?? '').toLowerCase();
  return value === '' || value === 'true' || value === '1' || value === 'on';
}

/**
 * The padding of a Word cell, the mean of the sides its `w:tcMar` writes.
 *
 * Only twips (`w:type="dxa"`) are read; a side in another unit is a foreign
 * value and is dropped like every other validated table attribute.
 */
function readCellPadding(cell: XmlNode): number | null {
  const props = findChild(cell, 'w:tcPr');
  const margins = props ? findChild(props, 'w:tcMar') : undefined;
  if (!margins) return null;

  const sidesMm: number[] = [];
  for (const name of MARGIN_SIDES) {
    const side = findChild(margins, name);
    if (!side) continue;
    const type = (side.attrs['w:type'] ?? 'dxa').toLowerCase();
    if (type === 'nil') {
      sidesMm.push(0);
      continue;
    }
    if (type !== 'dxa') continue;
    const twips = Number.parseFloat(side.attrs['w:w'] ?? '');
    if (Number.isFinite(twips)) sidesMm.push(twips / 56.6929);
  }
  return cellPaddingFromSidesMm(sidesMm);
}

/** Read the shading and the border of a Word cell. */
function readCellStyle(cell: XmlNode): DocxCellStyle {
  const props = findChild(cell, 'w:tcPr');

  const shading = props ? findChild(props, 'w:shd') : undefined;
  const fill = shading?.attrs['w:fill'];
  const background =
    fill && fill.toLowerCase() !== 'auto' ? readCellColor(`#${fill}`) : null;

  const borders = props ? findChild(props, 'w:tcBorders') : undefined;
  const sides = borders
    ? BORDER_SIDES.map((name) => findChild(borders, name)).filter(
        (side): side is XmlNode => Boolean(side),
      )
    : [];
  // A side without a line is not a border of the cell; only when every side
  // is switched off the cell itself has no border.
  const drawn = sides.filter((side) => {
    const value = (side.attrs['w:val'] ?? 'single').toLowerCase();
    return value !== 'nil' && value !== 'none';
  });

  let borderColor: string | null = null;
  let borderStyle: string | null = null;
  let borderWidth: string | null = null;

  if (sides.length > 0 && drawn.length === 0) {
    borderStyle = 'none';
  } else if (drawn.length > 0) {
    const side = drawn[0]!;
    const value = (side.attrs['w:val'] ?? 'single').toLowerCase();
    borderColor = readCellColor(`#${side.attrs['w:color'] ?? ''}`);
    borderStyle = readBorderStyle(value === 'thick' ? 'solid' : value) ?? 'solid';
    const size = Number.parseInt(side.attrs['w:sz'] ?? '', 10);
    borderWidth = borderWidthFromPoints(Number.isFinite(size) ? size / 8 : 0.75);
  }

  return { background, borderColor, borderStyle, borderWidth, paddingMm: readCellPadding(cell) };
}

/** Read the table styles of every table of a Word document. */
export async function readDocxTableStyles(
  arrayBuffer: ArrayBuffer,
): Promise<DocxTableStyle[]> {
  const zip = await loadDocumentArchive(arrayBuffer);
  const documentFile = zip.file('word/document.xml');
  if (!documentFile) return [];

  const root = parseXml(await documentFile.async('string'));
  if (!root) return [];

  const body = findChild(root, 'w:body');
  if (!body) return [];

  return collectTables(body).map((table) => ({
    rows: findChildren(table, 'w:tr').map((row) => ({
      headerRow: isHeaderRow(row),
      cells: findChildren(row, 'w:tc')
        .filter((cell) => !isVerticalMergeContinuation(cell))
        .map(readCellStyle),
    })),
  }));
}

/** The open tag of a cell in the HTML, with the offsets it was found at. */
interface HtmlCell {
  tag: string;
  openTag: string;
  start: number;
  end: number;
}

/** One row of a table in the HTML. */
interface HtmlRow {
  cells: HtmlCell[];
}

const HTML_TAG_RE = /<(\/?)([a-zA-Z][a-zA-Z0-9-]*)((?:[^>"']|"[^"]*"|'[^']*')*?)(\/?)>/g;

/** Find the rows and the cells of every table of an HTML fragment. */
function findHtmlTables(html: string): HtmlRow[][] {
  const tables: HtmlRow[][] = [];
  const openTables: number[] = [];
  const openRows: Array<number | null> = [];

  HTML_TAG_RE.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = HTML_TAG_RE.exec(html)) !== null) {
    const closing = match[1] === '/';
    const tag = match[2].toLowerCase();

    if (tag === 'table') {
      if (closing) {
        openTables.pop();
        openRows.pop();
      } else {
        const index = tables.length;
        tables.push([]);
        openTables.push(index);
        openRows.push(null);
      }
      continue;
    }

    if (tag === 'tr') {
      const tableIndex = openTables[openTables.length - 1];
      if (tableIndex === undefined) continue;
      if (closing) {
        openRows[openRows.length - 1] = null;
      } else {
        tables[tableIndex].push({ cells: [] });
        openRows[openRows.length - 1] = tables[tableIndex].length - 1;
      }
      continue;
    }

    if (tag === 'td' || tag === 'th') {
      if (closing) continue;
      const tableIndex = openTables[openTables.length - 1];
      const rowIndex = openRows[openRows.length - 1];
      if (tableIndex === undefined || rowIndex === null || rowIndex === undefined) continue;
      tables[tableIndex][rowIndex].cells.push({
        tag,
        openTag: match[0],
        start: match.index,
        end: match.index + match[0].length,
      });
    }
  }

  return tables;
}

/** Put the attributes of a cell into its open tag. */
function injectAttributes(openTag: string, attrs: Record<string, unknown>): string {
  let tag = openTag;
  const parts: string[] = [];

  for (const [name, value] of Object.entries(attrs)) {
    const text = String(value).replace(/"/g, '&quot;');
    if (name === 'style') {
      const existing = /\sstyle="([^"]*)"/i.exec(tag);
      const merged = existing ? `${existing[1]}; ${text}` : text;
      if (existing) tag = tag.replace(existing[0], '');
      parts.push(` style="${merged}"`);
    } else {
      parts.push(` ${name}="${text}"`);
    }
  }

  return tag.replace(/>$/, `${parts.join('')}>`);
}

/**
 * Write the table styles of a Word document into the HTML.
 *
 * The overlay is strictly additive: a table whose rows do not line up with
 * the Word file keeps the HTML of mammoth instead of being rewritten.
 */
export function applyDocxTableStyles(html: string, tables: DocxTableStyle[]): string {
  if (tables.length === 0) return html;

  const htmlTables = findHtmlTables(html);
  if (htmlTables.length !== tables.length) return html;

  const edits: Array<{ start: number; end: number; text: string }> = [];

  htmlTables.forEach((rows, tableIndex) => {
    const wordRows = tables[tableIndex].rows;
    if (rows.length !== wordRows.length) return;

    rows.forEach((row, rowIndex) => {
      const wordRow = wordRows[rowIndex];
      if (row.cells.length !== wordRow.cells.length) return;

      row.cells.forEach((cell, cellIndex) => {
        const attrs = cellStyleAttributes({ ...wordRow.cells[cellIndex] });
        const openTag = injectAttributes(cell.openTag, attrs);
        // A row that does not repeat as a header holds ordinary cells, even
        // when mammoth read the flag of the Word file wrong.
        const tag = wordRow.headerRow || cell.tag !== 'th' ? cell.tag : 'td';
        edits.push({
          start: cell.start,
          end: cell.end,
          text: openTag.replace(new RegExp(`^<${cell.tag}`, 'i'), `<${tag}`),
        });
      });
    });
  });

  if (edits.length === 0) return html;

  let result = html;
  for (const edit of [...edits].sort((a, b) => b.start - a.start)) {
    result = result.slice(0, edit.start) + edit.text + result.slice(edit.end);
  }
  return result;
}
