/**
 * Lay a table out for the PDF.
 *
 * The table becomes a grid: a cell that spans rows is followed by placeholders
 * in the rows it covers. Every cell gets its lines, its colours and its width,
 * and every row gets its height.
 */
import type { TipTapNode } from '../../types/document';
import { normalizeLineHeight, normalizeTextAlign } from '../typography';
import { columnWidthsFor, tableColumnWidthsMm } from '../tableGrid';
import { readCellPaddingMm } from '../tableCellStyle';
import { hasHeaderRow } from '../tableHeader';
import { inlineSegments } from './inline';
import { breakIntoLines, type Line, type PdfAlign, type Segment } from './textLayout';

const DEFAULT_FONT_SIZE = 11;
const DEFAULT_LINE_HEIGHT = 1.35;

/** The inset a cell without a padding of its own keeps, in points. */
const CELL_INSET_X = 5;
const CELL_INSET_Y = 3;

/** Millimetres in points. */
const MM_IN_POINTS = 72 / 25.4;

/** The tint of a header cell that brings no colour of its own. */
const HEADER_FILL = '#F1EEE8';

export interface LaidCell {
  colSpan: number;
  rowSpan: number;
  startCol: number;
  lines: Line[];
  width: number;
  background: string | null;
  borderColor: string | null;
  borderWidth: number;
  borderStyle: string;
  /** The cell is the placeholder of a vertical merge. */
  continuation: boolean;
  /** The cell above, on the same page, draws the frame of the merged area. */
  mergedAbove: boolean;
  isHeader: boolean;
  align: PdfAlign;
  /** The inset the text of the cell keeps, left and right, in points. */
  paddingX?: number;
  /** The inset the text of the cell keeps, top and bottom, in points. */
  paddingY?: number;
}

export interface LaidRow {
  cells: LaidCell[];
  height: number;
  /** The row is the header of the table and travels to every continuation page. */
  header?: boolean;
}

export interface LaidTable {
  rows: LaidRow[];
  columnWidths: number[];
}

interface GridCell {
  node?: TipTapNode;
  /** The cell a placeholder of a vertical merge stands for. */
  origin?: TipTapNode;
  colSpan: number;
  rowSpan: number;
  continuation: boolean;
  startCol: number;
}

function clampSpan(value: unknown): number {
  const parsed = Number.parseInt(String(value ?? ''), 10);
  if (!Number.isFinite(parsed) || parsed < 1) return 1;
  return Math.min(parsed, 100);
}

function lineHeightFactor(node: TipTapNode): number {
  return normalizeLineHeight(node.attrs?.lineHeight) ?? DEFAULT_LINE_HEIGHT;
}

/** Split the table into a grid, keeping the placeholders of a vertical merge. */
function buildGrid(rows: TipTapNode[]): GridCell[][] {
  const grid: GridCell[][] = [];
  const carries: { col: number; span: number; remaining: number; origin: TipTapNode }[] = [];

  for (const rowNode of rows) {
    const cells = rowNode.content ?? [];
    const row: GridCell[] = [];
    let cellIndex = 0;
    let col = 0;

    while (true) {
      const cover = carries.find(
        (carry) => carry.remaining > 0 && col >= carry.col && col < carry.col + carry.span,
      );
      if (cover) {
        row.push({
          colSpan: cover.span,
          rowSpan: 1,
          continuation: true,
          startCol: col,
          origin: cover.origin,
        });
        col += cover.span;
        cover.remaining -= 1;
        continue;
      }
      if (cellIndex >= cells.length) break;
      const node = cells[cellIndex];
      cellIndex += 1;
      const colSpan = clampSpan(node.attrs?.colspan);
      const rowSpan = clampSpan(node.attrs?.rowspan);
      row.push({ node, colSpan, rowSpan, continuation: false, startCol: col });
      if (rowSpan > 1) carries.push({ col, span: colSpan, remaining: rowSpan - 1, origin: node });
      col += colSpan;
    }

    grid.push(row);
  }

  return grid;
}

