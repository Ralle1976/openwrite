import {
  BorderStyle,
  Paragraph,
  Table,
  TableCell,
  TableRow,
  VerticalMergeType,
  WidthType,
  type ITableWidthProperties,
} from 'docx';
import type { TipTapNode } from '../types/document';
import type { DocxCommentContext } from './docxComments';
import {
  buildTextRuns,
  docxAlignment,
  docxLineSpacingAttr,
  pageBreakParagraph,
  type DocxNoteContext,
} from './docxContent';
import { buildTableGrid, roundedColumnWidths, tableColumnWidthsMm } from './tableGrid';
import { readBorderStyle, readBorderWidth, readCellColor, readCellPaddingMm } from './tableCellStyle';
import { hasHeaderRow } from './tableHeader';

/** Convert millimetres to twips (1 mm = 56.6929 twips). */
function mmToTwips(mm: number): number {
  return Math.round(mm * 56.6929);
}

/** Word cell margins (w:tcMar) from cell padding in mm. */
function cellMargins(node: TipTapNode | undefined) {
  const paddingMm = readCellPaddingMm(node?.attrs?.paddingMm);
  if (paddingMm === null) return undefined;
  const twips = mmToTwips(paddingMm);
  return {
    top: twips,
    bottom: twips,
    left: twips,
    right: twips,
  };
}

/**
 * The width of a cell that spans several columns.
 *
 * Word wants the width of the whole span on the cell, so the columns it
 * covers are added up.
 */
function mergedWidth(
  columnWidths: number[] | null,
  column: number,
  colspan: number,
): ITableWidthProperties | undefined {
  if (!columnWidths) return undefined;
  const widths = columnWidths.slice(column, column + colspan);
  if (widths.length === 0) return undefined;
  return { size: Math.round(widths.reduce((sum, width) => sum + width, 0)), type: WidthType.DXA };
}

/** Word shading for a cell: the cell colour wins over the default of a header cell. */
function cellShading(node: TipTapNode | undefined) {
  const background = readCellColor(node?.attrs?.background);
  if (background) {
    return { fill: background.slice(1).toUpperCase() };
  }
  return node?.type === 'tableHeader' ? { fill: 'F3F1EC' } : undefined;
}

/** Word border for a cell, taken from the cell's border attributes. */
function cellBorders(node: TipTapNode | undefined) {
  const color = readCellColor(node?.attrs?.borderColor);
  if (!color) return undefined;

  const width = readBorderWidth(node?.attrs?.borderWidth) ?? '1px';
  const size = width === '4px' ? 24 : width === '2px' ? 12 : 6;
  const style = readBorderStyle(node?.attrs?.borderStyle) ?? 'solid';
  const borderStyle =
    style === 'none'
      ? BorderStyle.NONE
      : style === 'double'
        ? BorderStyle.DOUBLE
        : style === 'dashed'
          ? BorderStyle.DASHED
          : style === 'dotted'
            ? BorderStyle.DOTTED
            : BorderStyle.SINGLE;

  return {
    top: { style: borderStyle, size, color: color.slice(1).toUpperCase() },
    bottom: { style: borderStyle, size, color: color.slice(1).toUpperCase() },
    left: { style: borderStyle, size, color: color.slice(1).toUpperCase() },
    right: { style: borderStyle, size, color: color.slice(1).toUpperCase() },
  };
}

/**
 * Build the Word table of a TipTap table node.
 *
 * `textWidthTwips` is the width the table may use between the margins; the
 * column widths of the model are scaled onto it, so a table the writer
 * resized keeps its proportions in Word.
 */
export function convertTable(
  node: TipTapNode,
  textWidthTwips = 0,
  notes?: DocxNoteContext,
  comments?: DocxCommentContext,
): Table {
  const rows = node.content ?? [];
  const grid = buildTableGrid(rows);
  // A table with absolute column widths in millimetres is exactly that wide;
  // every other table scales its proportions onto the width of the page.
  const columnWidths =
    tableColumnWidthsMm(node)?.map(mmToTwips) ??
    (textWidthTwips > 0 ? roundedColumnWidths(node, textWidthTwips) : null);

  // The row that repeats on the following pages is the first row, and only
  // when the writer marked it as the header row.
  const header = hasHeaderRow(rows);

  const docxRows = grid.map((row, rowIdx) => {
    const isHeaderRow = header && rowIdx === 0;

    let column = 0;
    const cells = row.map((cell) => {
      if (cell.kind === 'continuation') {
        const width = mergedWidth(columnWidths, column, cell.colspan);
        column += cell.colspan;
        return new TableCell({
          children: [new Paragraph('')],
          columnSpan: cell.colspan > 1 ? cell.colspan : undefined,
          verticalMerge: VerticalMergeType.CONTINUE,
          ...(width ? { width } : {}),
        });
      }

      const cellNode = cell.node;
      const width = mergedWidth(columnWidths, column, cell.colspan);
      column += cell.colspan;
      const cellParagraphs = (cellNode?.content ?? []).map((p) =>
        p.type === 'pageBreak'
          ? pageBreakParagraph()
          : new Paragraph({
              children: buildTextRuns(p.content, notes, comments),
              alignment: docxAlignment(p),
              spacing: { after: 60, ...docxLineSpacingAttr(p) },
            }),
      );
      return new TableCell({
        children: cellParagraphs.length > 0 ? cellParagraphs : [new Paragraph('')],
        columnSpan: cell.colspan > 1 ? cell.colspan : undefined,
        verticalMerge: cell.rowspan > 1 ? VerticalMergeType.RESTART : undefined,
        shading: cellShading(cellNode),
        borders: cellBorders(cellNode),
        margins: cellMargins(cellNode),
        ...(width ? { width } : {}),
      });
    });

    // The flag is only written when it is true: `w:tblHeader w:val="off"`
    // still counts as a header row for the readers of a Word file.
    return new TableRow({ children: cells, ...(isHeaderRow ? { tableHeader: true } : {}) });
  });

  return new Table({
    rows: docxRows,
    // The width of the table follows its columns, so a resized table keeps the
    // proportions of the editor instead of stretching over the whole page.
    ...(columnWidths
      ? {
          width: { size: Math.round(columnWidths.reduce((sum, w) => sum + w, 0)), type: WidthType.DXA },
          columnWidths,
        }
      : { width: { size: 100, type: WidthType.PERCENTAGE } }),
    borders: {
      top: { style: BorderStyle.SINGLE, size: 4, color: 'D4CFC7' },
      bottom: { style: BorderStyle.SINGLE, size: 4, color: 'D4CFC7' },
      left: { style: BorderStyle.SINGLE, size: 4, color: 'D4CFC7' },
      right: { style: BorderStyle.SINGLE, size: 4, color: 'D4CFC7' },
      insideHorizontal: { style: BorderStyle.SINGLE, size: 4, color: 'E4E0D8' },
      insideVertical: { style: BorderStyle.SINGLE, size: 4, color: 'E4E0D8' },
    },
  });
}