/** The segments set in bold: a header is emphasized, as the editor shows it. */
function emphasized(segments: Segment[]): Segment[] {
  return segments.map((segment) => ({
    ...segment,
    style: { ...segment.style, font: { ...segment.style.font, bold: true } },
  }));
}

/** Lay the table out: column widths, the lines of every cell and the row heights. */
export function layoutTable(node: TipTapNode, contentWidth: number): LaidTable {
  const rows = node.content ?? [];
  const grid = buildGrid(rows);
  const columnCount = Math.max(
    1,
    ...grid.map((row) => row.reduce((sum, cell) => sum + cell.colSpan, 0)),
  );

  const columnWidths = new Array<number>(columnCount).fill(contentWidth / columnCount);
  // A table with absolute column widths in millimetres is exactly that wide;
  // a resized table keeps the proportions the editor shows.
  const mmWidths = tableColumnWidthsMm(node);
  const widths = mmWidths ? mmWidths.map((mm) => mm * MM_IN_POINTS) : columnWidthsFor(node, contentWidth);
  if (widths) {
    for (let i = 0; i < columnCount; i += 1) {
      columnWidths[i] = widths[i];
    }
  }

  const header = hasHeaderRow(rows);
  const laidRows: LaidRow[] = grid.map((row, rowIdx) => {
    const cells: LaidCell[] = [];
    let height = 0;

    for (const cell of row) {
      const cellWidth = columnWidths
        .slice(cell.startCol, cell.startCol + cell.colSpan)
        .reduce((sum, value) => sum + value, 0);
      const cellNode = cell.node;
      // A placeholder keeps the frame and the colour of the cell it stands for,
      // so a merge that crosses a page is closed on both pages.
      const styledNode = cell.continuation ? cell.origin : cellNode;
      // A padding of its own is the inset of that cell; every other cell keeps
      // the inset the table had before.
      const paddingMm = readCellPaddingMm(styledNode?.attrs?.paddingMm);
      const paddingX = paddingMm !== null ? paddingMm * MM_IN_POINTS : CELL_INSET_X;
      const paddingY = paddingMm !== null ? paddingMm * MM_IN_POINTS : CELL_INSET_Y;
      const inner = Math.max(20, cellWidth - paddingX * 2);
      const isHeader = rowIdx === 0 && header;

      let lines: Line[] = [];
      if (!cell.continuation && cellNode) {
        for (const paragraph of cellNode.content ?? []) {
          const segments = inlineSegments(paragraph.content, DEFAULT_FONT_SIZE);
          lines.push(
            ...breakIntoLines(
              isHeader ? emphasized(segments) : segments,
              inner,
              lineHeightFactor(paragraph),
            ),
          );
        }
      }
      if (lines.length === 0) {
        lines = [{ segments: [], width: 0, height: DEFAULT_FONT_SIZE * DEFAULT_LINE_HEIGHT, wrapped: false }];
      }

      height = Math.max(height, lines.reduce((sum, line) => sum + line.height, 0) + paddingY * 2);

      const background = String(styledNode?.attrs?.background ?? '') || null;
      cells.push({
        colSpan: cell.colSpan,
        rowSpan: cell.rowSpan,
        startCol: cell.startCol,
        lines,
        width: cellWidth,
        background: isHeader && !background ? HEADER_FILL : background,
        borderColor: String(styledNode?.attrs?.borderColor ?? '') || null,
        borderWidth: 1,
        borderStyle: String(styledNode?.attrs?.borderStyle ?? 'solid'),
        continuation: cell.continuation,
        mergedAbove: cell.continuation,
        isHeader,
        align: normalizeTextAlign(cellNode?.attrs?.textAlign) ?? 'left',
        paddingX,
        paddingY,
      });
    }

    return { cells, height, header: rowIdx === 0 && header };
  });

  return { rows: laidRows, columnWidths };
}
